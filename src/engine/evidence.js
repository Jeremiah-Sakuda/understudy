import { toContributions, kindLabel } from './contributions.js';

/**
 * The work behind one cell of the map: each PR, incident, page or handover in that
 * service and lane, newest first, with who touched it and how.
 * Returns artifacts, never per-person weights (FR-7: no leaderboard on the map).
 */
export function evidenceFor(dataset, serviceId, lane, { now = Date.now(), exclude = [], limit = 50, contributions } = {}) {
  const excluded = new Set(exclude);
  const rows = (contributions ?? toContributions(dataset)).filter(
    (c) => c.serviceId === serviceId && c.lane === lane && !excluded.has(c.personId) && c.t <= now,
  );

  const byArtifact = new Map();
  for (const c of rows) {
    const key = `${c.ref.type}|${c.ref.id}`;
    let item = byArtifact.get(key);
    if (!item) {
      item = { ...c.ref, latestAt: c.at, latestT: c.t, people: [] };
      byArtifact.set(key, item);
    }
    if (c.t > item.latestT) {
      item.latestT = c.t;
      item.latestAt = c.at;
    }
    item.people.push({ personId: c.personId, roles: c.practice ? ['Handover done (practice)'] : c.kinds.map(kindLabel), at: c.at });
  }

  return [...byArtifact.values()]
    .sort((a, b) => b.latestT - a.latestT)
    .slice(0, limit)
    .map(({ latestT, ...rest }) => rest);
}
