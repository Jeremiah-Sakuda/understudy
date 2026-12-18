import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GRAPH_QUERIES, rowsFromColumns, resultKeys, customQueryFor } from '../src/backend/graph.js';

// Shapes copied from the Query Builder's JSON view on the demo site (Dec 18).
const tp = (externalId, name) => ({
  __typename: 'ThirdPartyUser',
  id: `ari:cloud:identity::third-party-user/site/tp:${externalId}`,
  name,
  email: `${externalId}@fernhill.example.com`,
  externalId,
});
const node = (data) => ({ id: `ari:cloud:graph::thing/${data.externalId ?? data.thirdPartyId}`, data });

test('a relationship query pairs u with x', () => {
  const dana = { __typename: 'AtlassianUser', id: 'ari:cloud:identity::user/712020:abc', accountId: '712020:abc', name: 'Dana' };
  const out = rowsFromColumns('CONFLUENCE_CONTRIBUTORS', GRAPH_QUERIES.CONFLUENCE_CONTRIBUTORS, {
    u: { id: dana.id, data: dana },
    x: { id: 'ari:cloud:confluence:page/1', data: { __typename: 'ConfluencePage', title: 'Runbook', webUrl: 'https://x/wiki/spaces/PAY/pages/1' } },
  });
  assert.equal(out.CONFLUENCE_CONTRIBUTORS.length, 1);
  assert.equal(out.CONFLUENCE_CONTRIBUTORS[0].person.personId, '712020:abc');
});

test('the pull-requests query fills authors and reviewers from fields', () => {
  const out = rowsFromColumns('PULL_REQUESTS', GRAPH_QUERIES.PULL_REQUESTS, {
    x: node({ __typename: 'ExternalPullRequest', thirdPartyId: 'pr-1', title: 'Fix', url: 'https://code.fernhill.example/payments-api/pull/1', author: tp('fh-maya', 'Maya Lindqvist'), reviewers: [{ user: tp('fh-ben', 'Ben Okafor') }] }),
  });
  assert.deepEqual(out.PR_AUTHORS.map((r) => r.person.personId), ['fh-maya']);
  assert.deepEqual(out.PR_REVIEWERS.map((r) => r.person.personId), ['fh-ben']);
  assert.equal(out.PR_AUTHORS[0].artifact.id, 'pr-1');
});

test('the documents query fills creators and editors from fields, once per person', () => {
  const maya = tp('fh-maya', 'Maya Lindqvist');
  const aiko = tp('fh-aiko', 'Aiko Tanaka');
  const out = rowsFromColumns('DOCUMENTS', GRAPH_QUERIES.DOCUMENTS, {
    x: node({ __typename: 'ExternalDocument', externalId: 'page-02', title: 'Payments architecture', url: 'https://wiki.fernhill.example/payments-api/x', author: maya, lastEditor: aiko, collaborators: [maya, aiko] }),
  });
  assert.deepEqual(out.DOC_CREATORS.map((r) => r.person.personId), ['fh-maya']);
  assert.deepEqual(out.DOC_EDITORS.map((r) => r.person.personId), ['fh-aiko']);
  assert.deepEqual(out.DOC_COLLABORATORS.map((r) => r.person.personId), ['fh-maya', 'fh-aiko']);
  assert.equal(out.DOC_EDITORS[0].artifact.id, 'page-02');
});

test('the work-items query reads the assignee and keeps the subtype', () => {
  const out = rowsFromColumns('WORK_ITEMS', GRAPH_QUERIES.WORK_ITEMS, {
    x: node({ __typename: 'ExternalWorkItem', externalId: 'inc-inc-fr01', displayName: 'INC-FR01 Merchant risk tier import failed', subtype: 'INCIDENT', assignee: tp('fh-chloe', 'Chloe Martin'), workItemProject: { id: 'fraud-rules' } }),
  });
  assert.equal(out.WORK_ITEM_ASSIGNEES[0].person.personId, 'fh-chloe');
  assert.equal(out.WORK_ITEM_ASSIGNEES[0].artifact.subtype, 'INCIDENT');
});

test('reviewers come from the reviewers field; Atlassian users keep their account ID', () => {
  const out = rowsFromColumns('PULL_REQUESTS', GRAPH_QUERIES.PULL_REQUESTS, {
    x: node({
      __typename: 'ExternalPullRequest',
      thirdPartyId: 'pr-2',
      reviewers: [
        { approvalStatus: 'APPROVED', user: tp('fh-ben', 'Ben Okafor') },
        { approvalStatus: 'APPROVED', user: { __typename: 'AtlassianUser', id: 'ari:cloud:identity::user/712020:abc', accountId: '712020:abc', name: 'Dana' } },
        { approvalStatus: 'APPROVED', user: null },
      ],
    }),
  });
  assert.deepEqual(out.PR_REVIEWERS.map((r) => [r.person.personId, r.person.kind]), [['fh-ben', 'external'], ['712020:abc', 'atlassian']]);
});

test('every lane the sync asks for is produced by some query, and each query gets its own selection', () => {
  const keys = Object.entries(GRAPH_QUERIES).flatMap(([n, q]) => resultKeys(n, q));
  for (const k of ['PR_AUTHORS', 'PR_AUTHORS_ATLASSIAN', 'PR_REVIEWERS', 'DOC_CREATORS', 'DOC_EDITORS', 'CONFLUENCE_CONTRIBUTORS', 'WORK_ITEM_ASSIGNEES']) {
    assert.ok(keys.includes(k), `${k} is produced`);
  }
  assert.match(customQueryFor(GRAPH_QUERIES.PULL_REQUESTS.fields), /reviewers \{ approvalStatus user/);
  assert.doesNotMatch(customQueryFor(GRAPH_QUERIES.DOCUMENTS.fields), /reviewers/);
});

test('the request passes the gateway checks seen on the demo site', () => {
  const q = customQueryFor();
  // Operation names must look like company_operation.
  assert.match(q, /query [A-Za-z]{3,}_[A-Za-z]{4,}\(/);
  // status is an enum on pull requests and a string on work items, so one of them is aliased.
  assert.match(q, /prStatus: status/);
  assert.match(customQueryFor(GRAPH_QUERIES.PULL_REQUESTS.fields), /prStatus: status/);
  // Pages are capped at 25.
  assert.match(q, /first: 25,/);
});

test('rate-limit errors from the gateway are recognised for a retry', async () => {
  const { isRateLimited } = await import('../src/backend/graph.js');
  assert.ok(isRateLimited([{ message: 'Permission checks are temporarily unavailable.', extensions: { code: 'PERMISSION_RATE_LIMITED' } }]));
  assert.ok(!isRateLimited([{ message: "The 'first' argument must not exceed 25", extensions: { code: 'INVALID_REQUEST' } }]));
});
