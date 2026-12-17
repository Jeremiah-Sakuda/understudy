/**
 * Shifts every timestamp in a dataset so that dataset.asOf lands on `anchorMs`.
 *
 * The sample company is generated as of a fixed day. Rebasing it to "now" on every
 * read keeps its four stories intact however long after install a judge opens it;
 * only handover items, which carry real timestamps, age normally.
 */
export function rebaseDataset(dataset, anchorMs) {
  const delta = anchorMs - Date.parse(dataset.asOf);
  const shift = (iso) => (iso ? new Date(Date.parse(iso) + delta).toISOString() : iso);

  return {
    ...dataset,
    asOf: shift(dataset.asOf),
    pullRequests: (dataset.pullRequests ?? []).map((pr) => ({
      ...pr,
      createdAt: shift(pr.createdAt),
      reviewers: (pr.reviewers ?? []).map((r) => ({ ...r, at: shift(r.at) })),
    })),
    incidents: (dataset.incidents ?? []).map((i) => ({
      ...i,
      openedAt: shift(i.openedAt),
      resolvedAt: shift(i.resolvedAt),
      pirAt: shift(i.pirAt),
    })),
    pages: (dataset.pages ?? []).map((p) => ({
      ...p,
      createdAt: shift(p.createdAt),
      editors: (p.editors ?? []).map((e) => ({ ...e, at: shift(e.at) })),
    })),
  };
}
