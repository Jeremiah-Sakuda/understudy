/**
 * Turns a normalized dataset into contributions the scorer can weigh.
 *
 * Every data source (the sample company, Teamwork Graph reads, the REST fallback)
 * is normalized to the same dataset shape first:
 *
 *   {
 *     asOf, people[], services[],
 *     pullRequests[]: { id, serviceId, title, url, author, createdAt, reviewers: [{ personId, at }] }
 *     incidents[]:    { id, key, serviceId, title, url, assignee, openedAt, resolver, resolvedAt, pirAuthor, pirAt }
 *     pages[]:        { id, serviceId, title, kind, url, createdBy, createdAt, editors: [{ personId, at }] }
 *     handovers[]:    { id, issueKey, serviceId, lane, personId, summary, closedAt }   (closed only count)
 *   }
 *
 * A person gets at most one contribution per artifact and lane, dated at their latest
 * touch, so a page edited ten times by one person counts once. This keeps the score
 * stable whether a source reports every edit or only "contributed to".
 */

const KIND_LABELS = {
  pr_authored: 'Authored',
  pr_reviewed: 'Reviewed',
  incident_assigned: 'Assigned',
  incident_resolved: 'Resolved',
  pir_authored: 'Wrote the review',
  page_created: 'Created',
  page_edited: 'Edited',
  handover_closed: 'Handover done',
};

export function kindLabel(kind) {
  return KIND_LABELS[kind] ?? kind;
}

export function toContributions(dataset) {
  const byKey = new Map();

  const add = (personId, serviceId, lane, at, kind, ref) => {
    if (!personId || !serviceId || !at) return;
    const t = Date.parse(at);
    if (Number.isNaN(t)) return;
    const key = `${personId}|${lane}|${ref.type}|${ref.id}`;
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, { personId, serviceId, lane, t, at, kinds: [kind], ref });
      return;
    }
    if (!prev.kinds.includes(kind)) prev.kinds.push(kind);
    if (t > prev.t) {
      prev.t = t;
      prev.at = at;
    }
  };

  for (const pr of dataset.pullRequests ?? []) {
    const ref = { type: 'pullRequest', id: pr.id, title: pr.title, url: pr.url };
    add(pr.author, pr.serviceId, 'code', pr.createdAt, 'pr_authored', ref);
    for (const r of pr.reviewers ?? []) add(r.personId, pr.serviceId, 'code', r.at, 'pr_reviewed', ref);
  }

  for (const inc of dataset.incidents ?? []) {
    const ref = { type: 'incident', id: inc.id, title: inc.key ? `${inc.key} ${inc.title}` : inc.title, url: inc.url };
    add(inc.assignee, inc.serviceId, 'incidents', inc.openedAt, 'incident_assigned', ref);
    add(inc.resolver, inc.serviceId, 'incidents', inc.resolvedAt, 'incident_resolved', ref);
    add(inc.pirAuthor, inc.serviceId, 'incidents', inc.pirAt, 'pir_authored', ref);
  }

  for (const page of dataset.pages ?? []) {
    const ref = { type: 'page', id: page.id, title: page.title, url: page.url };
    add(page.createdBy, page.serviceId, 'docs', page.createdAt, 'page_created', ref);
    for (const e of page.editors ?? []) add(e.personId, page.serviceId, 'docs', e.at, 'page_edited', ref);
  }

  for (const h of dataset.handovers ?? []) {
    if (!h.closedAt) continue;
    const ref = { type: 'handover', id: h.id, title: h.issueKey ? `${h.issueKey} ${h.summary}` : h.summary, url: h.url };
    add(h.personId, h.serviceId, h.lane, h.closedAt, 'handover_closed', ref);
  }

  return [...byKey.values()];
}
