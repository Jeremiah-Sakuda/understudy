import fernhill from '../sample/fernhill.data.js';
import { rebaseDataset } from '../engine/index.js';
import { datasetFromGraph, incidentsFromJira, mergeSampleWithGraph } from './assemble.js';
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
        dataset: { asOf: new Date(now).toISOString(), people: [], services, pullRequests: [], incidents: [], pages: [], handovers },
        provenance: { code: 'none', incidents: 'none', docs: 'none' },
        syncedAt: null,
      };
    }
    return {
      dataset: { ...cached.dataset, services, handovers },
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
  const fromGraph = datasetFromGraph(results, fernhill.services);
  const syncedAt = await saveCachedDataset(SAMPLE_GRAPH, { anchor: ingest.anchor, dataset: fromGraph, reports });
  return {
    synced: true,
    syncedAt,
    reports,
    counts: { pullRequests: fromGraph.pullRequests.length, incidents: fromGraph.incidents.length, pages: fromGraph.pages.length },
  };
}

async function syncLive(settings) {
  const services = settings.serviceMap ?? [];
  if (!services.length) return { synced: false, reason: 'no-service-map', reports: [] };

  const { results, reports } = await readGraph({
    only: ['PR_AUTHORS_ATLASSIAN', 'PR_AUTHORS', 'PR_REVIEWERS', 'CONFLUENCE_CONTRIBUTORS', 'DOC_CREATORS', 'DOC_EDITORS'],
    totalBudgetMs: 14000,
  });
  const fromGraph = datasetFromGraph(results, services);

  const issuesByService = {};
  for (const s of services) {
    if (!s.incidentJql) continue;
    try {
      issuesByService[s.id] = await searchIncidents(s.incidentJql);
      reports.push({ name: `Jira incidents: ${s.id}`, rows: issuesByService[s.id].length, complete: true });
    } catch (err) {
      reports.push({ name: `Jira incidents: ${s.id}`, rows: 0, error: String(err.message ?? err) });
    }
  }
  const fromJira = incidentsFromJira(issuesByService);

  const people = new Map();
  for (const p of [...fromGraph.people, ...fromJira.people]) people.set(p.id, { ...people.get(p.id), ...p });
  const unnamed = [...people.values()].filter((p) => !p.name && p.kind === 'atlassian').map((p) => p.id);
  if (unnamed.length) {
    const names = await lookupUsers(unnamed).catch(() => new Map());
    for (const id of unnamed) people.get(id).name = names.get(id) ?? 'Unknown person';
  }

  const dataset = {
    asOf: new Date().toISOString(),
    people: [...people.values()].map((p) => ({ id: p.id, name: p.name ?? p.id, accountId: p.kind === 'atlassian' ? p.id : null })),
    pullRequests: fromGraph.pullRequests,
    pages: fromGraph.pages,
    incidents: fromJira.incidents.length ? fromJira.incidents : fromGraph.incidents,
  };
  // A graph query that ran out of time or pages leaves the data partial: say so on the page
  // rather than quietly showing lower coverage.
  const incomplete = reports.filter((r) => !r.complete).map((r) => r.name);
  const provenance = {
    code: dataset.pullRequests.length ? 'graph' : 'none',
    docs: dataset.pages.length ? 'graph' : 'none',
    incidents: fromJira.incidents.length ? 'jira' : dataset.incidents.length ? 'graph' : 'none',
    incomplete,
  };
  const syncedAt = await saveCachedDataset(LIVE, { dataset, provenance, reports });
  return { synced: true, syncedAt, reports, provenance };
}
