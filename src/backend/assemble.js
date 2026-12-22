/**
 * Pure functions that turn source rows (Teamwork Graph pairs, Jira search results) into the
 * normalized dataset the engine reads. No Forge imports, so they are unit-tested directly.
 */

/** The service an artifact belongs to, by repo path, Confluence space or service id in its URL. */
export function serviceForUrl(url, services) {
  if (!url) return null;
  const u = url.toLowerCase();
  for (const s of services) {
    if ((s.repos ?? []).some((r) => u.includes(`/${r.toLowerCase()}/`) || u.endsWith(`/${r.toLowerCase()}`))) return s.id;
  }
  for (const s of services) {
    if ((s.confluenceSpaces ?? []).some((k) => u.includes(`/spaces/${k.toLowerCase()}/`))) return s.id;
  }
  for (const s of services) {
    if (u.includes(`/${s.id.toLowerCase()}/`)) return s.id;
  }
  return null;
}

const later = (a, b) => (!a ? b : !b ? a : a > b ? a : b);

/**
 * Graph rows keyed by query name -> { pullRequests, pages, incidents, people }.
 * Reviewer and editor times are not on the relationship, so the artifact's last update
 * stands in for them; the scorer is robust to that (see the margin test).
 */
export function datasetFromGraph(results, services) {
  const people = new Map();
  const notePerson = (p) => {
    if (!p?.personId) return;
    const prev = people.get(p.personId) ?? {};
    people.set(p.personId, { id: p.personId, name: p.name ?? prev.name ?? null, email: p.email ?? prev.email ?? null, kind: p.kind });
  };

  const prs = new Map();
  const pr = (a) => {
    let row = prs.get(a.id);
    if (!row) {
      const serviceId = serviceForUrl(a.url, services);
      if (!serviceId) return null;
      row = { id: a.id, serviceId, title: a.title, url: a.url, author: null, createdAt: a.createdAt, reviewers: [] };
      prs.set(a.id, row);
    }
    return row;
  };
  for (const q of ['PR_AUTHORS', 'PR_AUTHORS_ATLASSIAN']) {
    for (const { person, artifact } of results[q] ?? []) {
      const row = pr(artifact);
      if (!row) continue;
      notePerson(person);
      row.author = person.personId;
    }
  }
  for (const { person, artifact } of results.PR_REVIEWERS ?? []) {
    const row = pr(artifact);
    if (!row) continue;
    notePerson(person);
    if (person.personId !== row.author && !row.reviewers.some((r) => r.personId === person.personId)) {
      row.reviewers.push({ personId: person.personId, at: artifact.updatedAt ?? artifact.createdAt });
    }
  }

  const pages = new Map();
  const page = (a) => {
    let row = pages.get(a.id);
    if (!row) {
      const serviceId = serviceForUrl(a.url, services);
      if (!serviceId) return null;
      row = { id: a.id, serviceId, title: a.title, kind: /runbook/i.test(a.title) ? 'runbook' : 'page', url: a.url, createdBy: null, createdAt: a.createdAt, editors: [] };
      pages.set(a.id, row);
    }
    return row;
  };
  for (const { person, artifact } of results.DOC_CREATORS ?? []) {
    const row = page(artifact);
    if (!row) continue;
    notePerson(person);
    row.createdBy = person.personId;
  }
  // The last editor is dated by the page's last update. Collaborators are only known to have
  // touched the page at some point, so they are dated by its creation: one fresh edit by
  // someone else must not make everyone ever listed look recent.
  // Contributors are a history too: with one on a page the last update was theirs, with several
  // nobody can say whose it was.
  const contributorsOf = new Map();
  for (const { person, artifact } of results.CONFLUENCE_CONTRIBUTORS ?? []) {
    contributorsOf.set(artifact.id, (contributorsOf.get(artifact.id) ?? new Set()).add(person.personId));
  }
  const contributedAt = (a) => (contributorsOf.get(a.id).size === 1 ? a.updatedAt ?? a.createdAt : a.createdAt ?? a.updatedAt);
  const editorRows = [
    ...(results.DOC_EDITORS ?? []).map((r) => ({ ...r, at: r.artifact.updatedAt ?? r.artifact.createdAt })),
    ...(results.CONFLUENCE_CONTRIBUTORS ?? []).map((r) => ({ ...r, at: contributedAt(r.artifact) })),
    ...(results.DOC_COLLABORATORS ?? []).map((r) => ({ ...r, at: r.artifact.createdAt ?? r.artifact.updatedAt })),
  ];
  for (const { person, artifact, at } of editorRows) {
    const row = page(artifact);
    if (!row) continue;
    notePerson(person);
    const existing = row.editors.find((e) => e.personId === person.personId);
    if (existing) existing.at = later(existing.at, at);
    else row.editors.push({ personId: person.personId, at });
  }

  const incidents = [];
  for (const { person, artifact } of results.WORK_ITEM_ASSIGNEES ?? []) {
    // Only work items marked as incidents: an untyped task is not an incident.
    if (String(artifact.subtype ?? '').toUpperCase() !== 'INCIDENT') continue;
    const serviceId = serviceForUrl(artifact.url, services) ?? serviceFromTitle(artifact.title, services);
    if (!serviceId) continue;
    notePerson(person);
    // Resolution credit only for incidents that are resolved; an open one counts as assigned,
    // dated when it opened, so a later update can't make old work look fresh.
    const resolved = RESOLVED.test(String(artifact.status ?? ''));
    incidents.push({
      id: artifact.id,
      serviceId,
      title: artifact.title,
      url: artifact.url,
      assignee: person.personId,
      openedAt: artifact.createdAt,
      resolver: resolved ? person.personId : null,
      resolvedAt: resolved ? artifact.updatedAt : null,
    });
  }

  return {
    people: [...people.values()],
    pullRequests: [...prs.values()].filter((p) => p.author || p.reviewers.length),
    pages: [...pages.values()],
    incidents,
  };
}

const RESOLVED = /^(done|resolved|closed|complete(d)?|fixed)$/i;

/** A service named as a whole word in the title ("api" doesn't match "payments-api-v2 rollout"). */
function serviceFromTitle(title, services) {
  // Ids may hold letters, digits, '-', '_' and '.'; a trailing '.' is sentence punctuation.
  const words = (title ?? '').toLowerCase().split(/[^a-z0-9._-]+/).map((w) => w.replace(/\.+$/, ''));
  return services.find((s) => words.includes(s.id.toLowerCase()))?.id ?? null;
}
/** Jira search results (one JQL per service) -> incidents. Assignee counts at open and resolve. */
export function incidentsFromJira(issuesByService, siteUrl = '') {
  const incidents = [];
  const people = new Map();
  for (const [serviceId, issues] of Object.entries(issuesByService)) {
    for (const issue of issues) {
      const f = issue.fields ?? {};
      // A handover item can mention a service ("Shadow the next payments-api incident"), so an
      // incident JQL may match it. It is practice, counted on its own, never an incident.
      if ((f.labels ?? []).includes('understudy')) continue;
      const assignee = f.assignee?.accountId;
      if (!assignee) continue;
      people.set(assignee, { id: assignee, name: f.assignee.displayName ?? null, email: f.assignee.emailAddress ?? null, kind: 'atlassian' });
      incidents.push({
        id: `jira-${issue.id}`,
        key: issue.key,
        serviceId,
        title: f.summary ?? issue.key,
        url: siteUrl ? `${siteUrl}/browse/${issue.key}` : null,
        assignee,
        openedAt: f.created ? new Date(f.created).toISOString() : null,
        resolver: f.resolutiondate ? assignee : null,
        resolvedAt: f.resolutiondate ? new Date(f.resolutiondate).toISOString() : null,
      });
    }
  }
  return { incidents, people: [...people.values()] };
}

/**
 * Sample mode: keep each bundled collection unless the graph returned (nearly) all of it.
 * Returns the merged dataset and where each lane's data came from.
 */
export function mergeSampleWithGraph(bundled, fromGraph) {
  const provenance = {};
  const pick = (key, lane) => {
    const g = fromGraph?.[key] ?? [];
    const enough = g.length >= Math.floor(0.9 * bundled[key].length);
    provenance[lane] = enough ? 'graph' : 'bundled';
    if (!enough && g.length) provenance[`${lane}Found`] = { graph: g.length, bundled: bundled[key].length };
    return enough ? g : bundled[key];
  };
  const merged = {
    ...bundled,
    pullRequests: pick('pullRequests', 'code'),
    incidents: pick('incidents', 'incidents'),
    pages: pick('pages', 'docs'),
  };
  return { dataset: merged, provenance };
}

/** owner/repo from a pull request URL on GitHub, GitLab or Bitbucket; null otherwise. */
export function repoFromPrUrl(url) {
  const m = /^https?:\/\/[^/]+\/(.+?)\/(?:-\/)?(?:pull|pulls|pull-requests|merge_requests)\/\d+/i.exec(url ?? '');
  if (!m) return null;
  const parts = m[1].replace(/\/(?:projects|repos)\//i, '/').split('/').filter(Boolean);
  return parts.length >= 2 ? parts.slice(-2).join('/') : null;
}

/** The Confluence space key in a page URL, or null. */
export function spaceFromPageUrl(url) {
  return /\/spaces\/([^/]+)\//i.exec(url ?? '')?.[1] ?? null;
}

const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * FR-9 onboarding: drafts a service map from what the signed-in user can already see, so
 * live mode doesn't start with a blank JSON box. One service per repository; a Confluence
 * space joins a service when its pages mention the service by name; incidents use the first
 * Jira space that looks like an incident or ops space. The admin reviews it before saving.
 *
 * @param {{ prs: {url:string}[], pages: {url:string,title:string}[], projects: {key:string,name:string}[] }} input
 */
export function suggestServiceMap({ prs = [], pages = [], projects = [], exclude = [] }) {
  const repos = new Map();
  for (const pr of prs) {
    const repo = repoFromPrUrl(pr.url);
    if (repo) repos.set(repo, (repos.get(repo) ?? 0) + 1);
  }
  // Incidents: a space named for incidents first, then ops, on-call or SRE spaces, never the
  // space handover items go to (it would only find the handovers).
  const candidates = projects.filter((p) => !exclude.includes(p.key));
  const incidentProject =
    candidates.find((p) => /incident/i.test(`${p.key} ${p.name}`)) ??
    candidates.find((p) => /\bops\b|operations|on-?call|\bsre\b|status/i.test(`${p.key} ${p.name}`)) ??
    null;
  const services = [...repos.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 30)
    .map(([repo]) => {
      const id = slug(repo.split('/')[1]);
      const words = id.split('-').filter((w) => w.length > 2);
      const spaces = new Set();
      for (const page of pages) {
        const space = spaceFromPageUrl(page.url);
        const title = slug(page.title ?? '');
        if (space && (title.includes(id) || (words.length > 1 && words.every((w) => title.includes(w))))) spaces.add(space);
      }
      return {
        id,
        name: id,
        repos: [repo],
        incidentJql: incidentProject ? `project = ${incidentProject.key} AND text ~ "${id}" AND (labels is EMPTY OR labels not in (understudy))` : null,
        confluenceSpaces: [...spaces],
      };
    });
  const seen = new Set();
  return services.filter((s) => (seen.has(s.id) ? false : seen.add(s.id)));
}

/**
 * One person can reach us twice: as an outside user (a code host's author) and as an
 * Atlassian account (Confluence, Jira). Records that share an email become one person,
 * keyed by the Atlassian account when there is one, and every reference is rewritten.
 */
export function mergePeopleByEmail(dataset) {
  const byEmail = new Map();
  for (const p of dataset.people) {
    const email = p.email?.trim().toLowerCase();
    if (!email) continue;
    const prev = byEmail.get(email);
    if (!prev || (p.kind === 'atlassian' && prev.kind !== 'atlassian')) byEmail.set(email, p);
  }
  const alias = new Map();
  for (const p of dataset.people) {
    const keep = byEmail.get(p.email?.trim().toLowerCase());
    if (keep && keep.id !== p.id) alias.set(p.id, keep.id);
  }
  if (!alias.size) return dataset;
  const id = (x) => (x == null ? x : alias.get(x) ?? x);
  const dedupe = (list) => {
    const seen = new Map();
    for (const e of list) {
      const k = id(e.personId);
      const prev = seen.get(k);
      if (!prev || (e.at ?? '') > (prev.at ?? '')) seen.set(k, { ...e, personId: k });
    }
    return [...seen.values()];
  };
  const people = new Map();
  for (const p of dataset.people) {
    const k = id(p.id);
    const prev = people.get(k);
    people.set(k, { ...p, ...prev, id: k, name: prev?.name ?? p.name, kind: prev?.kind === 'atlassian' ? 'atlassian' : p.kind });
  }
  return {
    ...dataset,
    people: [...people.values()],
    pullRequests: dataset.pullRequests.map((r) => ({ ...r, author: id(r.author), reviewers: dedupe(r.reviewers ?? []).filter((e) => e.personId !== id(r.author)) })),
    pages: dataset.pages.map((g) => ({ ...g, createdBy: id(g.createdBy), editors: dedupe(g.editors ?? []) })),
    incidents: dataset.incidents.map((i) => ({ ...i, assignee: id(i.assignee), resolver: id(i.resolver) })),
  };
}

const LANE_KEYS = { code: 'pullRequests', docs: 'pages', incidents: 'incidents' };

/**
 * A lane whose read was partial (out of time, an error, a skipped query) keeps the previous
 * cache's data instead of being overwritten with less, so partial reads never look like drops.
 */
export function keepLanes(next, prev, partialLanes) {
  if (!prev || !partialLanes.length) return next;
  const out = { ...next };
  for (const lane of partialLanes) {
    const key = LANE_KEYS[lane];
    if (key && (prev[key]?.length ?? 0) > (next[key]?.length ?? 0)) out[key] = prev[key];
  }
  return out;
}
