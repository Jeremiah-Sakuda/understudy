import { LANES } from './constants.js';
import { sureCount } from './coverage.js';

/** Counts only: snapshots never store people or weights. A lane with no data is null. */
export function toSnapshot(coverage) {
  const cells = {};
  for (const s of coverage.services) {
    cells[s.id] = { coverage: s.coverage };
    for (const lane of LANES) {
      const l = s.lanes[lane];
      cells[s.id][lane] = l.noData ? null : l.count;
      if (!l.noData && l.practiceCount) cells[s.id].practice = { ...cells[s.id].practice, [lane]: l.practiceCount };
    }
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
      // To or from "no data" isn't people gained or lost.
      if (old[lane] == null || cell[lane] == null) continue;
      const fromPractice = old.practice?.[lane] ?? 0;
      const toPractice = cell.practice?.[lane] ?? 0;
      if (old[lane] === cell[lane] && fromPractice === toPractice) continue;
      const row = { serviceId, lane, from: old[lane], to: cell[lane] };
      if (fromPractice || toPractice) Object.assign(row, { fromPractice, toPractice });
      changes.push(row);
    }
  }
  return changes;
}

/** How safe a changed lane was and is, without practice. */
export const sureChange = (c) => ({ from: sureCount(c.from, c.fromPractice), to: sureCount(c.to, c.toPractice) });

/**
 * Alerts: compare only the cells we trust, and carry the old baseline forward for the rest.
 * A lane whose last read was partial keeps ageing data; if its drop became the new baseline,
 * the real drop would never be reported once the lane reads in full again.
 * untrusted: a Set of lane names ('incidents') or cells ('ledger:incidents').
 */
export function trustedDiff(baseline, current, untrusted = new Set()) {
  const skip = (serviceId, lane) => untrusted.has(lane) || untrusted.has(`${serviceId}:${lane}`);
  const changes = diffSnapshots(baseline, current).filter((c) => !skip(c.serviceId, c.lane));
  if (!baseline) return { changes, nextBaseline: current };
  const cells = {};
  for (const [serviceId, cell] of Object.entries(current.cells)) {
    const old = baseline.cells[serviceId];
    cells[serviceId] = { ...cell };
    if (!old) continue;
    // A lane with no data now keeps its last known count, so a real drop still shows later.
    for (const lane of LANES) {
      if (!skip(serviceId, lane) && cell[lane] != null) continue;
      cells[serviceId][lane] = old[lane] ?? null;
      const { [lane]: _, ...practice } = cells[serviceId].practice ?? {};
      if (old.practice?.[lane]) practice[lane] = old.practice[lane];
      delete cells[serviceId].practice;
      if (Object.keys(practice).length) cells[serviceId].practice = practice;
    }
  }
  return { changes, nextBaseline: { ...current, cells } };
}

/**
 * How old the data behind the alerts is, in days: the oldest lane that has a source. A read in
 * which every query failed keeps old data in every lane and must not count as fresh.
 */
export function dataAgeDays(provenance = {}, syncedAt, now = Date.now()) {
  const times = ['code', 'incidents', 'docs']
    .filter((l) => provenance[l] && provenance[l] !== 'none')
    .map((l) => provenance.laneReadAt?.[l] ?? syncedAt)
    .filter(Boolean)
    .map((t) => Date.parse(t));
  const oldest = times.length ? Math.min(...times) : syncedAt ? Date.parse(syncedAt) : NaN;
  return Number.isNaN(oldest) ? Infinity : (now - oldest) / 86400000;
}

/**
 * The lanes and services whose data hasn't been read in full for more than maxDays. Each is
 * left out of alerts on its own, so one stuck source doesn't silence the rest.
 * A lane or service with a source but no full read yet counts as stale from the first night.
 */
export function staleParts(provenance = {}, syncedAt, now = Date.now(), maxDays = 1.5) {
  const out = [];
  const age = (t) => (t ? (now - Date.parse(t)) / 86400000 : Infinity);
  const hasTimes = Boolean(provenance.laneReadAt);
  for (const lane of ['code', 'incidents', 'docs']) {
    if (!provenance[lane] || provenance[lane] === 'none') continue;
    const t = hasTimes ? provenance.laneReadAt[lane] : syncedAt;
    const days = age(t);
    if (days > maxDays) out.push({ key: lane, lane, days, since: t ?? null });
  }
  for (const [cell, t] of Object.entries(provenance.cellReadAt ?? {})) {
    const days = age(t);
    if (days > maxDays) out.push({ key: cell, lane: cell.split(':')[1], serviceId: cell.split(':')[0], days, since: t ?? null });
  }
  return out;
}
