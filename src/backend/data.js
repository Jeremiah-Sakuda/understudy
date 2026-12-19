import fernhill from '../sample/fernhill.data.js';
import { rebaseDataset } from '../engine/index.js';
import { datasetFromGraph, incidentsFromJira, keepLanes, mergePeopleByEmail, mergeSampleWithGraph } from './assemble.js';
import { getCachedDataset, listHandovers, saveCachedDataset } from './db.js';
import { readGraph, probeGraph } from './graph.js';
import { lookupUsers, searchIncidents } from './jira.js';
import { getIngestStatus } from './connector.js';

const SAMPLE_GRAPH = 'sample-graph';
const LIVE = 'live';

/**
 * The dataset the engine scores, for either mode, plus where each lane's data came from.
 * Works without a user (triggers) because it reads only bundled data and SQL caches.
 */
export async function loadDataset(settings, now = Date.now()) {
  const mode = settings.mode;
  const handovers = (await listHandovers(mode)).map((h) => ({ ...h, url: null }));

  if (mode === 'live') {
    const cached = await getCachedDataset(LIVE);
    const services = (settings.serviceMap ?? []).map((s) => ({ ...s, name: s.name ?? s.id }));
    if (!cached) {
      return {
        dataset: { asOf: new Date(now).toISOString(), people: [], services, pullRequests: [], incidents: [], pages: [], handovers, noDataLanes: ['code', 'incidents', 'docs'] },
        provenance: { code: 'none', incidents: 'none', docs: 'none' },
        syncedAt: null,
      };
    }
    return {
      // Lanes the read found nothing for on the whole site: shown as "No data", never as a gap.
      dataset: { ...cached.dataset, services, handovers, noDataLanes: ['code', 'incidents', 'docs'].filter((l) => (cached.provenance?.[l] ?? 'none') === 'none') },
      provenance: cached.provenance,
      syncedAt: cached.syncedAt,
    };
  }

  const bundled = rebaseDataset(fernhill, now);
  const cached = await getCachedDataset(SAMPLE_GRAPH);
  let dataset = bundled;
  let provenance = { code: 'bundled', incidents: 'bundled', docs: 'bundled' };
  if (cached?.dataset) {
    const fromGraph = rebaseDataset({ ...cached.dataset, asOf: cached.anchor }, now);
    ({ dataset, provenance } = mergeSampleWithGraph(bundled, fromGraph));
    // A throttled read keeps the last good lanes; the page says which lanes are partial.
    // Only lanes actually shown from the graph: a lane on the bundled copy isn't partial.
    const partialLanes = (cached.partialLanes ?? []).filter((l) => provenance[l] === 'graph');
    provenance = { ...provenance, partialLanes, incomplete: partialLanes.length ? cached.incomplete ?? [] : [] };
  }
  // synthetic: the sample's history is re-dated to now on every read, so none of it can count
  // as work done after a handover item was created (see practice credit).
  return { dataset: { ...dataset, handovers, synthetic: true }, provenance, syncedAt: cached?.syncedAt ?? null };
}

/**
 * Reads Teamwork Graph (and, in live mode, Jira) as the current user and caches the result.
 * Called from the page when its data is stale, and from the "Refresh data" button.
 */
export async function syncAsUser(settings) {
  if (settings.mode === 'live') return syncLive(settings);
  return syncSample();
}

async function syncSample() {
  const ingest = await getIngestStatus();
  if (!ingest || ingest.state !== 'done') {
    return { synced: false, reason: 'not-connected', reports: [] };
  }
  const { results, reports, configured } = await readGraph({
    only: ['PR_AUTHORS', 'PR_REVIEWERS', 'DOC_CREATORS', 'DOC_EDITORS', 'WORK_ITEM_ASSIGNEES'],
  });
  if (!configured.length) return { synced: false, reason: 'no-queries', reports };
  if (reports.length && reports.every((r) => r.error)) reports.push(...(await probeGraph()));
  let fromGraph = datasetFromGraph(results, fernhill.services);
  // A lane whose query failed or was cut short (the gateway throttles after bursts) keeps the
  // last good read, so one bad read doesn't flip the page back to the bundled copy.
  const partial = graphPartialLanes(reports.filter((r) => !r.complete).map((r) => r.name));
  const previous = partial.length ? await getCachedDataset(SAMPLE_GRAPH) : null;
  if (previous?.dataset && previous.anchor === ingest.anchor) {
    const kept = keepLanes(fromGraph, previous.dataset, partial);
    if (kept !== fromGraph) {
      const ids = new Set(fromGraph.people.map((p) => p.id));
      fromGraph = { ...kept, people: [...fromGraph.people, ...(previous.dataset.people ?? []).filter((p) => !ids.has(p.id))] };
    }
  }
  const syncedAt = await saveCachedDataset(SAMPLE_GRAPH, {
    anchor: ingest.anchor,
    dataset: fromGraph,
    reports,
    partialLanes: partial,
    incomplete: reports.filter((r) => !r.complete).map((r) => r.name),
  });
  return {
    synced: true,
    syncedAt,
    reports,
    counts: { pullRequests: fromGraph.pullRequests.length, incidents: fromGraph.incidents.length, pages: fromGraph.pages.length },
  };
}

/**
 * A service's incident JQL, limited to the scoring window (270 days: older work weighs under 5%)
 * and newest first, so the 300-issue cap drops only the oldest incidents.
 */
export function windowedJql(jql) {
  const where = String(jql).replace(/\border\s+by\b[\s\S]*$/i, '').trim();
  const window = 'created >= -270d ORDER BY created DESC';
  return where ? `(${where}) AND ${window}` : window;
}

/** Lanes whose graph query (by report name) didn't finish. Jira reports are per service, not here. */
export function graphPartialLanes(incompleteNames) {
  const LANE_OF = { code: ['PR_', 'PULL_'], docs: ['DOC', 'CONFLUENCE'], incidents: ['WORK_ITEM'] };
  return Object.keys(LANE_OF).filter((lane) => incompleteNames.some((n) => LANE_OF[lane].some((pre) => n.startsWith(pre))));
}

async function syncLive(settings) {
  const services = settings.serviceMap ?? [];
  if (!services.length) return { synced: false, reason: 'no-service-map', reports: [] };

  const PROGRESS = 'live-progress';
  const progress = (await getCachedDataset(PROGRESS))?.progress ?? {};
  const { results, reports, progress: nextProgress } = await readGraph({
    progress,
    only: ['PR_AUTHORS_ATLASSIAN', 'PR_AUTHORS', 'PR_REVIEWERS', 'CONFLUENCE_CONTRIBUTORS', 'DOC_CREATORS', 'DOC_EDITORS', 'WORK_ITEM_ASSIGNEES'],
    totalBudgetMs: 12000,
  });
  await saveCachedDataset(PROGRESS, { progress: nextProgress });
  const fromGraph = datasetFromGraph(results, services);

  // Services with an incident JQL read Jira; the rest fall back to incidents in the graph
  // (an outside incident tool feeding Teamwork Graph, as the sample connector does).
  // They run in parallel under one deadline, so the whole read stays inside Forge's time limit;
  // a service whose search failed, timed out or hit the cap keeps its previous incidents.
  const issuesByService = {};
  const partialCells = [];
  const JIRA_BUDGET_MS = 7000;
  const timeout = new Promise((resolve) => setTimeout(() => resolve('timeout'), JIRA_BUDGET_MS));
  await Promise.all(
    services
      .filter((s) => s.incidentJql)
      .map(async (s) => {
        const name = `Jira incidents: ${s.id}`;
        try {
          const res = await Promise.race([searchIncidents(windowedJql(s.incidentJql)), timeout]);
          if (res === 'timeout') {
            reports.push({ name, rows: 0, skipped: true, error: 'Out of time; read again next time' });
            partialCells.push(`${s.id}:incidents`);
            return;
          }
          // The search is the newest incidents in the scoring window, so hitting the cap only
          // drops the oldest, lowest-weight ones: that is a complete read, not a partial one.
          issuesByService[s.id] = res.issues;
          reports.push({ name, rows: res.issues.length, complete: true, note: res.capped ? 'newest 300' : null });
        } catch (err) {
          reports.push({ name, rows: 0, error: String(err.message ?? err) });
          partialCells.push(`${s.id}:incidents`);
        }
      }),
  );
  const fromJira = incidentsFromJira(issuesByService);
  const jiraServices = new Set(services.filter((s) => s.incidentJql).map((s) => s.id));
  const graphIncidents = fromGraph.incidents.filter((i) => !jiraServices.has(i.serviceId));

  const people = new Map();
  for (const p of [...fromGraph.people, ...fromJira.people]) people.set(p.id, { ...people.get(p.id), ...p });
  const unnamed = [...people.values()].filter((p) => !p.name && p.kind === 'atlassian').map((p) => p.id);
  if (unnamed.length) {
    const names = await lookupUsers(unnamed).catch(() => new Map());
    for (const id of unnamed) people.get(id).name = names.get(id) ?? 'Unknown person';
  }

  let dataset = mergePeopleByEmail({
    asOf: new Date().toISOString(),
    people: [...people.values()].map((p) => ({ id: p.id, name: p.name ?? p.id, email: p.email ?? null, kind: p.kind })),
    pullRequests: fromGraph.pullRequests,
    pages: fromGraph.pages,
    incidents: [...fromJira.incidents, ...graphIncidents],
  });
  dataset = { ...dataset, people: dataset.people.map(({ email, kind, ...p }) => ({ ...p, accountId: kind === 'atlassian' ? p.id : null })) };

  // A query that ran out of time, failed, or was skipped leaves its lane partial. That lane
  // keeps the previous read rather than shrinking, and the page says it is partial.
  // Jira reads are partial per service (partialCells); graph queries per lane.
  const incomplete = reports.filter((r) => !r.complete).map((r) => r.name);
  const partialLanes = graphPartialLanes(incomplete);
  const before = partialLanes.length || partialCells.length ? await getCachedDataset(LIVE) : null;
  const previous = before?.dataset;
  if (previous) {
    // Code and docs: a partial lane keeps the previous read whole.
    let kept = keepLanes(dataset, previous, partialLanes.filter((l) => l !== 'incidents'));
    // Incidents come from two sources, so each keeps its own: services read from Jira keep their
    // fresh incidents unless their own search failed, and only graph-fed services fall back to
    // the previous graph read when the graph query was partial.
    const cellServices = new Set(partialCells.map((c) => c.split(':')[0]));
    const graphFed = (i) => !jiraServices.has(i.serviceId);
    const prevGraph = (previous.incidents ?? []).filter(graphFed);
    const newGraph = dataset.incidents.filter(graphFed);
    const useGraph = partialLanes.includes('incidents') && prevGraph.length > newGraph.length ? prevGraph : newGraph;
    const jira = [
      ...dataset.incidents.filter((i) => !graphFed(i) && !cellServices.has(i.serviceId)),
      ...(previous.incidents ?? []).filter((i) => !graphFed(i) && cellServices.has(i.serviceId)),
    ];
    if (useGraph !== newGraph || cellServices.size) kept = { ...kept, incidents: [...jira, ...useGraph] };
    if (kept !== dataset) {
      const ids = new Set(dataset.people.map((p) => p.id));
      dataset = { ...kept, people: [...dataset.people, ...(previous.people ?? []).filter((p) => !ids.has(p.id))] };
    }
  }
  // When each lane was last read in full: alerts judge staleness by the oldest, so a read in
  // which every query failed doesn't look fresh.
  const nowIso = new Date().toISOString();
  const prevReadAt = before?.provenance?.laneReadAt ?? {};
  const laneReadAt = Object.fromEntries(
    ['code', 'docs', 'incidents'].map((l) => [l, partialLanes.includes(l) ? prevReadAt[l] ?? null : nowIso]),
  );
  // Each service with its own incident JQL has its own read time, so one that fails every night
  // ages and is named, rather than being skipped quietly forever.
  const prevCellReadAt = before?.provenance?.cellReadAt ?? {};
  const cellReadAt = Object.fromEntries(
    services
      .filter((s) => s.incidentJql)
      .map((s) => {
        const cell = `${s.id}:incidents`;
        return [cell, partialCells.includes(cell) ? prevCellReadAt[cell] ?? null : nowIso];
      }),
  );
  const provenance = {
    code: dataset.pullRequests.length ? 'graph' : 'none',
    docs: dataset.pages.length ? 'graph' : 'none',
    incidents: fromJira.incidents.length ? (graphIncidents.length ? 'jira+graph' : 'jira') : dataset.incidents.length ? 'graph' : 'none',
    incomplete,
    partialLanes,
    partialCells,
    laneReadAt,
    cellReadAt,
  };
  const syncedAt = await saveCachedDataset(LIVE, { dataset, provenance, reports });
  return { synced: true, syncedAt, reports, provenance };
}
