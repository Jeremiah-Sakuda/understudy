import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readGraph } from '../src/backend/graph.js';
import { graphPartialLanes, windowedJql } from '../src/backend/data.js';
import { trustedDiff, dataAgeDays, staleParts } from '../src/engine/index.js';

// A fake gateway: each saved query key serves fixed pages of 25-row-style edges.
const tp = (id) => ({ __typename: 'ThirdPartyUser', id: `ari:tp/${id}`, name: id, email: `${id}@x.example.com`, externalId: id });
const workItem = (n) => ({
  node: {
    columns: [
      {
        key: 'x',
        value: {
          __typename: 'CypherQueryResultNode',
          id: `ari:wi/${n}`,
          data: { __typename: 'ExternalWorkItem', externalId: `inc-${n}`, displayName: `inc ${n}`, url: `https://x/ledger/${n}`, subtype: 'INCIDENT', status: 'done', assignee: tp(`p${n}`) },
        },
      },
    ],
  },
});
function gateway(pages) {
  const calls = [];
  const request = async (query, vars) => {
    calls.push(vars.after ?? null);
    const i = vars.after ? Number(vars.after) : 0;
    const page = pages[i];
    return {
      json: async () => ({
        data: { customQuery: { edges: page, pageInfo: { hasNextPage: i + 1 < pages.length, endCursor: String(i + 1) } } },
      }),
    };
  };
  return { request, calls };
}
const env = { TWG_Q_WORK_ITEMS: 'key-work-items' };

test('a read cut short saves its cursor and rows, and the next read resumes there', async () => {
  const pages = [[workItem(1)], [workItem(2)], [workItem(3)]];
  // First read: stops after one page, as a read that ran out of time would.
  const first = await readGraph({ env, request: gateway(pages).request, maxPages: 1, only: ['WORK_ITEM_ASSIGNEES'] });
  assert.equal(first.reports[0].complete, false);
  assert.ok(first.progress.WORK_ITEMS, 'progress is saved for the unfinished query');
  const readSoFar = first.results.WORK_ITEM_ASSIGNEES.length;
  assert.equal(readSoFar, 1);

  // Second read: resumes from the saved cursor, not page 1, and keeps the rows already read.
  const fast = gateway(pages);
  const second = await readGraph({ env, request: fast.request, progress: first.progress, only: ['WORK_ITEM_ASSIGNEES'] });
  assert.notEqual(fast.calls[0], null, 'starts from the saved cursor');
  assert.equal(second.reports[0].complete, true);
  assert.deepEqual(second.results.WORK_ITEM_ASSIGNEES.map((r) => r.artifact.id).sort(), ['inc-1', 'inc-2', 'inc-3']);
  assert.deepEqual(second.progress, {}, 'a finished query leaves no progress behind');
});

test('graph query names map to lanes; Jira reports are tracked per service instead', () => {
  assert.deepEqual(graphPartialLanes(['PULL_REQUESTS']), ['code']);
  assert.deepEqual(graphPartialLanes(['DOCUMENTS', 'CONFLUENCE_CONTRIBUTORS']), ['docs']);
  assert.deepEqual(graphPartialLanes(['WORK_ITEMS']), ['incidents']);
  assert.deepEqual(graphPartialLanes(['Jira incidents: ledger']), []);
});

const snap = (ledgerIncidents, ledgerCode = 2) => ({ cells: { ledger: { coverage: 1, code: ledgerCode, incidents: ledgerIncidents, docs: 2 } } });

test('a drop in a partial lane is not alerted tonight, and is still alerted once the lane reads in full', () => {
  const baseline = snap(2);
  // Night 1: incidents read partially and show 1. Not alerted, and the baseline keeps 2.
  const night1 = trustedDiff(baseline, snap(1), new Set(['incidents']));
  assert.deepEqual(night1.changes, []);
  assert.equal(night1.nextBaseline.cells.ledger.incidents, 2);
  // Night 2: incidents read in full, still 1. Now it is alerted.
  const night2 = trustedDiff(night1.nextBaseline, snap(1), new Set());
  assert.deepEqual(night2.changes, [{ serviceId: 'ledger', lane: 'incidents', from: 2, to: 1 }]);
});

test('a single untrusted cell is skipped without hiding the rest of the lane', () => {
  const out = trustedDiff(snap(2, 2), snap(1, 1), new Set(['ledger:incidents']));
  assert.deepEqual(out.changes, [{ serviceId: 'ledger', lane: 'code', from: 2, to: 1 }]);
  assert.equal(out.nextBaseline.cells.ledger.incidents, 2);
  assert.equal(out.nextBaseline.cells.ledger.code, 1);
});

test('data age is the oldest lane read in full, so a read where everything failed is not fresh', () => {
  const now = Date.parse('2026-12-20T00:00:00Z');
  const fresh = '2026-12-19T23:00:00Z';
  const old = '2026-12-15T00:00:00Z';
  const provenance = { code: 'graph', docs: 'graph', incidents: 'jira', laneReadAt: { code: fresh, docs: old, incidents: fresh } };
  assert.equal(Math.round(dataAgeDays(provenance, fresh, now)), 5);
  // A lane with no source doesn't hold the age back.
  assert.ok(dataAgeDays({ ...provenance, docs: 'none' }, fresh, now) < 0.1);
  // Older caches without per-lane times fall back to the read time.
  assert.ok(dataAgeDays({ code: 'graph' }, fresh, now) < 0.1);
});

function failingGateway(pages, failAt, code) {
  return async (query, vars) => {
    const i = vars.after ? Number(vars.after) : 0;
    if (i === failAt) return { json: async () => ({ errors: [{ message: 'nope', extensions: { code } }] }) };
    return { json: async () => ({ data: { customQuery: { edges: pages[i], pageInfo: { hasNextPage: i + 1 < pages.length, endCursor: String(i + 1) } } } }) };
  };
}

test('a cursor the gateway rejects is dropped, so a query cannot stay partial for good', async () => {
  const pages = [[workItem(1)], [workItem(2)]];
  const opts = { env, only: ['WORK_ITEM_ASSIGNEES'] };
  // Any error other than a throttle drops the progress at once: the next read starts at page 1.
  const bad = await readGraph({ ...opts, request: failingGateway(pages, 1, 'BAD_CURSOR') });
  assert.deepEqual(bad.progress, {});
  // A throttle keeps the cursor and the rows already read, however many reads it lasts.
  const t1 = await readGraph({ ...opts, request: failingGateway(pages, 1, 'PERMISSION_RATE_LIMITED') });
  assert.equal(t1.progress.WORK_ITEMS.after, '1');
  const t2 = await readGraph({ ...opts, progress: t1.progress, request: failingGateway(pages, 1, 'PERMISSION_RATE_LIMITED') });
  assert.equal(t2.progress.WORK_ITEMS.after, '1');
  assert.equal(t2.progress.WORK_ITEMS.byKey.WORK_ITEM_ASSIGNEES.length, 1, 'rows read before the throttle are kept');
  // Once the throttle lifts, the read finishes from where it stopped.
  const done = await readGraph({ ...opts, progress: t2.progress, request: gateway(pages).request });
  assert.equal(done.reports[0].complete, true);
  assert.equal(done.results.WORK_ITEM_ASSIGNEES.length, 2);
});

test('stale parts are named one by one: a stuck service does not silence fresh lanes', () => {
  const now = Date.parse('2026-12-20T00:00:00Z');
  const fresh = '2026-12-19T23:00:00Z';
  const provenance = {
    code: 'graph',
    docs: 'graph',
    incidents: 'jira',
    laneReadAt: { code: fresh, docs: fresh, incidents: fresh },
    cellReadAt: { 'ledger:incidents': '2026-12-15T00:00:00Z', 'payments-api:incidents': fresh, 'fraud-rules:incidents': null },
  };
  const stale = staleParts(provenance, fresh, now);
  assert.deepEqual(stale.map((p) => p.key).sort(), ['fraud-rules:incidents', 'ledger:incidents']);
  assert.equal(stale.find((p) => p.key === 'fraud-rules:incidents').days, Infinity, 'never read in full counts as stale');
  // A first read that was already partial for a lane is stale, not fresh.
  assert.deepEqual(staleParts({ code: 'graph', laneReadAt: { code: null } }, fresh, now).map((p) => p.key), ['code']);
});

test('incident searches are limited to the scoring window, newest first', () => {
  assert.equal(windowedJql('project = OPS AND text ~ "ledger"'), '(project = OPS AND text ~ "ledger") AND created >= -270d ORDER BY created DESC');
  assert.equal(windowedJql('project = OPS order by priority'), '(project = OPS) AND created >= -270d ORDER BY created DESC');
  assert.equal(windowedJql('ORDER BY created'), 'created >= -270d ORDER BY created DESC', 'no filter left: no empty brackets');
});
