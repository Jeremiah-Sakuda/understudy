import test from 'node:test';
import assert from 'node:assert/strict';
import fernhill from '../src/sample/fernhill.data.js';
import { buildObjectBatches, buildUsers } from '../src/backend/connector.js';
import { describeAbsence, describeHandover, describeServiceCoverage, findPerson } from '../src/backend/agent.js';

const NOW = Date.parse(fernhill.asOf);

test('connector batches respect the 100-object limit and carry each PR with its repository', () => {
  const batches = buildObjectBatches(fernhill, 1);
  const all = batches.flat();
  for (const b of batches) assert.ok(b.length >= 1 && b.length <= 100, `batch of ${b.length}`);
  for (const b of batches) {
    const repoIds = new Set(b.filter((o) => o['atlassian:repository']).map((o) => o.id));
    for (const pr of b.filter((o) => o['atlassian:pull-request'])) {
      assert.ok(repoIds.has(pr.containerKey.value.repositoryId), `${pr.id} travels with its repository`);
    }
  }
  const prs = all.filter((o) => o['atlassian:pull-request']);
  const docs = all.filter((o) => o['atlassian:document']);
  const items = all.filter((o) => o['atlassian:work-item']);
  assert.equal(prs.length, 320);
  assert.equal(docs.length, 30);
  assert.equal(items.length, 45);
  assert.equal(all.filter((o) => o['atlassian:software-service']).length, 5);
});

test('every object has the fields the connector API requires', () => {
  for (const o of buildObjectBatches(fernhill, 1).flat()) {
    for (const k of ['schemaVersion', 'id', 'updateSequenceNumber', 'displayName', 'url', 'createdAt', 'lastUpdatedAt', 'permissions']) {
      assert.ok(o[k] !== undefined && o[k] !== null, `${o.id} missing ${k}`);
    }
    const pr = o['atlassian:pull-request'];
    if (pr) {
      assert.ok(pr.displayId && pr.status && pr.sourceBranch && pr.destinationBranch && Array.isArray(pr.reviewers));
      assert.ok(pr.reviewers.length <= 10);
    }
    const wi = o['atlassian:work-item'];
    if (wi) assert.ok(o.description && wi.status && wi.subtype === 'INCIDENT');
  }
  for (const u of buildUsers(fernhill)) {
    assert.ok(u.externalId && u.emails.length === 1 && u.emails[0].value.endsWith('@fernhill.example.com'));
  }
});

test('the agent answers the demo questions from the same engine', () => {
  assert.equal(findPerson(fernhill, 'maya')?.id, 'fh-maya');
  const ledger = describeServiceCoverage(fernhill, 'ledger', { now: NOW });
  assert.match(ledger, /ledger's weakest lanes? (is|are) .*: only one person could step in/);
  assert.match(ledger, /Code: 1 person could step in \(Maya Lindqvist\)/);
  assert.doesNotMatch(ledger, /\d\.\d/, 'no weights in agent answers');

  const absence = describeAbsence(fernhill, 'Maya', { now: NOW });
  assert.match(absence, /payments-api incidents would go from one person to nobody/);
  assert.match(absence, /Payments API runbook/);

  const draft = describeHandover(fernhill, 'Maya Lindqvist', { now: NOW });
  assert.match(draft, /^Handover draft for Maya Lindqvist:/);
  assert.equal((draft.match(/^\d\. /gm) ?? []).length, 4);
});

test('unknown names get a plain answer, not an error', () => {
  assert.match(describeServiceCoverage(fernhill, 'billing', { now: NOW }), /could not find a service called "billing"/);
  // No service named: every thin lane across services, nobody first, then incidents, code, docs.
  assert.equal(
    describeServiceCoverage(fernhill, '', { now: NOW }),
    [
      '3 of 5 services rest on one person or nobody in at least one lane, riskiest first:',
      'fraud-rules docs: nobody could step in.',
      'payments-api incidents: only one person could step in.',
      'ledger code: only one person could step in.',
      'ledger docs: only one person could step in.',
      'Ask about one service to see who could step in there, or ask for a handover to close these gaps.',
    ].join('\n'),
  );
  assert.match(describeAbsence(fernhill, 'Zed', { now: NOW }), /could not find "Zed"/);
});

test('absence dates read naturally and due dates land a week before the absence', async () => {
  const { describeAbsence, handoverDueDate } = await import('../src/backend/service.js');
  assert.equal(describeAbsence({ reason: 'Parental leave', from: '2027-01-04', to: '2027-02-15' }), 'Jan 4 to Feb 15, parental leave');
  assert.equal(describeAbsence({ from: '2027-01-04' }), 'from Jan 4');
  assert.equal(describeAbsence(null), '');
  const now = Date.parse('2026-12-17T12:00:00Z');
  assert.equal(handoverDueDate({ from: '2027-01-04' }, now), '2026-12-28');
  assert.equal(handoverDueDate({ from: '2026-12-20' }, now), null, 'no due date in the past');
});

test('agent: several people at once, draft codes, and reviewer suggestions', async () => {
  const { describeAbsence, describeHandover, describeReviewers, findPeople } = await import('../src/backend/agent.js');
  const { planCode } = await import('../src/backend/service.js');
  const { planHandovers } = await import('../src/engine/index.js');
  const now = Date.parse(fernhill.asOf);
  assert.deepEqual(findPeople(fernhill, 'Maya and Ben').people.map((p) => p.id), ['fh-maya', 'fh-ben']);
  assert.match(describeAbsence(fernhill, 'Maya and Ben', { now }), /^While Maya Lindqvist and Ben Adeyemi are away:/);
  const code = planCode(planHandovers(fernhill, { now, absentPersonId: ['fh-maya'] }));
  assert.match(describeHandover(fernhill, 'Maya', { now }), new RegExp(`Draft code ${code}\\.`));
  const other = planCode(planHandovers(fernhill, { now, absentPersonId: ['fh-maya', 'fh-diego'] }));
  assert.notEqual(code, other, 'a different plan gets a different code');
  const r = describeReviewers(fernhill, 'ledger', { now });
  assert.match(r, /Ask Maya Lindqvist to review/);
  assert.match(r, /as a second reviewer to grow coverage/);
});

test('coverage alerts name only drops to one person or nobody', async () => {
  const { alertLines } = await import('../src/backend/service.js');
  const services = [{ id: 'ledger', name: 'ledger' }, { id: 'payments-api', name: 'payments-api' }];
  assert.deepEqual(alertLines([{ serviceId: 'ledger', lane: 'code', from: 3, to: 2 }], services), []);
  assert.deepEqual(alertLines([{ serviceId: 'ledger', lane: 'code', from: 1, to: 2 }], services), []);
  const lines = alertLines(
    [
      { serviceId: 'ledger', lane: 'code', from: 2, to: 1 },
      { serviceId: 'payments-api', lane: 'incidents', from: 1, to: 0 },
    ],
    services,
  );
  assert.equal(lines[0], 'Coverage dropped on 2 lanes:');
  assert.equal(lines[1], 'ledger: only one person now knows the code (was 2 people).');
  assert.equal(lines[2], 'payments-api: nobody left who could take an incident (was one person).');
});

test('reviewers leave out people who are away', async () => {
  const { describeReviewers } = await import('../src/backend/agent.js');
  const now = Date.parse(fernhill.asOf);
  const r = describeReviewers(fernhill, 'ledger', { now, away: 'Maya' });
  assert.match(r, /^ledger code: nobody could step in while Maya Lindqvist is away\./);
  assert.doesNotMatch(r, /Ask Maya/);
  assert.match(r, /Add Diego Alvarez as a second reviewer/);
});

test('reviewers spread the load: the person a service leans on is not asked when others can review', async () => {
  const { suggestReviewers } = await import('../src/engine/index.js');
  const now = Date.parse(fernhill.asOf);
  const r = suggestReviewers(fernhill, 'payments-api', { now });
  assert.equal(r.available, 4);
  assert.notEqual(r.experts[0].personId, 'fh-maya');
});

test('a handover pick nobody has worked near is flagged as a default, not a recommendation', async () => {
  const { planHandovers } = await import('../src/engine/index.js');
  const ds = {
    asOf: '2026-12-18T00:00:00Z',
    people: [{ id: 'a', name: 'Ana' }, { id: 'b', name: 'Bo' }],
    services: [{ id: 's', name: 'svc' }],
    pullRequests: [],
    incidents: [],
    pages: [],
    handovers: [],
  };
  const plan = planHandovers(ds, { now: Date.parse('2026-12-18T00:00:00Z') });
  assert.ok(plan.length > 0);
  assert.ok(plan.every((p) => p.candidate?.noExposure), 'with no history at all, every pick is only a default');
});
