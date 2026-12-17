import { graph } from '@forge/teamwork-graph';
import { kvs } from '@forge/kvs';
import fernhill from '../sample/fernhill.data.js';
import { rebaseDataset } from '../engine/index.js';

/**
 * graph:connector for the Fernhill sample company.
 *
 * Nothing here calls an outside host: the sample ships inside the app and is pushed into
 * Teamwork Graph when an admin connects it (Atlassian Administration > Apps > Connected apps >
 * Understudy > Connections > Teamwork Graph connectors > Connect). Timestamps are rebased to
 * the moment of connection; the anchor is kept so reads can rebase again to "now".
 */
export const INGEST_KEY = 'sample-ingest';
const BATCH = 100;
const EVERYONE = { accessControls: [{ principals: [{ type: 'EVERYONE' }] }] };
const SCHEMA = '2.0';

const user = (personId) => ({ externalId: personId });

export function buildUsers(ds) {
  return ds.people.map((p) => ({
    externalId: p.id,
    displayName: p.name,
    nickname: p.name.split(' ')[0],
    emails: [{ value: p.email, primary: true }],
    extendedProfile: { jobTitle: p.role, organization: 'Fernhill Payments (fictional)' },
  }));
}

function base(id, displayName, url, createdAt, seq, extra = {}) {
  return {
    schemaVersion: SCHEMA,
    id,
    updateSequenceNumber: seq,
    displayName,
    url,
    createdAt,
    lastUpdatedAt: extra.lastUpdatedAt ?? createdAt,
    permissions: EVERYONE,
    ...extra,
  };
}

/** Graph objects grouped so each pull request batch carries its repository objects. */
export function buildObjectBatches(ds, seq = Date.now()) {
  const repoObject = (s) =>
    base(`repo-${s.id}`, s.repos[0], `https://code.fernhill.example/${s.repos[0]}`, ds.asOf, seq, {
      description: s.description,
      'atlassian:repository': { name: s.repos[0] },
    });
  const repos = Object.fromEntries(ds.services.map((s) => [s.id, repoObject(s)]));

  const services = ds.services.map((s) =>
    base(`svc-${s.id}`, s.name, `https://ops.fernhill.example/services/${s.id}`, ds.asOf, seq, {
      description: s.description,
      'atlassian:software-service': { tier: s.tier, serviceType: 'web-service', tags: ['fernhill', s.id], environment: 'production' },
    }),
  );

  const prs = ds.pullRequests.map((pr) => ({
    serviceId: pr.serviceId,
    object: base(pr.id, pr.title, pr.url, pr.createdAt, seq, {
      lastUpdatedAt: pr.reviewers.reduce((m, r) => (r.at > m ? r.at : m), pr.createdAt),
      createdBy: user(pr.author),
      containerKey: { type: 'atlassian:repository', value: { entityId: `repo-${pr.serviceId}` } },
      'atlassian:pull-request': {
        title: pr.title,
        displayId: `#${pr.number}`,
        status: pr.status ?? 'merged',
        author: user(pr.author),
        sourceBranch: `change/${pr.number}`,
        destinationBranch: 'main',
        reviewers: pr.reviewers.map((r) => ({ externalId: r.personId, approvalStatus: 'approved' })),
      },
    }),
  }));

  const incidents = ds.incidents.map((i) =>
    base(i.id, `${i.key} ${i.title}`, i.url, i.openedAt, seq, {
      lastUpdatedAt: i.pirAt ?? i.resolvedAt ?? i.openedAt,
      createdBy: user(i.assignee),
      description: `Severity ${i.severity} incident on ${i.serviceId}.`,
      'atlassian:work-item': {
        status: 'done',
        subtype: 'incident',
        assignee: user(i.assignee),
        collaborators: [i.resolver, i.pirAuthor].filter((p) => p && p !== i.assignee).map(user),
        workItemProject: { id: i.serviceId, name: `${i.serviceId} incidents` },
      },
    }),
  );

  const pages = ds.pages.map((p) => {
    const latest = p.editors.reduce((m, e) => (e.at > m.at ? e : m), p.editors[0]);
    return base(p.id, p.title, p.url, p.createdAt, seq, {
      lastUpdatedAt: latest.at,
      createdBy: user(p.createdBy),
      lastUpdatedBy: user(latest.personId),
      owners: [user(p.createdBy)],
      'atlassian:document': {
        type: { category: 'PAGE', mimeType: 'text/html' },
        content: { mimeType: 'text/plain', text: `${p.title} for ${p.serviceId} (${p.kind}).` },
        collaborators: [...new Set(p.editors.map((e) => e.personId))].map(user),
        labels: [`service:${p.serviceId}`, p.kind],
      },
    });
  });

  const batches = [];
  const chunk = (objects) => {
    for (let i = 0; i < objects.length; i += BATCH) batches.push(objects.slice(i, i + BATCH));
  };
  chunk([...services, ...Object.values(repos)]);
  // Pull requests travel with their repository, so leave room for it in each batch.
  for (const s of ds.services) {
    const own = prs.filter((p) => p.serviceId === s.id).map((p) => p.object);
    for (let i = 0; i < own.length; i += BATCH - 1) batches.push([repos[s.id], ...own.slice(i, i + BATCH - 1)]);
  }
  chunk(incidents);
  chunk(pages);
  return batches;
}

export async function ingestSample(connectionId, now = Date.now()) {
  const ds = rebaseDataset(fernhill, now);
  const status = {
    connectionId,
    anchor: ds.asOf,
    startedAt: new Date().toISOString(),
    finishedAt: null,
    users: { accepted: 0, failed: 0 },
    objects: { accepted: 0, rejected: 0 },
    errors: [],
  };
  await kvs.set(INGEST_KEY, { ...status, state: 'running' });

  const users = await graph.setUsers({ connectionId, users: buildUsers(ds) });
  status.users.accepted = users.results?.success?.length ?? (users.success ? ds.people.length : 0);
  status.users.failed = users.results?.failures?.length ?? (users.success ? 0 : ds.people.length);
  if (!users.success && users.error) status.errors.push(`users: ${users.error}`);

  for (const objects of buildObjectBatches(ds)) {
    const res = await graph.setObjects({ connectionId, objects });
    status.objects.accepted += res.results?.accepted?.length ?? 0;
    const rejected = res.results?.rejected ?? [];
    status.objects.rejected += rejected.length;
    for (const r of rejected.slice(0, 3)) {
      status.errors.push(`${r.key?.entityType} ${JSON.stringify(r.key?.entityId)}: ${r.errors?.map((e) => e.message).join('; ')}`);
    }
    if (!res.success && res.error) status.errors.push(res.error);
  }

  status.finishedAt = new Date().toISOString();
  status.errors = status.errors.slice(0, 20);
  await kvs.set(INGEST_KEY, { ...status, state: status.objects.accepted > 0 ? 'done' : 'failed' });
  return status;
}

export async function getIngestStatus() {
  return (await kvs.get(INGEST_KEY)) ?? null;
}

// ---------------------------------------------------------------- module handlers

/** No form, so Atlassian only calls this for health checks. It never calls out. */
export async function validateConnection() {
  return { success: true, message: 'The Fernhill sample ships inside Understudy; nothing to check.' };
}

export async function onConnectionChange(request) {
  const event = request?.body ?? request ?? {};
  const { action, connectionId } = event;
  if (action === 'DELETED') {
    await kvs.delete(INGEST_KEY);
    return { success: true };
  }
  if ((action === 'CREATED' || action === 'UPDATED') && connectionId) {
    const status = await ingestSample(connectionId);
    return { success: status.objects.accepted > 0 };
  }
  return { success: true };
}
