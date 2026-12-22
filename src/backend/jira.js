import api, { route } from '@forge/api';

async function ok(res, what) {
  if (res.ok) return res.status === 204 ? null : res.json();
  const text = await res.text().catch(() => '');
  throw new Error(`${what} failed (${res.status}): ${text.slice(0, 300)}`);
}

export async function isJiraAdmin() {
  const res = await api.asUser().requestJira(route`/rest/api/3/mypermissions?permissions=ADMINISTER`);
  const body = await ok(res, 'Permission check');
  return Boolean(body?.permissions?.ADMINISTER?.havePermission);
}

export async function listProjects() {
  const res = await api.asUser().requestJira(route`/rest/api/3/project/search?maxResults=100&orderBy=name&action=create`);
  const body = await ok(res, 'Project list');
  return (body.values ?? []).map((p) => ({ key: p.key, name: p.name }));
}

const issueTypeCache = new Map();

/** One lookup per space per invocation, however many items are created. */
function issueTypeFor(projectKey, { asApp = false } = {}) {
  const key = `${asApp ? 'app' : 'user'}:${projectKey}`;
  if (!issueTypeCache.has(key)) issueTypeCache.set(key, lookupIssueType(projectKey, asApp).catch((e) => (issueTypeCache.delete(key), Promise.reject(e))));
  return issueTypeCache.get(key);
}

async function lookupIssueType(projectKey, asApp) {
  const res = await (asApp ? api.asApp() : api.asUser()).requestJira(route`/rest/api/3/issue/createmeta/${projectKey}/issuetypes?maxResults=50`);
  const body = await ok(res, 'Issue types');
  const types = (body.issueTypes ?? body.values ?? []).filter((t) => !t.subtask);
  return types.find((t) => t.name === 'Task') ?? types[0] ?? null;
}

const paragraph = (text) => ({ type: 'paragraph', content: [{ type: 'text', text }] });

/** Creates one handover work item as the current user. */
export async function createHandoverIssue({ projectKey, summary, lines, labels, assigneeAccountId, dueDate }) {
  const type = await issueTypeFor(projectKey);
  if (!type) throw new Error(`Project ${projectKey} has no issue type that can hold a handover.`);
  const fields = {
    project: { key: projectKey },
    issuetype: { id: type.id },
    summary: summary.slice(0, 250),
    labels,
    description: { type: 'doc', version: 1, content: lines.map(paragraph) },
  };
  if (assigneeAccountId) fields.assignee = { accountId: assigneeAccountId };
  if (dueDate) fields.duedate = dueDate;
  const res = await api.asUser().requestJira(route`/rest/api/3/issue`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields }),
  });
  let body;
  const dropped = [];
  try {
    body = await ok(res, 'Create work item');
  } catch (err) {
    // Only when Jira rejects the assignee or due date (an unassignable person, a space without
    // a due date field): retry without those fields and say so. Any other error fails the item.
    const text = String(err.message ?? '');
    const fieldError = /\(400\)/.test(text) && /assignee|duedate/i.test(text);
    if (!fieldError || (!assigneeAccountId && !dueDate)) throw err;
    if (fields.assignee && /assignee/i.test(text)) dropped.push('assignee');
    if (fields.duedate && /duedate/i.test(text)) dropped.push('due date');
    if (!dropped.length) throw err;
    if (dropped.includes('assignee')) delete fields.assignee;
    if (dropped.includes('due date')) delete fields.duedate;
    const retry = await api.asUser().requestJira(route`/rest/api/3/issue`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields }),
    });
    body = await ok(retry, 'Create work item');
  }
  // Marks the item so the issue panel shows only on handover items (displayConditions).
  const marked = await api
    .asUser()
    .requestJira(route`/rest/api/3/issue/${body.id}/properties/understudy.handover`, {
      method: 'PUT',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(true),
    })
    .catch(() => null);
  if (!marked?.ok) console.warn(`Could not mark ${body.key} as a handover item; its Understudy panel will not show.`);
  return { id: String(body.id), key: body.key, dropped };
}

/**
 * As the app from the issue-event trigger (no user there), or as the user when the page
 * re-checks open items, which also covers projects the app user cannot browse.
 */
export async function getIssueResolution(issueId, { asUser = false } = {}) {
  const requester = asUser ? api.asUser() : api.asApp();
  const res = await requester.requestJira(route`/rest/api/3/issue/${issueId}?fields=status,resolutiondate`);
  // 404 can mean deleted or just hidden from this account, so callers must not read it as deleted.
  if (res.status === 404 || res.status === 403) return { exists: false };
  const body = await ok(res, 'Read work item');
  const f = body.fields ?? {};
  const done = f.status?.statusCategory?.key === 'done';
  return { exists: true, done, resolvedAt: done ? new Date(f.resolutiondate ?? Date.now()).toISOString() : null };
}

/**
 * Live mode incidents: one JQL per service, as the current user. capped is true when the cap
 * cut the results short, so the caller can treat that service as a partial read.
 */
export async function searchIncidents(jql, { maxIssues = 300 } = {}) {
  const issues = [];
  let nextPageToken;
  let more = false;
  while (issues.length < maxIssues) {
    const res = await api.asUser().requestJira(route`/rest/api/3/search/jql`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jql,
        fields: ['summary', 'assignee', 'created', 'resolutiondate', 'status', 'labels'],
        maxResults: 100,
        ...(nextPageToken ? { nextPageToken } : {}),
      }),
    });
    const body = await ok(res, 'Incident search');
    issues.push(...(body.issues ?? []));
    more = Boolean(body.nextPageToken) && !body.isLast;
    if (!more) break;
    nextPageToken = body.nextPageToken;
  }
  return { issues, capped: more };
}

export async function lookupUsers(accountIds) {
  const out = new Map();
  for (let i = 0; i < accountIds.length; i += 50) {
    // route encodes interpolated strings, but takes a URLSearchParams as a whole query string.
    const params = new URLSearchParams({ maxResults: '50' });
    for (const id of accountIds.slice(i, i + 50)) params.append('accountId', id);
    const res = await api.asUser().requestJira(route`/rest/api/3/user/bulk?${params}`);
    if (!res.ok) continue;
    const body = await res.json();
    for (const u of body.values ?? []) out.set(u.accountId, u.displayName);
  }
  return out;
}

const adf = (lines) => ({ type: 'doc', version: 1, content: lines.map(paragraph) });

/** As the app (nightly, no user): the one "coverage watch" work item that collects alerts. */
export async function createWatchIssue(projectKey, { asUser = false } = {}) {
  const type = await issueTypeFor(projectKey, { asApp: !asUser }).catch(() => null);
  const create = async (typeId) =>
    (asUser ? api.asUser() : api.asApp()).requestJira(route`/rest/api/3/issue`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fields: {
          project: { key: projectKey },
          ...(typeId ? { issuetype: { id: typeId } } : { issuetype: { name: 'Task' } }),
          summary: 'Understudy coverage watch',
          labels: ['understudy', 'understudy-watch'],
          description: adf([
            'Understudy adds a comment here when a service lane drops to one person or nobody who could step in.',
            'Watch this work item to get those alerts. Open Understudy in Jira to plan a handover.',
          ]),
        },
      }),
    });
  const body = await ok(await create(type?.id), 'Create coverage watch');
  return body.key;
}

export async function addComment(issueKey, lines) {
  const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ body: adf(lines) }),
  });
  if (res.status === 404) return false;
  await ok(res, 'Add comment');
  return true;
}
