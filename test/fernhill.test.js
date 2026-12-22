import test from 'node:test';
import assert from 'node:assert/strict';
import fernhill from '../src/sample/fernhill.data.js';
import { computeCoverage, diffSnapshots, planHandovers, rebaseDataset, simulateAbsence, toSnapshot, LANES } from '../src/engine/index.js';

const NOW = Date.parse(fernhill.asOf);
const MAYA = 'fh-maya';
const DAY = 86_400_000;

// The table in the PRD's "Fernhill Payments" section.
const PLANTED = {
  'payments-api': { code: 4, incidents: 1, docs: 2 },
  ledger: { code: 1, incidents: 2, docs: 1 },
  'fraud-rules': { code: 3, incidents: 2, docs: 0 },
  notifications: { code: 3, incidents: 3, docs: 2 },
  'onboarding-web': { code: 4, incidents: 2, docs: 3 },
};

function counts(coverage) {
  return Object.fromEntries(coverage.services.map((s) => [s.id, Object.fromEntries(LANES.map((l) => [l, s.lanes[l].count]))]));
}

test('sample company has the advertised size', () => {
  assert.equal(fernhill.people.length, 12);
  assert.equal(fernhill.services.length, 5);
  assert.equal(fernhill.pullRequests.length, 320);
  assert.equal(fernhill.incidents.length, 45);
  assert.equal(fernhill.pages.length, 30);
});

test('coverage map matches the planted table', () => {
  assert.deepEqual(counts(computeCoverage(fernhill, { now: NOW })), PLANTED);
});

test('every understudy clears its bar with room, and everyone else stays clearly under', () => {
  for (const s of computeCoverage(fernhill, { now: NOW }).services) {
    for (const lane of LANES) {
      const { contributors, threshold, understudies } = s.lanes[lane];
      const ids = new Set(understudies.map((u) => u.personId));
      for (const c of contributors) {
        const ratio = c.weight / threshold;
        if (ids.has(c.personId)) assert.ok(ratio >= 1.2, `${s.id}/${lane} ${c.personId} only ${ratio.toFixed(2)}x`);
        else assert.ok(ratio <= 0.9, `${s.id}/${lane} ${c.personId} at ${ratio.toFixed(2)}x`);
      }
    }
  }
});

test('Maya handled 9 of the last 11 payments-api incidents', () => {
  const last11 = fernhill.incidents
    .filter((i) => i.serviceId === 'payments-api')
    .sort((a, b) => Date.parse(b.openedAt) - Date.parse(a.openedAt))
    .slice(0, 11);
  assert.equal(last11.filter((i) => i.assignee === MAYA).length, 9);
});

test('Maya authored or reviewed nearly every ledger PR', () => {
  const ledger = fernhill.pullRequests.filter((p) => p.serviceId === 'ledger');
  const touched = ledger.filter((p) => p.author === MAYA || p.reviewers.some((r) => r.personId === MAYA));
  assert.equal(touched.length, ledger.length);
});

test('without Maya: payments-api incidents and ledger code fall to zero; the payments runbook has no other editor', () => {
  const sim = simulateAbsence(fernhill, MAYA, { now: NOW });
  const gaps = sim.gaps.map((g) => `${g.serviceId}/${g.lane} ${g.before}->${g.after}`).sort();
  assert.deepEqual(gaps, ['ledger/code 1->0', 'ledger/docs 1->0', 'payments-api/docs 2->1', 'payments-api/incidents 1->0']);
  assert.ok(sim.soleEditorPages.some((p) => p.title === 'Payments API runbook'));
});

test('fraud-rules has no runbook anyone touched in 90 days', () => {
  const recent = fernhill.pages.filter(
    (p) => p.serviceId === 'fraud-rules' && p.editors.some((e) => NOW - Date.parse(e.at) < 90 * 86_400_000),
  );
  assert.equal(recent.length, 0);
});

test('handover plan for Maya proposes four tasks, never to Maya or the manager', () => {
  const plan = planHandovers(fernhill, { now: NOW, absentPersonId: MAYA });
  assert.equal(plan.length, 4);
  for (const p of plan) {
    assert.ok(p.candidate, `${p.id} has a candidate`);
    assert.notEqual(p.candidate.personId, MAYA);
    assert.notEqual(p.candidate.personId, 'fh-priya');
    assert.equal(p.mentor?.personId, MAYA, 'Maya mentors while she is still here');
  }
  const incidents = plan.find((p) => p.id === 'payments-api:incidents');
  assert.equal(incidents.candidate.personId, 'fh-ben');
  assert.equal(incidents.task.kind, 'shadow-incident');
  assert.equal(plan.find((p) => p.id === 'payments-api:docs').task.title, 'Co-edit the Payments API runbook');
});

test('closing the payments-api incident handover moves coverage from 1 to 2', () => {
  const plan = planHandovers(fernhill, { now: NOW, absentPersonId: MAYA });
  const p = plan.find((x) => x.id === 'payments-api:incidents');
  const before = computeCoverage(fernhill, { now: NOW });
  const withClosed = {
    ...fernhill,
    handovers: [{ id: 'h1', issueKey: 'FERN-1', serviceId: p.serviceId, lane: p.lane, personId: p.candidate.personId, summary: p.task.title, closedAt: new Date(NOW).toISOString() }],
  };
  const after = computeCoverage(withClosed, { now: NOW });
  const lane = (c) => c.services.find((s) => s.id === 'payments-api').lanes.incidents.count;
  assert.equal(lane(before), 1);
  assert.equal(lane(after), 2);
});

test('an open handover item suppresses a duplicate proposal', () => {
  const withOpen = {
    ...fernhill,
    handovers: [{ id: 'h1', issueKey: 'FERN-1', serviceId: 'payments-api', lane: 'incidents', personId: 'fh-ben', summary: 's', closedAt: null }],
  };
  const p = planHandovers(withOpen, { now: NOW, absentPersonId: MAYA }).find((x) => x.id === 'payments-api:incidents');
  assert.equal(p.pendingIssueKey, 'FERN-1');
  assert.equal(p.candidate.personId, 'fh-ben');
});

test('the stories hold however late a judge opens the app (sample is rebased to now)', () => {
  const feb3 = Date.parse('2027-02-03T18:00:00Z');
  assert.deepEqual(counts(computeCoverage(rebaseDataset(fernhill, feb3), { now: feb3 })), PLANTED);
});

test('a closed handover is practice: it fades within weeks unless real work follows', () => {
  const plan = planHandovers(fernhill, { now: NOW, absentPersonId: MAYA });
  const p = plan.find((x) => x.id === 'payments-api:incidents');
  const createdAt = new Date(NOW - 7 * DAY).toISOString();
  const handover = { id: 'h1', issueKey: 'FERN-1', serviceId: p.serviceId, lane: p.lane, personId: p.candidate.personId, summary: p.task.title, createdAt, closedAt: new Date(NOW).toISOString() };
  const lane = (ds, now) => computeCoverage(ds, { now }).services.find((s) => s.id === 'payments-api').lanes.incidents;

  // Closed today with nothing behind it: counts now, flagged as practice.
  const ds = { ...fernhill, handovers: [handover] };
  assert.equal(lane(ds, NOW).count, 2);
  assert.equal(lane(ds, NOW).practiceCount, 1);

  // Six weeks on, still nothing real: practice credit has faded and coverage is back to 1.
  const later = NOW + 42 * DAY;
  assert.equal(lane(ds, later).count, 1);

  // But if Ben handles a real payments-api incident after the item was created, the credit sticks.
  const real = { id: 'inc-real', key: 'INC-999', serviceId: 'payments-api', title: 'Card auth latency', assignee: p.candidate.personId, openedAt: new Date(NOW - 2 * DAY).toISOString() };
  const evidenced = { ...ds, incidents: [...fernhill.incidents, real] };
  assert.equal(lane(evidenced, NOW).practiceCount, 0);
  assert.equal(lane(evidenced, later).count, 2);
});


test('in sample mode, re-dated sample history never turns practice into full credit', () => {
  const p = planHandovers(fernhill, { now: NOW, absentPersonId: MAYA }).find((x) => x.id === 'payments-api:incidents');
  const handover = { id: 'h1', issueKey: 'FERN-1', serviceId: p.serviceId, lane: p.lane, personId: p.candidate.personId, summary: 's', createdAt: new Date(NOW - 90 * DAY).toISOString(), closedAt: new Date(NOW - DAY).toISOString() };
  const lane = (ds) => computeCoverage(ds, { now: NOW }).services.find((s) => s.id === 'payments-api').lanes.incidents;
  // Without the flag, Ben's sample incidents (dated after "creation" 90 days ago) would evidence it.
  assert.equal(lane({ ...fernhill, handovers: [handover] }).practiceCount, 0);
  assert.equal(lane({ ...fernhill, handovers: [handover], synthetic: true }).practiceCount, 1);
});

test('several people away at once: gaps add up and nobody away is proposed', () => {
  const both = ['fh-maya', 'fh-ben'];
  const one = simulateAbsence(fernhill, MAYA, { now: NOW });
  const two = simulateAbsence(fernhill, both, { now: NOW });
  const key = (g) => `${g.serviceId}/${g.lane}`;
  for (const g of one.gaps) assert.ok(two.gaps.some((x) => key(x) === key(g)), `${key(g)} is still a gap`);
  assert.ok(two.gaps.length >= one.gaps.length);
  for (const g of two.gaps) assert.ok(g.after <= g.before);
  const plan = planHandovers(fernhill, { now: NOW, absentPersonId: both });
  assert.ok(plan.length >= 4);
  for (const p of plan) assert.ok(!both.includes(p.candidate?.personId), `${p.id} not given to someone who is away`);
});

test('closing many handover items does not farm coverage: practice is capped per lane', () => {
  const at = new Date(NOW - DAY).toISOString();
  const farmed = {
    ...fernhill,
    handovers: [
      ...fernhill.handovers,
      ...Array.from({ length: 10 }, (_, i) => ({
        id: `farm-${i}`,
        issueKey: `OPS-${900 + i}`,
        serviceId: 'payments-api',
        lane: 'incidents',
        personId: 'fh-chloe',
        createdAt: at,
        closedAt: at,
      })),
    ],
  };
  const lane = computeCoverage(farmed, { now: NOW }).services.find((s) => s.id === 'payments-api').lanes.incidents;
  const chloe = lane.contributors.find((c) => c.personId === 'fh-chloe');
  assert.ok(chloe.practiceWeight <= 1 + 1e-9, 'practice adds at most 1');
  assert.ok(!lane.understudies.some((u) => u.personId === 'fh-chloe'), 'ten closed tickets alone do not make an understudy');
});

test('practice never makes a lane look safe: map, headline, agent, gaps and alerts agree', async () => {
  const { publicCoverage, alertLines } = await import('../src/backend/service.js');
  const { describeAllCoverage } = await import('../src/backend/agent.js');
  const ben = planHandovers(fernhill, { now: NOW, absentPersonId: MAYA }).find((x) => x.id === 'payments-api:incidents').candidate.personId;
  const closed = new Date(NOW).toISOString();
  const ds = { ...fernhill, synthetic: true, handovers: [{ id: 'h', serviceId: 'payments-api', lane: 'incidents', personId: ben, createdAt: closed, closedAt: closed }] };
  const before = computeCoverage(fernhill, { now: NOW });
  const after = computeCoverage(ds, { now: NOW });
  const svc = publicCoverage(after).find((s) => s.id === 'payments-api');
  assert.equal(svc.lanes.incidents.count, 2);
  assert.equal(svc.lanes.incidents.state, 'single', 'one person plus one in practice stays amber');
  assert.equal(svc.coverage, 1);
  assert.match(describeAllCoverage(ds, { now: NOW }), /payments-api incidents: only one person could step in, plus 1 in practice\./);
  // The change is reported as practice, and isn't an alert.
  const changes = diffSnapshots(toSnapshot(before), toSnapshot(after));
  assert.deepEqual(changes, [{ serviceId: 'payments-api', lane: 'incidents', from: 1, to: 2, fromPractice: 0, toPractice: 1 }]);
  assert.deepEqual(alertLines(changes, fernhill.services), []);
  // Maya's leave still leaves a gap there, with Ben named as practice.
  const gap = simulateAbsence(ds, MAYA, { now: NOW }).gaps.find((g) => g.serviceId === 'payments-api' && g.lane === 'incidents');
  assert.deepEqual([gap.before, gap.after, gap.afterPractice], [2, 1, 1]);
  // Losing a real person behind someone in practice does alert.
  const lines = alertLines([{ serviceId: 'payments-api', lane: 'incidents', from: 3, to: 2, fromPractice: 1, toPractice: 1 }], fernhill.services);
  assert.match(lines[1], /only one person now could take an incident, plus 1 in practice/);
});
