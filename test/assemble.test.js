import test from 'node:test';
import assert from 'node:assert/strict';
import fernhill from '../src/sample/fernhill.data.js';
import { computeCoverage, LANES } from '../src/engine/index.js';
import { datasetFromGraph, incidentsFromJira, keepLanes, mergePeopleByEmail, mergeSampleWithGraph, serviceForUrl } from '../src/backend/assemble.js';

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
    const artifact = { id: i.id, title: `${i.key} ${i.title}`, url: i.url, createdAt: i.openedAt, updatedAt: i.pirAt ?? i.resolvedAt, subtype: 'INCIDENT', status: i.resolvedAt ? 'done' : 'open' };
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
  assert.deepEqual(people, [{ id: 'acc-1', name: 'Ana', email: null, kind: 'atlassian' }]);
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
  assert.equal(map[0].incidentJql, 'project = OPS AND text ~ "payments-api" AND (labels is EMPTY OR labels not in (understudy))');
  // An incident space wins over an ops one, and the handover space is never chosen.
  const spaces = (projects, exclude) => suggestServiceMap({ prs: [{ url: 'https://github.com/acme/ledger/pull/1' }], projects, exclude })[0].incidentJql;
  assert.match(spaces([{ key: 'OPS', name: 'Fernhill Ops' }, { key: 'INC', name: 'Incidents' }]), /^project = INC /);
  assert.equal(spaces([{ key: 'OPS', name: 'Fernhill Ops' }], ['OPS']), null);
  assert.match(spaces([{ key: 'SECOPS', name: 'Security Operations' }, { key: 'ITO', name: 'IT Operations' }]), /^project = SECOPS /);
});

test('a handover item matched by an incident search is never counted as an incident', () => {
  const issue = (key, labels) => ({ id: key, key, fields: { summary: key, labels, assignee: { accountId: 'a1', displayName: 'A' }, created: '2026-12-01T00:00:00Z' } });
  const { incidents } = incidentsFromJira({ 'payments-api': [issue('INC-1', []), issue('OPS-3', ['understudy', 'understudy-incidents']), issue('INC-2', undefined)] });
  assert.deepEqual(incidents.map((i) => i.key), ['INC-1', 'INC-2']);
});

test('one person seen as an outside user and as an Atlassian account becomes one person', () => {
  const merged = mergePeopleByEmail({
    people: [
      { id: 'gh-maya', name: 'maya-l', email: 'Maya@Fernhill.example.com', kind: 'external' },
      { id: '712020:maya', name: 'Maya Lindqvist', email: 'maya@fernhill.example.com', kind: 'atlassian' },
      { id: 'gh-ben', name: 'Ben', email: null, kind: 'external' },
    ],
    pullRequests: [{ id: 'pr-1', serviceId: 's', author: 'gh-maya', reviewers: [{ personId: 'gh-ben', at: '2026-12-01' }, { personId: '712020:maya', at: '2026-12-02' }] }],
    pages: [{ id: 'p-1', serviceId: 's', createdBy: 'gh-maya', editors: [{ personId: 'gh-maya', at: '2026-11-01' }, { personId: '712020:maya', at: '2026-12-01' }] }],
    incidents: [{ id: 'i-1', serviceId: 's', assignee: 'gh-maya', resolver: 'gh-maya' }],
  });
  assert.deepEqual(merged.people.map((p) => p.id).sort(), ['712020:maya', 'gh-ben']);
  assert.equal(merged.people.find((p) => p.id === '712020:maya').kind, 'atlassian');
  assert.equal(merged.pullRequests[0].author, '712020:maya');
  assert.deepEqual(merged.pullRequests[0].reviewers.map((r) => r.personId), ['gh-ben'], 'an author is not also their own reviewer');
  assert.deepEqual(merged.pages[0].editors, [{ personId: '712020:maya', at: '2026-12-01' }]);
  assert.equal(merged.incidents[0].assignee, '712020:maya');
});

test('a partial read keeps the previous lane instead of shrinking it', () => {
  const prev = { pullRequests: [1, 2, 3], pages: [1, 2], incidents: [1] };
  const next = { pullRequests: [1], pages: [], incidents: [1, 2] };
  const kept = keepLanes(next, prev, ['code', 'docs', 'incidents']);
  assert.equal(kept.pullRequests.length, 3);
  assert.equal(kept.pages.length, 2);
  assert.equal(kept.incidents.length, 2, 'a lane that grew keeps the new read');
  assert.equal(keepLanes(next, prev, []), next, 'complete reads replace the cache');
});

test('page collaborators are dated by the page creation, not its latest edit', () => {
  const services = [{ id: 'payments-api', repos: [], spaces: [], paths: ['payments-api'] }];
  const artifact = { id: 'page-9', title: 'Runbook', url: 'https://wiki.fernhill.example/payments-api/runbook', createdAt: '2026-01-05T00:00:00Z', updatedAt: '2026-12-15T00:00:00Z' };
  const person = (id) => ({ personId: id, name: id, kind: 'external' });
  const out = datasetFromGraph({ DOC_EDITORS: [{ person: person('aiko'), artifact }], DOC_COLLABORATORS: [{ person: person('maya'), artifact }] }, services);
  const editors = Object.fromEntries(out.pages[0].editors.map((e) => [e.personId, e.at]));
  assert.equal(editors.aiko, '2026-12-15T00:00:00Z');
  assert.equal(editors.maya, '2026-01-05T00:00:00Z');
});

test('one fresh Confluence edit does not make every past contributor look recent', () => {
  const live = [{ id: 'pay', repos: [], confluenceSpaces: ['PAY'] }];
  const who = (id) => ({ personId: id, name: id, kind: 'atlassian' });
  const page = (id) => ({ id, title: id, url: `https://acme.atlassian.net/wiki/spaces/PAY/pages/${id}/x`, createdAt: '2025-01-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z' });
  const g = datasetFromGraph(
    { CONFLUENCE_CONTRIBUTORS: [{ person: who('a'), artifact: page('1') }, { person: who('b'), artifact: page('1') }, { person: who('a'), artifact: page('2') }] },
    live,
  );
  const at = (pageId) => g.pages.find((p) => p.id === pageId).editors.map((e) => e.at);
  assert.deepEqual(at('1'), ['2025-01-01T00:00:00Z', '2025-01-01T00:00:00Z'], 'shared page: nobody knows whose edit was last');
  assert.deepEqual(at('2'), ['2026-12-01T00:00:00Z'], 'a sole contributor made the last update');
});
