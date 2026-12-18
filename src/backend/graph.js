import api from '@forge/api';

/**
 * Teamwork Graph reads.
 *
 * New apps cannot send raw Cypher: each query below is registered once against this app
 * (Query Builder > Saved queries, or POST /gateway/api/twg/cypher-queries) and run by key.
 * The keys live in Forge environment variables, so they work on every install:
 *
 *   forge variables set --environment production TWG_Q_PULL_REQUESTS <queryKey>
 *
 * Calls always run as the current user (Forge cannot read the graph as the app), so these
 * are only called from resolvers and Rovo actions, never from scheduled or event triggers.
 *
 * Two shapes of query. A relationship query returns two node columns, u (a person) and
 * x (an artifact). An object query returns only x, and `emit` reads the people out of the
 * object's own fields: for external data, reviewers, document editors and work-item
 * assignees are fields, not graph relationships (checked in the Query Builder, Dec 18).
 * `emit` maps each result key to a function returning the users for that key.
 */
const USER = `__typename
  ... on AtlassianUser { id accountId name email }
  ... on ThirdPartyUser { id name email externalId }`;

const NODE_FIELDS = `
  __typename
  ... on AtlassianUser { id accountId name email }
  ... on ThirdPartyUser { id externalId name email }
  ... on ExternalPullRequest { displayName title url createdAt lastUpdatedAt prStatus: status thirdPartyId repositoryId }
  ... on ExternalDocument { displayName title url createdAt lastUpdatedAt externalId type }
  ... on ExternalWorkItem { displayName url createdAt lastUpdatedAt status subtype externalId }
  ... on ConfluencePage { title webUrl createdAt lastUpdatedAt }
`;

const PULL_REQUEST_FIELDS = `
  __typename
  ... on ExternalPullRequest {
    displayName title url createdAt lastUpdatedAt prStatus: status thirdPartyId repositoryId
    author { ${USER} }
    createdBy { ${USER} }
    reviewers { approvalStatus user { ${USER} } }
  }
`;

const DOCUMENT_FIELDS = `
  __typename
  ... on ExternalDocument {
    displayName title url createdAt lastUpdatedAt externalId type
    author { ${USER} }
    lastEditor { ${USER} }
    collaborators { ${USER} }
  }
`;

const WORK_ITEM_FIELDS = `
  __typename
  ... on ExternalWorkItem {
    displayName url createdAt lastUpdatedAt status subtype externalId
    workItemProject { id }
    assignee { ${USER} }
  }
`;

export const GRAPH_QUERIES = {
  PR_AUTHORS_ATLASSIAN: {
    env: 'TWG_Q_PR_AUTHORS_ATLASSIAN',
    lane: 'code',
    role: 'pr_authored',
    cypher: 'MATCH (u:AtlassianUser)-[:atlassian_user_created_pull_requests]->(x:ExternalPullRequest) RETURN u, x',
  },
  // One query fills both code roles. Authorship through the relationship
  // (external_user_created_external_pull_request) returns rows in the Query Builder but none
  // when the app runs it (Dec 18): outside users as the u node are dropped, as fields they are not.
  PULL_REQUESTS: {
    env: 'TWG_Q_PULL_REQUESTS',
    lane: 'code',
    role: 'pr_authored, pr_reviewed',
    cypher: 'MATCH (x:ExternalPullRequest) RETURN x',
    fields: PULL_REQUEST_FIELDS,
    emit: {
      PR_AUTHORS: (d) => [d.author ?? d.createdBy],
      PR_REVIEWERS: (d) => (d.reviewers ?? []).map((r) => r?.user),
    },
  },
  DOCUMENTS: {
    env: 'TWG_Q_DOCUMENTS',
    lane: 'docs',
    role: 'page_created, page_edited',
    cypher: 'MATCH (x:ExternalDocument) RETURN x',
    fields: DOCUMENT_FIELDS,
    emit: {
      DOC_CREATORS: (d) => [d.author],
      DOC_EDITORS: (d) => [d.lastEditor],
      DOC_COLLABORATORS: (d) => d.collaborators ?? [],
    },
  },
  CONFLUENCE_CONTRIBUTORS: {
    env: 'TWG_Q_CONFLUENCE_CONTRIBUTORS',
    lane: 'docs',
    role: 'page_edited',
    cypher: 'MATCH (u:AtlassianUser)-[:atlassian_user_contributed_to_confluence_page]->(x:ConfluencePage) RETURN u, x',
  },
  WORK_ITEMS: {
    env: 'TWG_Q_WORK_ITEMS',
    lane: 'incidents',
    role: 'incident_assigned',
    cypher: 'MATCH (x:ExternalWorkItem) RETURN x',
    fields: WORK_ITEM_FIELDS,
    emit: { WORK_ITEM_ASSIGNEES: (d) => [d.assignee] },
  },
};

/** The result keys a query fills: its emit keys, or its own name. */
export const resultKeys = (name, q) => (q.emit ? Object.keys(q.emit) : [name]);

export function customQueryFor(fields = NODE_FIELDS, { idsOnly = false } = {}) {
  const value = idsOnly ? '... on CypherQueryResultNode { id }' : `... on CypherQueryResultNode { id data { ${fields} } }`;
  return `
query Understudy_coverageQuery($queryKey: String!, $queryParams: CypherRequestParams, $after: String) {
  customQuery(queryKey: $queryKey, queryParams: $queryParams, first: 25, after: $after) {
    edges {
      node {
        columns {
          key
          value {
            __typename
            ${value}
          }
        }
      }
    }
    pageInfo { hasNextPage endCursor }
  }
}`;
}

export const CUSTOM_QUERY = customQueryFor();

export function configuredQueries(env = process.env) {
  return Object.entries(GRAPH_QUERIES)
    .filter(([, q]) => env[q.env])
    .map(([name, q]) => ({ name, ...q, queryKey: env[q.env] }));
}

/** Account ID from an identity ARI such as ari:cloud:identity::user/712020:abc. */
export function accountIdFromAri(ari) {
  const m = /user\/([^/]+)$/.exec(ari ?? '');
  return m ? m[1] : null;
}

/** A person column to { personId, name, email, kind }. */
export function readPerson(col) {
  if (!col) return null;
  const d = col.data ?? {};
  if (d.__typename === 'ThirdPartyUser' || d.externalId) {
    return { personId: d.externalId ?? col.id, name: d.name ?? null, email: d.email ?? null, kind: 'external' };
  }
  const accountId = d.accountId ?? accountIdFromAri(col.id);
  return { personId: accountId ?? col.id, name: d.name ?? null, email: d.email ?? null, kind: 'atlassian' };
}

/** An artifact column to { id, type, title, url, createdAt, updatedAt, raw }. */
export function readArtifact(col) {
  if (!col) return null;
  const d = col.data ?? {};
  return {
    id: d.thirdPartyId ?? d.externalId ?? col.id,
    ari: col.id,
    typename: d.__typename,
    title: d.title ?? d.displayName ?? '(untitled)',
    url: d.url ?? d.webUrl ?? null,
    createdAt: d.createdAt ?? null,
    updatedAt: d.lastUpdatedAt ?? d.createdAt ?? null,
    subtype: d.subtype ?? null,
    status: d.status ?? d.prStatus ?? null,
  };
}

/** A user object read from a field (author, assignee, reviewer) to a person. */
export const readUser = (u) => (u ? readPerson({ id: u.id, data: u }) : null);

/**
 * One result row's columns to { key: [{ person, artifact }] }. Relationship queries pair
 * u with x; object queries pair x with each user their emit functions find.
 */
export function rowsFromColumns(name, q, cols) {
  const artifact = readArtifact(cols.x);
  if (!artifact) return {};
  if (!q.emit) {
    const person = readPerson(cols.u);
    return person ? { [name]: [{ person, artifact }] } : {};
  }
  const out = {};
  const d = cols.x?.data ?? {};
  for (const [key, pick] of Object.entries(q.emit)) {
    const seen = new Set();
    out[key] = [];
    for (const u of pick(d) ?? []) {
      const person = readUser(u);
      if (!person?.personId || seen.has(person.personId)) continue;
      seen.add(person.personId);
      out[key].push({ person, artifact });
    }
  }
  return out;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const isRateLimited = (errors) =>
  (errors ?? []).some((e) => /RATE_LIMITED/.test(e.extensions?.code ?? '') || /rate.?limit/i.test(e.message ?? ''));

/**
 * Runs one saved query to the end (or until the budget runs out) and returns its rows by
 * result key, plus what happened, for the data-sources panel.
 */
const asUserRequest = (query, vars) => api.asUser().requestTeamworkGraph(query, vars);

export async function runSavedQuery(q, { budgetMs = 8000, maxPages = 40, resume = null, request = asUserRequest } = {}) {
  const started = Date.now();
  const byKey = Object.fromEntries(resultKeys(q.name, q).map((k) => [k, [...(resume?.byKey?.[k] ?? [])]]));
  const report = { name: q.name, pages: 0, rows: 0, complete: false, error: null, resumed: Boolean(resume?.after) };
  const query = customQueryFor(q.fields);
  // A read that stopped early carries on from its cursor, with the rows it already had.
  let after = resume?.after ?? null;
  let retries = 0;
  try {
    while (report.pages < maxPages && Date.now() - started < budgetMs) {
      const res = await request(query, { queryKey: q.queryKey, queryParams: {}, after });
      const json = await res.json();
      if (json.errors?.length && isRateLimited(json.errors) && retries < 2 && Date.now() - started + 2500 < budgetMs) {
        // The gateway asks for a short delay when its permission checks are busy.
        retries += 1;
        await sleep(1000 * retries);
        continue;
      }
      if (json.errors?.length) {
        report.error = json.errors.map((e) => [e.extensions?.code, e.message].filter(Boolean).join(': ')).join('; ');
        break;
      }
      const conn = json.data?.customQuery;
      if (!conn) {
        report.error = 'No data returned';
        break;
      }
      report.pages += 1;
      for (const edge of conn.edges ?? []) {
        const cols = Object.fromEntries((edge.node?.columns ?? []).map((c) => [c.key, c.value]));
        for (const [key, rows] of Object.entries(rowsFromColumns(q.name, q, cols))) byKey[key].push(...rows);
      }
      if (!conn.pageInfo?.hasNextPage) {
        report.complete = true;
        break;
      }
      after = conn.pageInfo.endCursor;
    }
  } catch (err) {
    report.error = String(err?.message ?? err);
  }
  report.rows = Object.values(byKey).reduce((n, r) => n + r.length, 0);
  // Where to pick up next time. After a throttle the next read retries the page that failed. Any
  // other error, or the same cursor failing twice, drops the progress: a cursor the gateway keeps
  // rejecting would otherwise pin the query (and its lane) as partial for good.
  let progress = !report.complete && after ? { after, byKey, failures: 0 } : null;
  if (progress && report.error) {
    const failures = resume?.after === after ? (resume.failures ?? 0) + 1 : 1;
    progress = /RATE_LIMITED/.test(report.error) && failures < 2 ? { ...progress, failures } : null;
  }
  return { byKey, report, progress };
}

/**
 * Runs every configured query (as the current user) and returns their rows by query name.
 * Total time is capped so a resolver call stays within Forge's limit.
 */
export async function readGraph({ only, totalBudgetMs = 20000, progress = {}, request, env, maxPages } = {}) {
  const all = configuredQueries(env).filter((q) => !only || resultKeys(q.name, q).some((k) => only.includes(k)));
  // Queries that were skipped or cut short last time go first, so no lane starves.
  const queries = [...all.filter((q) => progress[q.name]), ...all.filter((q) => !progress[q.name])];
  const started = Date.now();
  const results = {};
  const reports = [];
  const nextProgress = {};
  for (const q of queries) {
    const left = totalBudgetMs - (Date.now() - started);
    if (left < 1500) {
      reports.push({ name: q.name, skipped: true, error: 'Out of time; read first next time' });
      nextProgress[q.name] = progress[q.name] ?? { after: null, byKey: {} };
      continue;
    }
    const { byKey, report, progress: p } = await runSavedQuery(q, { budgetMs: Math.min(left, 8000), resume: progress[q.name], request, ...(maxPages ? { maxPages } : {}) });
    for (const [key, rows] of Object.entries(byKey)) results[key] = [...(results[key] ?? []), ...rows];
    reports.push(report);
    if (p) nextProgress[q.name] = p;
  }
  return { results, reports, configured: all.map((q) => q.name), progress: nextProgress };
}

/**
 * When every query fails, these one-page probes each change one thing, so the reports say
 * what the gateway objects to: Atlassian-only data, no user fields, ids only, no params.
 */
export async function probeGraph(env = process.env) {
  const probes = [];
  const add = (name, key, fields, opts = {}) => key && probes.push({ name, key, fields, opts });
  add('probe: Confluence contributors (Atlassian data only)', env.TWG_Q_CONFLUENCE_CONTRIBUTORS, NODE_FIELDS);
  add('probe: work items, no user fields', env.TWG_Q_WORK_ITEMS, '__typename ... on ExternalWorkItem { displayName externalId }');
  add('probe: work items, ids only', env.TWG_Q_WORK_ITEMS, '', { idsOnly: true });
  add('probe: work items, ids only, no params', env.TWG_Q_WORK_ITEMS, '', { idsOnly: true, noParams: true });
  const reports = [];
  for (const p of probes) {
    const report = { name: p.name, rows: 0, complete: false, error: null };
    try {
      const vars = p.opts.noParams ? { queryKey: p.key } : { queryKey: p.key, queryParams: {} };
      const res = await api.asUser().requestTeamworkGraph(customQueryFor(p.fields, p.opts), vars);
      const json = await res.json();
      if (json.errors?.length) report.error = json.errors.map((e) => [e.extensions?.code, e.message?.slice(0, 160)].filter(Boolean).join(': ')).join('; ');
      else {
        report.rows = json.data?.customQuery?.edges?.length ?? 0;
        report.complete = true;
      }
    } catch (err) {
      report.error = String(err?.message ?? err);
    }
    reports.push(report);
  }
  return reports;
}
