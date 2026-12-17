import {
  LANES,
  LANE_LABELS,
  computeCoverage,
  coverageState,
  diffSnapshots,
  evidenceFor,
  planHandovers,
  simulateAbsence,
  toSnapshot,
} from '../engine/index.js';
import { getIngestStatus } from './connector.js';
import { loadDataset, syncAsUser } from './data.js';
import { findHandoverByIssue, getSettings, insertHandover, latestSnapshots, saveSettings, saveSnapshot, setHandoverClosed } from './db.js';
import { configuredQueries } from './graph.js';
import { createHandoverIssue, getIssueResolution, isJiraAdmin, listProjects } from './jira.js';

const STALE_MS = 6 * 3600_000;

// ---------------------------------------------------------------- privacy (FR-7)

/** The map never carries people or weights: counts and states only. */
export function publicCoverage(coverage) {
  return coverage.services.map((s) => ({
    id: s.id,
    name: s.name,
    coverage: s.coverage,
    state: coverageState(s.coverage),
    weakestLanes: s.weakestLanes,
    lanes: Object.fromEntries(LANES.map((l) => [l, { count: s.lanes[l].count, state: coverageState(s.lanes[l].count) }])),
  }));
}

function personName(dataset, id) {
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

export async function getOverview({ accountId, refresh = false } = {}) {
  let settings = await getSettings();
  let { dataset, provenance, syncedAt } = await loadDataset(settings);

  // Graph reads need a user, so the page refreshes stale caches when someone opens it.
  let sync = null;
  const stale = !syncedAt || Date.now() - Date.parse(syncedAt) > STALE_MS;
  if (refresh || stale) {
    sync = await syncAsUser(settings).catch((err) => ({ synced: false, reason: 'error', error: String(err.message ?? err) }));
    if (sync.synced) ({ dataset, provenance, syncedAt } = await loadDataset(settings));
  }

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
    })),
    projectKey: settings.projectKey,
    mine,
  };
}

export async function getEvidence({ serviceId, lane }) {
  if (!LANES.includes(lane)) throw new Error('Unknown lane');
  const settings = await getSettings();
  const { dataset } = await loadDataset(settings);
  const items = evidenceFor(dataset, serviceId, lane, { limit: 40 }).map((item) => ({
    ...item,
    people: item.people.map((p) => ({ name: personName(dataset, p.personId), roles: p.roles, at: p.at })),
  }));
  return { serviceId, lane, laneLabel: LANE_LABELS[lane], items };
}

async function requireWhatIf(settings) {
  if (!settings.whatIfEnabled) throw new Error('An admin has turned off what-if for this site.');
}

export async function whatIf({ personId }) {
  const settings = await getSettings();
  await requireWhatIf(settings);
  const { dataset } = await loadDataset(settings);
  if (!dataset.people.some((p) => p.id === personId)) throw new Error('That person is not in this data.');
  const sim = simulateAbsence(dataset, personId);
  const plan = planHandovers(dataset, { absentPersonId: personId });
  return {
    personId,
    personName: personName(dataset, personId),
    services: publicCoverage(sim.after),
    before: publicCoverage(sim.before),
    gaps: sim.gaps,
    holds: sim.holds,
    soleEditorPages: sim.soleEditorPages,
    plan,
  };
}

export async function getPlan({ personId } = {}) {
  const settings = await getSettings();
  if (personId) await requireWhatIf(settings);
  const { dataset } = await loadDataset(settings);
  return { personId: personId ?? null, plan: planHandovers(dataset, { absentPersonId: personId ?? null }) };
}

/**
 * FR-4: creates one Jira work item per selected proposal, as the current user.
 * The plan is recomputed here, so the client only says which proposals to create.
 */
export async function createHandovers({ proposalIds, personId, projectKey }) {
  const settings = await getSettings();
  if (personId) await requireWhatIf(settings);
  const key = projectKey ?? settings.projectKey;
  if (!key) throw new Error('Choose a Jira space for handover work items first.');
  const { dataset } = await loadDataset(settings);
  const plan = planHandovers(dataset, { absentPersonId: personId ?? null });
  const wanted = plan.filter((p) => proposalIds.includes(p.id) && !p.pendingIssueKey && p.candidate);

  const created = [];
  const failed = [];
  for (const p of wanted) {
    const candidate = dataset.people.find((x) => x.id === p.candidate.personId);
    const summary = `${p.task.title} (${p.candidate.name})`;
    const lines = [
      p.task.detail,
      `Understudy: ${p.candidate.name}. ${p.mentor ? `Mentor: ${p.mentor.name}.` : ''}`.trim(),
      `Why: ${p.serviceName} ${LANE_LABELS[p.lane].toLowerCase()} ${p.after === 0 ? 'would have nobody who could step in' : 'would rest on one person'}.`,
      'Closing this work item counts as one contribution in that lane, and Understudy updates coverage.',
    ];
    if (settings.mode === 'sample') lines.push('Sample data: the people named here are fictional members of Fernhill Payments.');
    try {
      const issue = await createHandoverIssue({
        projectKey: key,
        summary,
        lines,
        labels: ['understudy', `understudy-${p.lane}`, `understudy-${p.serviceId}`.slice(0, 255)],
        assigneeAccountId: candidate?.accountId ?? null,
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
      created.push({ proposalId: p.id, issueKey: issue.key });
    } catch (err) {
      failed.push({ proposalId: p.id, error: String(err.message ?? err) });
    }
  }
  if (!settings.projectKey && created.length) await saveSettings({ projectKey: key });
  return { created, failed };
}

// ---------------------------------------------------------------- events (FR-5)

/** Jira issue updated or deleted: if it is a handover item, record the close and recompute. */
export async function handleIssueEvent(event) {
  const issueId = event?.issue?.id;
  if (!issueId) return { handled: false };
  const handover = await findHandoverByIssue(issueId);
  if (!handover) return { handled: false };

  const res = await getIssueResolution(issueId);
  const closedAt = res.exists && res.done ? res.resolvedAt : null;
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
  return {
    settings,
    isAdmin: admin,
    projects,
    queries: configuredQueries().map((q) => q.name),
    ingest: await getIngestStatus(),
  };
}

export async function updateSettings(patch) {
  const allowed = {};
  if ('projectKey' in patch) allowed.projectKey = patch.projectKey || null;
  const adminKeys = ['mode', 'whatIfEnabled', 'serviceMap'];
  if (adminKeys.some((k) => k in patch)) {
    if (!(await isJiraAdmin())) throw new Error('Only a Jira admin can change this setting.');
    if ('mode' in patch) allowed.mode = patch.mode === 'live' ? 'live' : 'sample';
    if ('whatIfEnabled' in patch) allowed.whatIfEnabled = Boolean(patch.whatIfEnabled);
    if ('serviceMap' in patch) allowed.serviceMap = validateServiceMap(patch.serviceMap);
  }
  const settings = await saveSettings(allowed);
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
