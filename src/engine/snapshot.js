import { LANES } from './constants.js';

/** Counts only: snapshots never store people or weights. */
export function toSnapshot(coverage) {
  const cells = {};
  for (const s of coverage.services) {
    cells[s.id] = { coverage: s.coverage };
    for (const lane of LANES) cells[s.id][lane] = s.lanes[lane].count;
  }
  return { computedAt: coverage.computedAt, cells };
}

/** FR-5: what changed since the last snapshot, one row per lane that moved. */
export function diffSnapshots(prev, next) {
  if (!prev) return [];
  const changes = [];
  for (const [serviceId, cell] of Object.entries(next.cells)) {
    const old = prev.cells[serviceId];
    if (!old) continue;
    for (const lane of LANES) {
      if (old[lane] !== cell[lane]) changes.push({ serviceId, lane, from: old[lane], to: cell[lane] });
    }
  }
  return changes;
}
