import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readGraph } from '../src/backend/graph.js';
import { graphPartialLanes } from '../src/backend/data.js';
import { trustedDiff, dataAgeDays } from '../src/engine/index.js';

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
