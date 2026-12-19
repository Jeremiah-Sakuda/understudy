import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCoverage,
  decayWeight,
  diffSnapshots,
  evidenceFor,
  planHandovers,
  rebaseDataset,
  simulateAbsence,
  toContributions,
  toSnapshot,
  trustedDiff,
} from '../src/engine/index.js';

const NOW = Date.parse('2026-12-17T12:00:00Z');
const ago = (d) => new Date(NOW - d * 86_400_000).toISOString();

function tiny(overrides = {}) {
  return {
    asOf: new Date(NOW).toISOString(),
    people: [
      { id: 'a', name: 'Ada' },
      { id: 'b', name: 'Bo' },
      { id: 'c', name: 'Cy' },
    ],
    services: [{ id: 'svc', name: 'svc', repos: ['org/svc'] }],
    pullRequests: [],
    incidents: [],
    pages: [],
    handovers: [],
    ...overrides,
  };
}

test('decay weight is 1 today and 1/e after tau days', () => {
  assert.equal(decayWeight(0), 1);
  assert.ok(Math.abs(decayWeight(90) - Math.exp(-1)) < 1e-12);
  assert.equal(decayWeight(-5), 1, 'future ages clamp to zero');
});

test('two fresh contributions clear the 1.5 floor, one does not', () => {
  const ds = tiny({
    pullRequests: [
      { id: 'p1', serviceId: 'svc', title: 't', author: 'a', createdAt: ago(1), reviewers: [{ personId: 'b', at: ago(1) }] },
      { id: 'p2', serviceId: 'svc', title: 't', author: 'a', createdAt: ago(2), reviewers: [] },
    ],
  });
  const code = computeCoverage(ds, { now: NOW }).services[0].lanes.code;
  assert.deepEqual(code.understudies.map((u) => u.personId), ['a']);
  assert.equal(code.count, 1);
});

test('the relative bar drops people far behind the leader', () => {
  const prs = [];
  for (let i = 0; i < 20; i++) prs.push({ id: `p${i}`, serviceId: 'svc', title: 't', author: 'a', createdAt: ago(i), reviewers: [] });
  prs.push({ id: 'q1', serviceId: 'svc', title: 't', author: 'b', createdAt: ago(1), reviewers: [] });
  prs.push({ id: 'q2', serviceId: 'svc', title: 't', author: 'b', createdAt: ago(1), reviewers: [] });
  const code = computeCoverage(tiny({ pullRequests: prs }), { now: NOW }).services[0].lanes.code;
  assert.ok(code.threshold > 1.5, 'leader pushes the bar above the floor');
  assert.equal(code.count, 1, 'b has ~2 but the leader has ~18, so b is under a quarter of it');
});

test('one contribution per person per artifact, dated at the latest touch', () => {
  const ds = tiny({
    pages: [
      {
        id: 'pg',
        serviceId: 'svc',
        title: 'Runbook',
        kind: 'runbook',
        createdBy: 'a',
        createdAt: ago(100),
        editors: [{ personId: 'a', at: ago(3) }],
      },
    ],
  });
  const rows = toContributions(ds);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].at, ago(3));
  assert.deepEqual(rows[0].kinds.sort(), ['page_created', 'page_edited']);
});

test('coverage is the weakest lane and future contributions are ignored', () => {
  const ds = tiny({
    pullRequests: [
      { id: 'p1', serviceId: 'svc', title: 't', author: 'a', createdAt: ago(1), reviewers: [{ personId: 'b', at: ago(1) }] },
      { id: 'p2', serviceId: 'svc', title: 't', author: 'b', createdAt: ago(1), reviewers: [{ personId: 'a', at: ago(1) }] },
      { id: 'p3', serviceId: 'svc', title: 't', author: 'c', createdAt: ago(-10), reviewers: [] },
    ],
  });
  const s = computeCoverage(ds, { now: NOW }).services[0];
  assert.equal(s.lanes.code.count, 2);
  assert.equal(s.coverage, 0, 'incidents and docs have nobody');
  assert.deepEqual(s.weakestLanes, ['incidents', 'docs']);
  assert.ok(!s.lanes.code.contributors.some((c) => c.personId === 'c'));
});

test('closed handovers count once in their lane, open ones do not', () => {
  const ds = tiny({
    handovers: [
      { id: 'h1', serviceId: 'svc', lane: 'incidents', personId: 'a', summary: 's', closedAt: ago(0) },
      { id: 'h2', serviceId: 'svc', lane: 'incidents', personId: 'b', summary: 's', closedAt: null },
    ],
  });
  const lane = computeCoverage(ds, { now: NOW }).services[0].lanes.incidents;
  assert.deepEqual(lane.contributors.map((c) => c.personId), ['a']);
  assert.ok(Math.abs(lane.contributors[0].weight - 1) < 1e-9);
});

test('what-if reports lanes that fall to zero or one', () => {
  const ds = tiny({
    incidents: [
      { id: 'i1', serviceId: 'svc', title: 'x', assignee: 'a', openedAt: ago(1) },
      { id: 'i2', serviceId: 'svc', title: 'y', assignee: 'a', openedAt: ago(2) },
      { id: 'i3', serviceId: 'svc', title: 'z', assignee: 'b', openedAt: ago(1) },
      { id: 'i4', serviceId: 'svc', title: 'w', assignee: 'b', openedAt: ago(2) },
    ],
  });
  const sim = simulateAbsence(ds, 'a', { now: NOW });
  assert.deepEqual(sim.gaps, [{ serviceId: 'svc', serviceName: 'svc', lane: 'incidents', before: 2, after: 1 }]);
  assert.deepEqual(sim.holds, [{ serviceId: 'svc', lane: 'incidents', count: 2 }]);
});

test('evidence lists artifacts and roles, never weights', () => {
  const ds = tiny({
    incidents: [{ id: 'i1', key: 'INC-1', serviceId: 'svc', title: 'Down', assignee: 'a', openedAt: ago(2), resolver: 'b', resolvedAt: ago(1) }],
  });
  const [item] = evidenceFor(ds, 'svc', 'incidents', { now: NOW });
  assert.equal(item.title, 'INC-1 Down');
  assert.equal(item.people.length, 2);
  assert.ok(!JSON.stringify(item).includes('weight'));
});

test('snapshot diff lists only lanes that moved', () => {
  const prev = { cells: { svc: { code: 1, incidents: 1, docs: 0, coverage: 0 } } };
  const next = { cells: { svc: { code: 1, incidents: 2, docs: 0, coverage: 0 } } };
  assert.deepEqual(diffSnapshots(prev, next), [{ serviceId: 'svc', lane: 'incidents', from: 1, to: 2 }]);
  assert.deepEqual(diffSnapshots(null, next), []);
  const snap = toSnapshot(computeCoverage(tiny(), { now: NOW }));
  assert.deepEqual(snap.cells.svc, { coverage: 0, code: 0, incidents: 0, docs: 0 });
});

test('rebasing shifts every timestamp by the same amount', () => {
  const ds = tiny({
    pullRequests: [{ id: 'p1', serviceId: 'svc', title: 't', author: 'a', createdAt: ago(10), reviewers: [{ personId: 'b', at: ago(9) }] }],
  });
  const later = NOW + 30 * 86_400_000;
  const moved = rebaseDataset(ds, later);
  assert.equal(Date.parse(moved.pullRequests[0].createdAt), Date.parse(ago(10)) + 30 * 86_400_000);
  const a = computeCoverage(ds, { now: NOW });
  const b = computeCoverage(moved, { now: later });
  assert.deepEqual(a.services[0].lanes.code.contributors, b.services[0].lanes.code.contributors);
});

test("what-if keeps today's bar: removing the expert never makes others count", () => {
  // a is the expert (6 incidents); b and c have 1.3-ish weight each, below a's quarter but over a lowered floor.
  const inc = (id, who, days) => ({ id, serviceId: 'svc', title: id, assignee: who, openedAt: ago(days) });
  const ds = tiny({
    incidents: [
      ...[1, 2, 3, 4, 5, 6, 7, 8].map((d) => inc(`a${d}`, 'a', d)),
      inc('b1', 'b', 30), inc('b2', 'b', 40),
      inc('c1', 'c', 30), inc('c2', 'c', 40),
    ],
  });
  const scoring = { floor: 1.2 };
  const before = computeCoverage(ds, { now: NOW, scoring }).services[0].lanes.incidents;
  assert.equal(before.count, 1, 'only the expert clears a quarter of the leader');
  const sim = simulateAbsence(ds, 'a', { now: NOW, scoring });
  const after = sim.after.services[0].lanes.incidents;
  assert.equal(after.count, 0, 'b and c do not suddenly qualify because a is away');
  assert.deepEqual(sim.gaps.map((g) => [g.lane, g.before, g.after]), [['incidents', 1, 0]]);
});

test('a lane with no data on the whole site is unknown, not a gap', () => {
  const now = Date.parse('2026-12-19T00:00:00Z');
  const at = new Date(now - 86_400_000).toISOString();
  const pr = (id, author) => ({ id, serviceId: 's', title: id, author, createdAt: at, reviewers: [] });
  const dataset = {
    people: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }],
    services: [{ id: 's', name: 'S' }],
    pullRequests: [pr('1', 'a'), pr('2', 'a'), pr('3', 'b'), pr('4', 'b')],
    incidents: [],
    pages: [],
    handovers: [],
    noDataLanes: ['incidents', 'docs'],
  };
  const cov = computeCoverage(dataset, { now });
  assert.equal(cov.services[0].coverage, 2);
  assert.deepEqual(cov.services[0].weakestLanes, ['code']);
  assert.equal(cov.services[0].lanes.incidents.noData, true);
  // No handover item is proposed for a lane nothing is known about.
  assert.deepEqual(planHandovers(dataset, { now }), []);
  // Losing someone still shows in the lanes that have data.
  const sim = simulateAbsence(dataset, 'a', { now });
  assert.deepEqual(sim.gaps.map((g) => [g.lane, g.after]), [['code', 1]]);
  assert.deepEqual(sim.after.services[0].weakestLanes, ['code']);

  // Going to or from "no data" is never reported as people gained or lost, and the last
  // known count is kept so a real drop is still reported afterwards.
  const snap = (n) => ({ computedAt: at, cells: { s: { coverage: 1, code: 2, incidents: n, docs: 2 } } });
  assert.deepEqual(diffSnapshots(snap(null), snap(2)), []);
  const gone = trustedDiff(snap(2), snap(null));
  assert.deepEqual(gone.changes, []);
  assert.deepEqual(trustedDiff(gone.nextBaseline, snap(1)).changes, [{ serviceId: 's', lane: 'incidents', from: 2, to: 1 }]);
});
