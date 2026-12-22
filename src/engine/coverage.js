import { DAY_MS, DEFAULT_SCORING, LANES } from './constants.js';
import { toContributions } from './contributions.js';

/**
 * w(p,s,L) = sum over p's contributions c in lane L of service s of exp(-age_c / tau)
 * u(s,L)   = |{ p : w(p,s,L) >= max(floor, relativeShare * max_q w(q,s,L)) }|
 * coverage(s) = min over lanes of u(s,L)
 *
 * Practice credit (a closed handover with no real work after it) decays with
 * practiceTauDays instead of tauDays. An understudy who only qualifies because of
 * practice credit is flagged `practice: true`, and the lane reports `practiceCount`.
 * Practice adds at most practiceCap weight per person and lane, so it can't be farmed.
 */
export function decayWeight(ageDays, tauDays = DEFAULT_SCORING.tauDays) {
  return Math.exp(-Math.max(0, ageDays) / tauDays);
}

/**
 * How safe a lane is, as opposed to how many people count in it: people who are there only through
 * practice never lift a lane to "shared". 0 is nobody, 1 is one person (or practice only), 2+ is held.
 */
export function sureCount(count, practiceCount = 0) {
  return count <= 0 ? 0 : Math.max(1, count - practiceCount);
}

/**
 * The weakest lanes of one service, judged without practice. Lanes with no data on the whole site are left out: having
 * nothing to count isn't the same as nobody being able to step in.
 */
export function weakest(lanes) {
  const known = LANES.filter((l) => !lanes[l].noData);
  const counted = known.length ? known : LANES;
  const sure = (l) => sureCount(lanes[l].count, lanes[l].practiceCount);
  const coverage = Math.min(...counted.map(sure));
  return { coverage, weakestLanes: counted.filter((l) => sure(l) === coverage), noData: !known.length };
}

/**
 * @param {object[]} contributions from toContributions
 * @param {object[]} services dataset.services
 * @param {{ now?: number, exclude?: string[], scoring?: object, noDataLanes?: string[] }} opts
 *   noDataLanes: lanes the last read found nothing for, on the whole site
 */
export function coverageFromContributions(contributions, services, opts = {}) {
  const now = opts.now ?? Date.now();
  const scoring = { ...DEFAULT_SCORING, ...(opts.scoring ?? {}) };
  const exclude = new Set(opts.exclude ?? []);

  // service -> lane -> person -> { weight, practice }
  const weights = new Map();
  for (const s of services) {
    weights.set(s.id, Object.fromEntries(LANES.map((l) => [l, new Map()])));
  }

  for (const c of contributions) {
    if (exclude.has(c.personId)) continue;
    if (c.t > now) continue; // future-dated rows never count
    const lanes = weights.get(c.serviceId);
    if (!lanes) continue; // unmapped service
    const byPerson = lanes[c.lane];
    if (!byPerson) continue;
    const tau = c.practice ? scoring.practiceTauDays : scoring.tauDays;
    const w = decayWeight((now - c.t) / DAY_MS, tau);
    const prev = byPerson.get(c.personId) ?? { weight: 0, practice: 0 };
    byPerson.set(c.personId, { weight: prev.weight + w, practice: prev.practice + (c.practice ? w : 0) });
  }

  // Handover practice alone is enough to make a lane countable.
  const hasWork = new Set(contributions.map((c) => c.lane));
  const noData = new Set((opts.noDataLanes ?? []).filter((l) => !hasWork.has(l)));

  const result = services.map((s) => {
    const lanes = {};
    for (const lane of LANES) {
      const byPerson = weights.get(s.id)[lane];
      const contributors = [...byPerson.entries()]
        .map(([personId, { weight, practice }]) => {
          const capped = Math.min(practice, scoring.practiceCap);
          return { personId, weight: weight - practice + capped, practiceWeight: capped };
        })
        .sort((a, b) => b.weight - a.weight || a.personId.localeCompare(b.personId));
      const leaderWeight = contributors[0]?.weight ?? 0;
      const threshold = Math.max(scoring.floor, scoring.relativeShare * leaderWeight);
      const understudies = contributors
        .filter((c) => c.weight >= threshold)
        .map((c) => ({ ...c, practice: c.weight - c.practiceWeight < threshold }));
      lanes[lane] = {
        count: understudies.length,
        practiceCount: understudies.filter((u) => u.practice).length,
        threshold,
        leaderWeight,
        understudies,
        contributors,
        ...(noData.has(lane) ? { noData: true } : {}),
      };
    }
    return { id: s.id, name: s.name, ...weakest(lanes), lanes };
  });

  return { computedAt: new Date(now).toISOString(), scoring, excluded: [...exclude], services: result };
}

export function computeCoverage(dataset, opts = {}) {
  return coverageFromContributions(toContributions(dataset), dataset.services, { noDataLanes: dataset.noDataLanes, ...opts });
}

/** 'none' at zero understudies, 'single' at one, 'held' at two or more. */
export function coverageState(count) {
  if (count <= 0) return 'none';
  if (count === 1) return 'single';
  return 'held';
}

export function laneOf(coverage, serviceId, lane) {
  return coverage.services.find((s) => s.id === serviceId)?.lanes[lane];
}
