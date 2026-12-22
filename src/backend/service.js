import {
  LANES,
  LANE_LABELS,
  computeCoverage,
  coverageState,
  sureChange,
  sureCount,
  staleParts,
  diffSnapshots,
  evidenceFor,
  planHandovers,
  simulateAbsence,
  toSnapshot,
  trustedDiff,
} from '../engine/index.js';
import { getIngestStatus } from './connector.js';
import { loadDataset, syncAsUser } from './data.js';
import {
  addAudit,
  deleteHandover,
  findHandoverByIssue,
  forgetAccount,
  listStoredAccounts,
  refreshAccount,
  getSettings,
  insertHandover,
  latestSnapshots,
  listAudit,
  saveSettings,
  saveSnapshot,
  setHandoverClosed,
  snapshotAtOrBefore,
} from './db.js';
import { configuredQueries, readGraph } from './graph.js';
import { addComment, createHandoverIssue, createWatchIssue, getIssueResolution, isJiraAdmin, listProjects, lookupUsers } from './jira.js';
import { suggestServiceMap as draftServiceMap } from './assemble.js';

const STALE_MS = 6 * 3600_000;

// ---------------------------------------------------------------- privacy (FR-7)

/** The map never carries people or weights: counts and states only. */
export function publicCoverage(coverage) {
  return coverage.services.map((s) => ({
    id: s.id,
    name: s.name,
    coverage: s.coverage,
    noData: s.noData,
    state: coverageState(s.coverage),
    weakestLanes: s.weakestLanes,
    lanes: Object.fromEntries(
      LANES.map((l) => {
        const { count, practiceCount = 0, noData } = s.lanes[l];
        const sure = sureCount(count, practiceCount);
        return [l, { count, practiceCount, sure, noData: Boolean(noData), state: coverageState(sure) }];
      }),
    ),
  }));
}

/** One id or several (people away at once) -> a list of ids, or null for none. */
function awayIds(personId) {
  const ids = [].concat(personId ?? []).filter(Boolean);
  return ids.length ? ids : null;
}

const joinNames = (names) => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

function personName(dataset, id) {
  if (Array.isArray(id)) return joinNames(id.map((x) => personName(dataset, x)));
  return dataset.people.find((p) => p.id === id)?.name ?? 'Someone';
}

// ---------------------------------------------------------------- snapshots (FR-5)

/** Saves a snapshot when coverage changed, and returns the change since the one before. */
export async function recordSnapshot(mode, coverage) {
  const current = toSnapshot(coverage);
  const [latest, previous] = await latestSnapshots(mode, 2);
  let since = latest;
  if (!latest || diffSnapshots(latest, current).length) {
    await saveSnapshot(mode, current);
  } else {
    since = previous;
  }
  return { since: since?.computedAt ?? null, changes: diffSnapshots(since, current) };
}

export async function recompute() {
  const settings = await getSettings();
  const { dataset } = await loadDataset(settings);
  const coverage = computeCoverage(dataset);
  return recordSnapshot(settings.mode, coverage);
}

// ---------------------------------------------------------------- page data

/**
 * Re-checks handover items as the signed-in user: closed or reopened. The issue trigger reads as
 * the app, which can miss items in projects the app user can't browse; this is the backstop.
 * Jira answers "not found" both for a deleted item and for one this viewer can't see, so an item
 * that can't be read is left alone: only Jira's delete event removes a record.
 * Open items first, then the newest closed ones, 20 in all.
 */
async function reconcileHandovers(dataset) {
  const tracked = dataset.handovers.filter((h) => h.issueId);
  const items = [...tracked.filter((h) => !h.closedAt), ...tracked.filter((h) => h.closedAt)].slice(0, 20);
  let changed = 0;
  // In parallel: one round trip's worth of latency, however many items are open.
  const results = await Promise.all(items.map((h) => getIssueResolution(h.issueId, { asUser: true }).catch(() => null)));
  for (const [i, h] of items.entries()) {
    const res = results[i];
    if (res?.exists && res.done && !h.closedAt) {
      await setHandoverClosed(h.id, res.resolvedAt);
      changed++;
    } else if (res?.exists && !res.done && h.closedAt) {
      await setHandoverClosed(h.id, null); // reopened: the practice no longer counts
      changed++;
    }
  }
  return changed;
}

export async function getOverview({ accountId, refresh = false } = {}) {
  let settings = await getSettings();
  let { dataset, provenance, syncedAt } = await loadDataset(settings);

  // Graph reads need a user. The page paints from the cache first and asks for a refresh
  // in the background when the cache is stale, so the first open never waits on the graph.
  let sync = null;
  const stale = !syncedAt || Date.now() - Date.parse(syncedAt) > STALE_MS;
  if (refresh) {
    sync = await syncAsUser(settings).catch((err) => ({ synced: false, reason: 'error', error: String(err.message ?? err) }));
    if (sync.synced) ({ dataset, provenance, syncedAt } = await loadDataset(settings));
  }
  if (await reconcileHandovers(dataset).catch(() => 0)) ({ dataset, provenance, syncedAt } = await loadDataset(settings));

  const coverage = computeCoverage(dataset);
  const delta = await recordSnapshot(settings.mode, coverage);

  // A person's own view: only the lanes the signed-in person holds, live mode only.
  let mine = null;
  if (settings.mode === 'live' && accountId && dataset.people.some((p) => p.id === accountId)) {
    const sim = simulateAbsence(dataset, accountId);
    mine = { holds: sim.holds, gaps: sim.gaps.map(({ serviceId, serviceName, lane, before, after }) => ({ serviceId, serviceName, lane, before, after })) };
  }

  return {
    mode: settings.mode,
    company: settings.mode === 'sample' ? dataset.company : null,
    computedAt: coverage.computedAt,
    services: publicCoverage(coverage),
    delta,
    provenance,
    syncedAt,
    stale: stale && !sync?.synced,
    sync,
    ingest: settings.mode === 'sample' ? await getIngestStatus() : null,
    whatIfEnabled: settings.whatIfEnabled,
    people: settings.whatIfEnabled
      ? dataset.people.map((p) => ({ id: p.id, name: p.name, role: p.role ?? null })).sort((a, b) => a.name.localeCompare(b.name))
      : [],
    handovers: dataset.handovers.map((h) => ({
      issueKey: h.issueKey,
      serviceId: h.serviceId,
      lane: h.lane,
      personName: h.personName,
      summary: h.summary,
      closedAt: h.closedAt,
      practice: Boolean(h.closedAt) && !hasRealWorkSince(dataset, h),
    })),
    projectKey: settings.projectKey,
    mine,
  };
}

/** True when the handover's person has real (non-handover) work in that lane since the item was created. */
function hasRealWorkSince(dataset, h) {
  if (dataset.synthetic) return false; // sample history is re-dated to now; it is never new work
  const since = Date.parse(h.createdAt ?? h.closedAt ?? 0);
  const items = evidenceFor(dataset, h.serviceId, h.lane, { limit: 500 });
  return items.some((i) => i.type !== 'handover' && i.people.some((p) => p.personId === h.personId && Date.parse(p.at) >= since));
}

/**
 * The work behind one cell. With absence planning off, the admin has chosen not to name individuals,
 * so the evidence shows the work and the roles but not who did it.
 */
export async function getEvidence({ serviceId, lane }) {
  if (!LANES.includes(lane)) throw new Error('Unknown lane');
  const settings = await getSettings();
  const { dataset } = await loadDataset(settings);
  const named = settings.whatIfEnabled;
  const items = evidenceFor(dataset, serviceId, lane, { limit: 40 }).map((item) => ({
    ...item,
    people: item.people.map((p) => ({ name: named ? personName(dataset, p.personId) : null, roles: p.roles, at: p.at })),
  }));
  return { serviceId, lane, laneLabel: LANE_LABELS[lane], items, namesHidden: !named };
}

async function requireWhatIf(settings) {
  if (!settings.whatIfEnabled) throw new Error('An admin has turned off absence planning for this site.');
}

const shortDate = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

/** "Jan 4 to Feb 15, parental leave" from an optional { reason, from, to }. */
export function describeAbsence(absence) {
  if (!absence) return '';
  const { reason, from, to } = absence;
  const when = from && to ? `${shortDate(from)} to ${shortDate(to)}` : from ? `from ${shortDate(from)}` : to ? `until ${shortDate(to)}` : '';
  return [when, reason ? reason.toLowerCase() : ''].filter(Boolean).join(', ');
}

/** Due date for handover items: a week before the absence starts, if that is still ahead. */
export function handoverDueDate(absence, now = Date.now()) {
  if (!absence?.from) return null;
  const due = Date.parse(`${absence.from}T12:00:00Z`) - 7 * 86_400_000;
  if (Number.isNaN(due)) return null;
  const today = new Date(now).toISOString().slice(0, 10);
  const d = new Date(due).toISOString().slice(0, 10);
  return d > today ? d : null;
}

export async function whatIf({ personId: requested, reason, from, to }, { accountId } = {}) {
  const settings = await getSettings();
  await requireWhatIf(settings);
  const { dataset } = await loadDataset(settings);
  const personId = awayIds(requested);
  if (!personId || personId.some((id) => !dataset.people.some((p) => p.id === id))) throw new Error('That person is not in this data.');
  const absence = describeAbsence({ reason, from, to });
  await addAudit({
    accountId,
    action: 'what-if',
    subject: `${personName(dataset, personId)}${absence ? ` (${absence})` : ''}`,
    // Adjusting the reason or dates for the same people updates one entry instead of adding many.
    sameAs: personName(dataset, personId),
  }).catch((err) => console.warn('audit write failed:', String(err?.message ?? err)));
  const sim = simulateAbsence(dataset, personId);
  const plan = planHandovers(dataset, { absentPersonId: personId });
  return {
    personId,
    personName: personName(dataset, personId),
    absence: absence || null,
    services: publicCoverage(sim.after),
    before: publicCoverage(sim.before),
    gaps: sim.gaps,
    holds: sim.holds,
    soleEditorPages: sim.soleEditorPages,
    plan,
  };
}

export async function getPlan({ personId: requested } = {}, { accountId } = {}) {
  const settings = await getSettings();
  const personId = awayIds(requested);
  if (personId) await requireWhatIf(settings);
  const { dataset } = await loadDataset(settings);
  // Every way of planning someone's absence is logged, not only the page's absence tab.
  // Always logged; the server folds repeats (the same person, by the same account, within ten
  // minutes of planning or creating) into a time refresh, so the browser can't skip the entry.
  if (personId) {
    const name = personName(dataset, personId);
    await addAudit({ accountId, action: 'what-if', subject: `${name} (handover plan)`, sameAs: name, keepSubject: true, sameAsActions: ['what-if', 'handover'] }).catch((err) =>
      console.warn('audit write failed:', String(err?.message ?? err)),
    );
  }
  const plan = planHandovers(dataset, { absentPersonId: personId });
  return { personId, plan, code: planCode(plan) };
}

/**
 * FR-4: creates one Jira work item per selected proposal, as the current user.
 * The plan is recomputed here, so the client only says which proposals to create.
 */
/**
 * A short code for a drafted plan: which gaps, and who takes each. The agent shows it with the
 * draft and passes it back on create, so the create step refuses if the plan has changed.
 */
export function planCode(plan) {
  const text = plan
    .filter((p) => p.candidate && !p.pendingIssueKey)
    .map((p) => `${p.id}=${p.candidate.personId}`)
    .sort()
    .join('|');
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
  return h.toString(36).toUpperCase().padStart(7, '0').slice(-6);
}

export async function createHandovers({ proposalIds, personId: requested, projectKey, absence, expectCode }, { accountId, via = '' } = {}) {
  const settings = await getSettings();
  const personId = awayIds(requested);
  if (personId) await requireWhatIf(settings);
  const key = projectKey ?? settings.projectKey;
  if (!key) throw new Error('Choose a Jira space for handover work items first.');
  const { dataset } = await loadDataset(settings);
  const plan = planHandovers(dataset, { absentPersonId: personId ?? null });
  if (expectCode && planCode(plan) !== expectCode) {
    return { created: [], failed: [], stale: true, code: planCode(plan) };
  }
  const wanted = plan.filter((p) => proposalIds.includes(p.id) && !p.pendingIssueKey && p.candidate);
  const away = personId ? describeAbsence(absence) : '';
  const dueDate = personId ? handoverDueDate(absence) : null;

  const created = [];
  const failed = [];
  for (const p of wanted) {
    const candidate = dataset.people.find((x) => x.id === p.candidate.personId);
    const summary = `${p.task.title} (${p.candidate.name})`;
    const lines = [
      p.task.detail,
      `Understudy: ${p.candidate.name}. ${p.mentor ? `Mentor: ${p.mentor.name}.` : ''}`.trim(),
      `Why: ${p.serviceName} ${LANE_LABELS[p.lane].toLowerCase()} ${p.after === 0 ? 'would have nobody who could step in' : 'would rest on one person'}${
        personId ? ` while ${personName(dataset, personId)} is away${away ? ` (${away})` : ''}` : ''
      }.`,
      ...(dueDate ? [`Aim to finish by ${shortDate(dueDate)}, a week before the absence starts.`] : []),
      'When this work item is done, Understudy counts it as practice in that lane. Practice fades within weeks unless real work in the lane follows, so the goal is the real exposure, not the ticket.',
    ];
    if (settings.mode === 'sample') lines.push('Sample data: the people named here are fictional members of Fernhill Payments.');
    try {
      const issue = await createHandoverIssue({
        projectKey: key,
        summary,
        lines,
        labels: ['understudy', `understudy-${p.lane}`, `understudy-${p.serviceId}`.slice(0, 255)],
        assigneeAccountId: candidate?.accountId ?? null,
        dueDate,
      });
      await insertHandover(settings.mode, {
        id: `h-${issue.id}`,
        issueId: issue.id,
        issueKey: issue.key,
        serviceId: p.serviceId,
        lane: p.lane,
        personId: p.candidate.personId,
        personName: p.candidate.name,
        summary,
        createdAt: new Date().toISOString(),
      });
      created.push({ proposalId: p.id, issueKey: issue.key, summary, dropped: issue.dropped ?? [] });
    } catch (err) {
      failed.push({ proposalId: p.id, error: String(err.message ?? err) });
    }
  }
  if (created.length) {
    // The first space anyone creates items in becomes the default. If an admin creates items and
    // no alert space is set, alerts go there too, and the watch item is created now, as that admin.
    const patch = settings.projectKey ? {} : { projectKey: key };
    if (!settings.alertProjectKey && settings.alertsEnabled !== false && (await isJiraAdmin().catch(() => false))) {
      patch.alertProjectKey = key;
      try {
        patch.watchIssueKey = await createWatchIssue(key, { asUser: true });
      } catch (err) {
        patch.alertError = `Couldn't create the coverage watch item: ${String(err.message ?? err).slice(0, 200)}`;
      }
    }
    if (Object.keys(patch).length) await saveSettings(patch);
  }
  if (personId && created.length) {
    await addAudit({
      accountId,
      action: 'handover',
      subject: `${personName(dataset, personId)} (${created.length} ${created.length === 1 ? 'item' : 'items'} in ${key}${via})`,
    }).catch((err) => console.warn('audit write failed:', String(err?.message ?? err)));
  }
  return { created, failed };
}

// ---------------------------------------------------------------- events (FR-5)

/** Jira issue updated or deleted: if it is a handover item, record the close and recompute. */
export async function handleIssueEvent(event) {
  const issueId = event?.issue?.id;
  if (!issueId) return { handled: false };
  const handover = await findHandoverByIssue(issueId);
  if (!handover) return { handled: false };

  if (event?.eventType === 'avi:jira:deleted:issue') {
    await deleteHandover(handover.id);
    return { handled: true, changed: true, deleted: true, delta: await recompute() };
  }
  const res = await getIssueResolution(issueId);
  if (!res.exists) return { handled: true, changed: false }; // the app can't see it, which says nothing about its status
  const closedAt = res.done ? res.resolvedAt : null;
  if ((closedAt ?? null) === (handover.closedAt ?? null)) return { handled: true, changed: false };
  await setHandoverClosed(handover.id, closedAt);
  const delta = await recompute();
  return { handled: true, changed: true, delta };
}

// ---------------------------------------------------------------- settings

export async function getSettingsView() {
  const settings = await getSettings();
  const admin = await isJiraAdmin().catch(() => false);
  const projects = await listProjects().catch(() => []);
  let audit = [];
  if (admin) {
    audit = await listAudit(20).catch((err) => (console.warn('audit read failed:', String(err?.message ?? err)), []));
    const names = await lookupUsers([...new Set(audit.map((a) => a.accountId).filter(Boolean))]).catch(() => new Map());
    audit = audit.map((a) => ({ at: a.at, action: a.action, subject: a.subject, by: names.get(a.accountId) ?? 'Someone' }));
  }
  return {
    settings,
    isAdmin: admin,
    projects,
    queries: configuredQueries().map((q) => q.name),
    ingest: await getIngestStatus(),
    audit,
  };
}

/** Drafts a service map from the repositories and pages the user can see (FR-9 onboarding). */
export async function suggestServiceMap() {
  const { results } = await readGraph({ only: ['PR_AUTHORS_ATLASSIAN', 'PR_AUTHORS', 'DOC_CREATORS', 'CONFLUENCE_CONTRIBUTORS'], totalBudgetMs: 12000 });
  const artifacts = (names) => names.flatMap((n) => (results[n] ?? []).map((r) => r.artifact));
  const projects = await listProjects().catch(() => []);
  const settings = await getSettings();
  const exclude = [settings.projectKey, settings.alertProjectKey].filter(Boolean);
  const map = draftServiceMap({ prs: artifacts(['PR_AUTHORS_ATLASSIAN', 'PR_AUTHORS']), pages: artifacts(['DOC_CREATORS', 'CONFLUENCE_CONTRIBUTORS']), projects, exclude });
  return { serviceMap: map, configured: configuredQueries().length > 0 };
}

/** jira:issuePanel: what a handover item is for and whether it has counted yet. */
export async function getIssueHandover({ issueId }) {
  const handover = issueId ? await findHandoverByIssue(issueId) : null;
  if (!handover) return { handover: null };
  const settings = await getSettings();
  const { dataset } = await loadDataset(settings);
  const coverage = computeCoverage(dataset);
  const service = coverage.services.find((s) => s.id === handover.serviceId);
  const lane = service?.lanes[handover.lane];
  const h = dataset.handovers.find((x) => x.id === handover.id) ?? handover;
  const mine = lane?.understudies.find((u) => u.personId === handover.personId) ?? null;
  return {
    handover: {
      issueKey: h.issueKey,
      serviceName: service?.name ?? handover.serviceId,
      lane: handover.lane,
      laneLabel: LANE_LABELS[handover.lane],
      personName: h.personName,
      closedAt: h.closedAt ?? null,
      count: lane?.count ?? 0,
      practiceCount: lane?.practiceCount ?? 0,
      counted: Boolean(mine),
      practice: Boolean(mine?.practice),
      evidenced: Boolean(h.closedAt) && hasRealWorkSince(dataset, h),
      mode: settings.mode,
    },
  };
}

export async function updateSettings(patch) {
  const allowed = {};
  if ('projectKey' in patch) allowed.projectKey = patch.projectKey || null;
  // Where alerts go is an admin's choice: anyone may change the default space for handovers,
  // but that must not move the alerts or create the watch item as them.
  const adminKeys = ['mode', 'whatIfEnabled', 'serviceMap', 'alertsEnabled', 'alertProjectKey'];
  const needsAdmin = adminKeys.some((k) => k in patch);
  const admin = needsAdmin ? await isJiraAdmin() : 'projectKey' in patch ? await isJiraAdmin().catch(() => false) : false;
  if (needsAdmin) {
    if (!admin) throw new Error('Only a Jira admin can change this setting.');
    if ('mode' in patch) allowed.mode = patch.mode === 'live' ? 'live' : 'sample';
    if ('whatIfEnabled' in patch) allowed.whatIfEnabled = Boolean(patch.whatIfEnabled);
    if ('serviceMap' in patch) allowed.serviceMap = validateServiceMap(patch.serviceMap);
    if ('alertsEnabled' in patch) allowed.alertsEnabled = Boolean(patch.alertsEnabled);
    if ('alertProjectKey' in patch) allowed.alertProjectKey = patch.alertProjectKey || null;
  }
  const before = await getSettings();
  // An admin's first default space is also where alerts go, until an admin picks another.
  if (admin && allowed.projectKey && !before.alertProjectKey && !('alertProjectKey' in allowed)) allowed.alertProjectKey = allowed.projectKey;
  if ('alertProjectKey' in allowed && allowed.alertProjectKey !== before.alertProjectKey) allowed.watchIssueKey = null;
  let settings = await saveSettings(allowed);
  // Create the coverage watch item now, as the admin who set this up, so the nightly job
  // (which runs as the app) only has to comment on it.
  if (admin && settings.alertsEnabled !== false && settings.alertProjectKey && !settings.watchIssueKey) {
    try {
      settings = await saveSettings({ watchIssueKey: await createWatchIssue(settings.alertProjectKey, { asUser: true }), alertError: null });
    } catch (err) {
      settings = await saveSettings({ alertError: `Couldn't create the coverage watch item: ${String(err.message ?? err).slice(0, 200)}` });
    }
  }
  await recompute();
  return settings;
}

/** FR-9: [{ id, name?, repos: [], incidentJql?, confluenceSpaces: [] }] */
export function validateServiceMap(input) {
  const list = typeof input === 'string' ? JSON.parse(input) : input;
  if (!Array.isArray(list)) throw new Error('The service map must be a list of services.');
  const seen = new Set();
  return list.map((s, i) => {
    const id = String(s.id ?? '').trim();
    if (!/^[a-z0-9][a-z0-9-_.]{0,62}$/i.test(id)) throw new Error(`Service ${i + 1} needs an id made of letters, numbers and dashes.`);
    if (seen.has(id)) throw new Error(`Service ${id} is listed twice.`);
    seen.add(id);
    return {
      id,
      name: String(s.name ?? id),
      repos: (s.repos ?? []).map(String),
      incidentJql: s.incidentJql ? String(s.incidentJql) : null,
      confluenceSpaces: (s.confluenceSpaces ?? []).map(String),
    };
  });
}

export async function refresh() {
  const settings = await getSettings();
  return syncAsUser(settings);
}

/**
 * jira:dashboardGadget: the three riskiest services and the change over the last week.
 * Reads only cached data, so it loads fast on a dashboard and needs no graph call.
 */
export async function getGadget() {
  const settings = await getSettings();
  const { dataset } = await loadDataset(settings);
  const coverage = computeCoverage(dataset);
  const services = publicCoverage(coverage);
  const cells = services.flatMap((s) => LANES.filter((l) => !s.lanes[l].noData).map((l) => s.lanes[l].sure));
  const weekAgo = await snapshotAtOrBefore(settings.mode, new Date(Date.now() - 7 * 86_400_000).toISOString()).catch(() => null);
  const changes = diffSnapshots(weekAgo, toSnapshot(coverage));
  const total = (s) => LANES.reduce((n, l) => n + s.lanes[l].count, 0);
  const riskiest = [...services]
    .sort((a, b) => a.coverage - b.coverage || total(a) - total(b) || a.name.localeCompare(b.name))
    .filter((s) => s.coverage <= 1 && !s.noData)
    .slice(0, 3)
    .map((s) => ({ id: s.id, name: s.name, coverage: s.coverage, weakestLanes: s.weakestLanes.map((l) => LANE_LABELS[l]) }));
  return {
    mode: settings.mode,
    company: settings.mode === 'sample' ? dataset.company : null,
    none: cells.filter((n) => n === 0).length,
    single: cells.filter((n) => n === 1).length,
    lanes: cells.length,
    riskiest,
    week: weekAgo ? { gained: changes.filter((c) => c.to > c.from).length, lost: changes.filter((c) => c.to < c.from).length } : null,
  };
}

/**
 * Weekly: report the Atlassian accounts this app stores (Marketplace personal data rules).
 * Closed accounts are forgotten; updated ones get their cached names re-read.
 */
export async function reportPersonalData(report) {
  const accounts = await listStoredAccounts();
  let closed = 0;
  let updated = 0;
  for (let i = 0; i < accounts.length; i += 90) {
    const updates = (await report(accounts.slice(i, i + 90))) ?? [];
    for (const u of updates) {
      if (u.status === 'closed') {
        await forgetAccount(u.accountId);
        closed++;
      } else if (u.status === 'updated') {
        await refreshAccount(u.accountId);
        updated++;
      }
    }
  }
  return { reported: accounts.length, closed, updated };
}

/** The lines of a coverage alert, or [] when nothing dropped to one person or nobody. */
export function alertLines(changes, services) {
  const name = (id) => services.find((s) => s.id === id)?.name ?? id;
  const count = (n) => (n === 0 ? 'nobody' : n === 1 ? 'one person' : `${n} people`);
  const what = { code: 'knows the code', incidents: 'could take an incident', docs: 'has kept the docs up to date' };
  // A lane drops when fewer people count, or when it rests on one person plus practice.
  const drops = changes.filter((c) => {
    const sure = sureChange(c);
    return sure.to <= 1 && (c.to < c.from || sure.to < sure.from);
  });
  const now = (c) => {
    const n = sureChange(c).to;
    const practice = c.toPractice && c.to > c.toPractice ? `, plus ${c.toPractice} in practice` : '';
    return `${count(n)} ${n === 1 ? 'now' : 'left who'} ${what[c.lane]}${practice}`.replace('one person now', 'only one person now');
  };
  if (!drops.length) return [];
  return [
    `Coverage dropped on ${drops.length === 1 ? 'one lane' : `${drops.length} lanes`}:`,
    ...drops.map((c) => `${name(c.serviceId)}: ${now(c)} (was ${count(c.from)}).`),
    'This usually means recent work moved elsewhere or practice credit faded. Open Understudy to plan a handover.',
  ];
}

/**
 * Nightly: when a lane drops to one person or nobody, comment on the coverage watch work item
 * (created on first use in the default space). Managers watch that item to get the alert.
 */
export async function postCoverageAlerts(now = Date.now()) {
  const settings = await getSettings();
  const space = settings.alertProjectKey ?? null;
  if (settings.alertsEnabled === false || (!space && !settings.watchIssueKey)) return { posted: false };
  const { dataset, provenance = {}, syncedAt } = await loadDataset(settings);

  const post = async (lines) => {
    let key = settings.watchIssueKey;
    if (!key || !(await addComment(key, lines))) {
      if (!space) throw new Error('No alert space is set');
      key = await createWatchIssue(space);
      await addComment(key, lines);
    }
    return key;
  };
  const fail = async (err) => {
    const message = `Last night's alert couldn't be posted: ${String(err.message ?? err).slice(0, 200)}`;
    await saveSettings({ alertError: message });
    return { posted: false, error: message };
  };

  // Live data is read as a person (the graph needs a user), so it only refreshes when someone
  // opens Understudy. A lane or service not read in full for a day and a half would decay into
  // false drops: it is left out tonight, and named once in a notice, while the rest is checked.
  const stale = settings.mode === 'live' ? staleParts(provenance, syncedAt, now) : [];
  const staleKey = stale.length ? stale.map((p) => `${p.key}@${p.since ?? 'never'}`).sort().join(',') : null;
  const staleLines =
    staleKey && settings.staleNoticeFor !== staleKey
      ? [
          `Not read in full for over a day and a half, so left out of tonight's check: ${stale
            .map((p) => {
              const lane = LANE_LABELS[p.lane]?.toLowerCase() ?? p.lane;
              const what = p.serviceId ? `${dataset.services.find((x) => x.id === p.serviceId)?.name ?? p.serviceId} ${lane}` : `${lane}, all services`;
              return Number.isFinite(p.days) ? `${what} (${Math.floor(p.days)} days)` : `${what} (never read in full)`;
            })
            .join(', ')}.`,
          'Open Understudy in Jira to read the latest data; Settings, Sources shows any source that keeps failing.',
        ]
      : [];

  // Compare with what the last alert run saw, not the latest snapshot: page loads and issue
  // events also take snapshots, and a drop they record first must still be alerted.
  // The first run only records a baseline. The baseline moves on only after a successful post,
  // so a failed post is retried the next night instead of being lost.
  const current = toSnapshot(computeCoverage(dataset));
  const baseline = settings.alertBaseline?.mode === settings.mode ? settings.alertBaseline.snapshot : null;
  // A lane whose last read was partial, or that has no source at all, can't be trusted to have dropped.
  const untrusted = new Set([
    ...stale.map((p) => p.key),
    ...(provenance.partialLanes ?? []),
    ...(provenance.partialCells ?? []),
    ...['code', 'incidents', 'docs'].filter((l) => provenance[l] === 'none'),
  ]);
  // Untrusted cells keep their old baseline, so a drop hidden tonight is still reported later.
  const { changes, nextBaseline } = trustedDiff(baseline, current, untrusted);
  const drops = alertLines(changes, dataset.services);
  const lines = [...drops, ...(drops.length && staleLines.length ? [''] : []), ...staleLines];
  const noted = staleLines.length ? { staleNoticeFor: staleKey } : {};
  const advance = (extra = {}) => saveSettings({ alertBaseline: { mode: settings.mode, snapshot: nextBaseline }, alertError: null, ...extra });
  if (!lines.length) {
    await advance();
    return { posted: false };
  }
  try {
    const key = await post(lines);
    await advance({ watchIssueKey: key, ...noted });
    return { posted: true, issueKey: key, lines };
  } catch (err) {
    return fail(err);
  }
}
