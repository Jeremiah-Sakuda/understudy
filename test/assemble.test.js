import test from 'node:test';
import assert from 'node:assert/strict';
import fernhill from '../src/sample/fernhill.data.js';
import { computeCoverage, LANES } from '../src/engine/index.js';
import { datasetFromGraph, incidentsFromJira, mergeSampleWithGraph, serviceForUrl } from '../src/backend/assemble.js';

const NOW = Date.parse(fernhill.asOf);
const services = fernhill.services;

test('service lookup by repo, Confluence space, then service id in the path', () => {
  const live = [{ id: 'pay', repos: ['acme/payments'], confluenceSpaces: ['PAY'] }];
  assert.equal(serviceForUrl('https://github.com/acme/payments/pull/12', live), 'pay');
  assert.equal(serviceForUrl('https://acme.atlassian.net/wiki/spaces/PAY/pages/1/Runbook', live), 'pay');
  assert.equal(serviceForUrl('https://github.com/acme/other/pull/1', live), null);
  assert.equal(serviceForUrl('https://status.fernhill.example/ledger/incidents/INC-L01', services), 'ledger');
});

/**
 * What the saved queries would return for the sample after the connector ingests it:
 * (person, artifact) pairs, with only the artifact's own timestamps available.
 */
function graphRowsFor(ds) {
  const person = (id) => ({ personId: id, name: ds.people.find((p) => p.id === id).name, kind: 'external' });
  const latest = (times) => times.reduce((m, t) => (t > m ? t : m));
  const r = { PR_AUTHORS: [], PR_REVIEWERS: [], DOC_CREATORS: [], DOC_EDITORS: [], WORK_ITEM_ASSIGNEES: [] };
  for (const pr of ds.pullRequests) {
    const artifact = { id: pr.id, title: pr.title, url: pr.url, createdAt: pr.createdAt, updatedAt: latest([pr.createdAt, ...pr.reviewers.map((x) => x.at)]) };
    r.PR_AUTHORS.push({ person: person(pr.author), artifact });
    for (const rv of pr.reviewers) r.PR_REVIEWERS.push({ person: person(rv.personId), artifact });
  }
  for (const p of ds.pages) {
    const artifact = { id: p.id, title: p.title, url: p.url, createdAt: p.createdAt, updatedAt: latest(p.editors.map((e) => e.at)) };
    r.DOC_CREATORS.push({ person: person(p.createdBy), artifact });
    for (const e of p.editors) r.DOC_EDITORS.push({ person: person(e.personId), artifact });
  }
  for (const i of ds.incidents) {
    const artifact = { id: i.id, title: `${i.key} ${i.title}`, url: i.url, createdAt: i.openedAt, updatedAt: i.pirAt ?? i.resolvedAt, subtype: 'INCIDENT' };
    r.WORK_ITEM_ASSIGNEES.push({ person: person(i.assignee), artifact });
  }
  return r;
}

test('graph rows rebuild the full sample, one record per artifact', () => {
  const g = datasetFromGraph(graphRowsFor(fernhill), services);
  assert.equal(g.pullRequests.length, fernhill.pullRequests.length);
  assert.equal(g.pages.length, fernhill.pages.length);
  assert.equal(g.incidents.length, fernhill.incidents.length);
  assert.equal(g.people.length, 12);
  const pr = g.pullRequests.find((p) => p.id === fernhill.pullRequests[0].id);
  assert.equal(pr.author, fernhill.pullRequests[0].author);
});

test('the planted stories survive the trip through the graph', () => {
  const g = datasetFromGraph(graphRowsFor(fernhill), services);
  const { dataset, provenance } = mergeSampleWithGraph(fernhill, g);
  assert.deepEqual(provenance, { code: 'graph', incidents: 'graph', docs: 'graph' });
  const counts = (cov) => Object.fromEntries(cov.services.map((s) => [s.id, LANES.map((l) => s.lanes[l].count).join('/')]));
  assert.deepEqual(counts(computeCoverage(dataset, { now: NOW })), counts(computeCoverage(fernhill, { now: NOW })));
});

test('a partial graph read keeps the bundled copy for that lane', () => {
  const rows = graphRowsFor(fernhill);
  rows.DOC_CREATORS = rows.DOC_CREATORS.slice(0, 5);
  rows.DOC_EDITORS = rows.DOC_EDITORS.slice(0, 5);
  const { provenance } = mergeSampleWithGraph(fernhill, datasetFromGraph(rows, services));
  assert.equal(provenance.docs, 'bundled');
  assert.equal(provenance.code, 'graph');
});

test('Jira search results become incidents credited to the assignee', () => {
  const { incidents, people } = incidentsFromJira(
    {
      pay: [
        { id: '1', key: 'OPS-1', fields: { summary: 'Down', assignee: { accountId: 'acc-1', displayName: 'Ana' }, created: '2026-12-01T10:00:00.000+0000', resolutiondate: '2026-12-01T12:00:00.000+0000' } },
        { id: '2', key: 'OPS-2', fields: { summary: 'Nobody', assignee: null, created: '2026-12-02T10:00:00.000+0000' } },
      ],
    },
    'https://acme.atlassian.net',
  );
  assert.equal(incidents.length, 1);
  assert.equal(incidents[0].resolver, 'acc-1');
  assert.equal(incidents[0].url, 'https://acme.atlassian.net/browse/OPS-1');
  assert.deepEqual(people, [{ id: 'acc-1', name: 'Ana', kind: 'atlassian' }]);
});

test('a service map is drafted from repositories, page titles and an incident space', async () => {
  const { suggestServiceMap, repoFromPrUrl } = await import('../src/backend/assemble.js');
  assert.equal(repoFromPrUrl('https://github.com/acme/payments-api/pull/12'), 'acme/payments-api');
  assert.equal(repoFromPrUrl('https://bitbucket.org/acme/ledger/pull-requests/3'), 'acme/ledger');
  assert.equal(repoFromPrUrl('https://gitlab.com/acme/team/fraud-rules/-/merge_requests/9'), 'team/fraud-rules');
  const map = suggestServiceMap({
    prs: [
      { url: 'https://github.com/acme/payments-api/pull/1' },
      { url: 'https://github.com/acme/payments-api/pull/2' },
      { url: 'https://github.com/acme/ledger/pull/7' },
    ],
    pages: [
      { url: 'https://acme.atlassian.net/wiki/spaces/PAY/pages/1/x', title: 'Payments API runbook' },
      { url: 'https://acme.atlassian.net/wiki/spaces/FIN/pages/2/y', title: 'Ledger reconciliation' },
    ],
    projects: [{ key: 'WEB', name: 'Website' }, { key: 'OPS', name: 'Operations' }],
  });
  assert.deepEqual(map.map((s) => s.id), ['payments-api', 'ledger']);
  assert.deepEqual(map[0].confluenceSpaces, ['PAY']);
  assert.deepEqual(map[1].confluenceSpaces, ['FIN']);
  assert.equal(map[0].incidentJql, 'project = OPS AND text ~ "payments-api"');
});
