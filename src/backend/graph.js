import api from '@forge/api';

/**
 * Teamwork Graph reads.
 *
 * New apps cannot send raw Cypher: each query below is registered once against this app
 * (Query Builder > Saved queries, or POST /gateway/api/twg/cypher-queries) and run by key.
 * The keys live in Forge environment variables, so they work on every install:
 *
 *   forge variables set --environment production TWG_Q_PR_AUTHORS <queryKey>
 *
 * Calls always run as the current user (Forge cannot read the graph as the app), so these
 * are only called from resolvers and Rovo actions, never from scheduled or event triggers.
 *
 * Each query returns two node columns, u (a person) and x (an artifact).
 */
export const GRAPH_QUERIES = {
  PR_AUTHORS: {
    env: 'TWG_Q_PR_AUTHORS',
    lane: 'code',
    role: 'pr_authored',
    cypher: 'MATCH (u)-[:external_user_created_external_pull_request]->(x:ExternalPullRequest) RETURN u, x',
  },
  PR_AUTHORS_ATLASSIAN: {
    env: 'TWG_Q_PR_AUTHORS_ATLASSIAN',
    lane: 'code',
    role: 'pr_authored',
    cypher: 'MATCH (u:AtlassianUser)-[:atlassian_user_created_pull_requests]->(x:ExternalPullRequest) RETURN u, x',
  },
  PR_REVIEWERS: {
    env: 'TWG_Q_PR_REVIEWERS',
    lane: 'code',
    role: 'pr_reviewed',
    cypher: 'MATCH (u)-[:atlassian_user_reviewed_pull_requests]->(x:ExternalPullRequest) RETURN u, x',
  },
  DOC_CREATORS: {
    env: 'TWG_Q_DOC_CREATORS',
    lane: 'docs',
    role: 'page_created',
    cypher: 'MATCH (u)-[:atlassian_user_created_documents]->(x:ExternalDocument) RETURN u, x',
  },
  DOC_EDITORS: {
    env: 'TWG_Q_DOC_EDITORS',
    lane: 'docs',
    role: 'page_edited',
    cypher: 'MATCH (u)-[:atlassian_user_updated_documents]->(x:ExternalDocument) RETURN u, x',
  },
  CONFLUENCE_CONTRIBUTORS: {
    env: 'TWG_Q_CONFLUENCE_CONTRIBUTORS',
    lane: 'docs',
    role: 'page_edited',
    cypher: 'MATCH (u:AtlassianUser)-[:atlassian_user_contributed_to_confluence_page]->(x:ConfluencePage) RETURN u, x',
  },
  WORK_ITEM_ASSIGNEES: {
    env: 'TWG_Q_WORK_ITEM_ASSIGNEES',
    lane: 'incidents',
    role: 'incident_assigned',
    cypher: 'MATCH (u)-[:atlassian_user_assigned_work_items]->(x:ExternalWorkItem) RETURN u, x',
  },
};

const NODE_FIELDS = `
  __typename
  ... on ThirdPartyUser { externalId name email }
  ... on ExternalPullRequest { displayName title url createdAt lastUpdatedAt status thirdPartyId repositoryId }
  ... on ExternalDocument { displayName title url createdAt lastUpdatedAt externalId type }
  ... on ExternalWorkItem { displayName url createdAt lastUpdatedAt status subtype externalId }
  ... on ConfluencePage { title webUrl createdAt lastUpdatedAt }
`;

export const CUSTOM_QUERY = `
query UnderstudyCustomQuery($queryKey: String!, $queryParams: CypherRequestParams, $after: String) {
  customQuery(queryKey: $queryKey, queryParams: $queryParams, first: 25, after: $after) {
    edges {
      node {
        columns {
          key
          value {
            __typename
            ... on CypherQueryResultNode { id data { ${NODE_FIELDS} } }
          }
        }
      }
    }
    pageInfo { hasNextPage endCursor }
  }
}`;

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
  const accountId = accountIdFromAri(col.id);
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
    status: d.status ?? null,
  };
}

/**
 * Runs one saved query to the end (or until the budget runs out) and returns
 * [{ person, artifact }] rows plus what happened, for the data-sources panel.
 */
export async function runSavedQuery(q, { budgetMs = 8000, maxPages = 40 } = {}) {
  const started = Date.now();
  const rows = [];
  const report = { name: q.name, pages: 0, rows: 0, complete: false, error: null };
  let after = null;
  try {
    while (report.pages < maxPages && Date.now() - started < budgetMs) {
      const res = await api.asUser().requestTeamworkGraph(CUSTOM_QUERY, { queryKey: q.queryKey, queryParams: {}, after });
      const json = await res.json();
      if (json.errors?.length) {
        report.error = json.errors.map((e) => e.extensions?.code ?? e.message).join(', ');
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
        const person = readPerson(cols.u);
        const artifact = readArtifact(cols.x);
        if (person && artifact) rows.push({ person, artifact });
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
  report.rows = rows.length;
  return { rows, report };
}

/**
 * Runs every configured query (as the current user) and returns their rows by query name.
 * Total time is capped so a resolver call stays within Forge's limit.
 */
export async function readGraph({ only, totalBudgetMs = 20000 } = {}) {
  const queries = configuredQueries().filter((q) => !only || only.includes(q.name));
  const started = Date.now();
  const results = {};
  const reports = [];
  for (const q of queries) {
    const left = totalBudgetMs - (Date.now() - started);
    if (left < 1500) {
      reports.push({ name: q.name, skipped: true, error: 'Out of time; will continue on the next refresh' });
      continue;
    }
    const { rows, report } = await runSavedQuery(q, { budgetMs: Math.min(left, 8000) });
    results[q.name] = rows;
    reports.push(report);
  }
  return { results, reports, configured: queries.map((q) => q.name) };
}
