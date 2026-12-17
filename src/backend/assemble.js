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
  for (const q of ['DOC_EDITORS', 'CONFLUENCE_CONTRIBUTORS']) {
    for (const { person, artifact } of results[q] ?? []) {
      const row = page(artifact);
      if (!row) continue;
      notePerson(person);
      const existing = row.editors.find((e) => e.personId === person.personId);
      const at = artifact.updatedAt ?? artifact.createdAt;
      if (existing) existing.at = later(existing.at, at);
      else row.editors.push({ personId: person.personId, at });
    }
  }

  const incidents = [];
  for (const { person, artifact } of results.WORK_ITEM_ASSIGNEES ?? []) {
    if (artifact.subtype && String(artifact.subtype).toUpperCase() !== 'INCIDENT') continue;
    const serviceId = serviceForUrl(artifact.url, services) ?? serviceFromTitle(artifact.title, services);
    if (!serviceId) continue;
    notePerson(person);
    incidents.push({
      id: artifact.id,
      serviceId,
      title: artifact.title,
      url: artifact.url,
      assignee: person.personId,
      openedAt: artifact.createdAt,
      resolver: person.personId,
      resolvedAt: artifact.updatedAt,
    });
  }

  return {
    people: [...people.values()],
    pullRequests: [...prs.values()].filter((p) => p.author || p.reviewers.length),
    pages: [...pages.values()],
    incidents,
  };
}

function serviceFromTitle(title, services) {
  const t = (title ?? '').toLowerCase();
  return services.find((s) => t.includes(s.id.toLowerCase()))?.id ?? null;
}

/** Jira search results (one JQL per service) -> incidents. Assignee counts at open and resolve. */
export function incidentsFromJira(issuesByService, siteUrl = '') {
  const incidents = [];
  const people = new Map();
  for (const [serviceId, issues] of Object.entries(issuesByService)) {
    for (const issue of issues) {
      const f = issue.fields ?? {};
      const assignee = f.assignee?.accountId;
      if (!assignee) continue;
      people.set(assignee, { id: assignee, name: f.assignee.displayName ?? null, kind: 'atlassian' });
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
export function suggestServiceMap({ prs = [], pages = [], projects = [] }) {
  const repos = new Map();
  for (const pr of prs) {
    const repo = repoFromPrUrl(pr.url);
    if (repo) repos.set(repo, (repos.get(repo) ?? 0) + 1);
  }
  const incidentProject = projects.find((p) => /incident|ops|on-?call|sre|status/i.test(`${p.key} ${p.name}`)) ?? null;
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
        incidentJql: incidentProject ? `project = ${incidentProject.key} AND text ~ "${id}"` : null,
        confluenceSpaces: [...spaces],
      };
    });
  const seen = new Set();
  return services.filter((s) => (seen.has(s.id) ? false : seen.add(s.id)));
}
