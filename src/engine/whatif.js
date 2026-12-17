import { LANES } from './constants.js';
import { toContributions } from './contributions.js';
import { coverageFromContributions } from './coverage.js';

/**
 * Pages whose only creator and editors are this person, runbooks first.
 */
export function soleEditorPages(dataset, personId) {
  const order = { runbook: 0, architecture: 1, onboarding: 2, reference: 3 };
  return (dataset.pages ?? [])
    .filter((p) => {
      const touched = new Set([p.createdBy, ...(p.editors ?? []).map((e) => e.personId)].filter(Boolean));
      return touched.size === 1 && touched.has(personId);
    })
    .sort((a, b) => (order[a.kind] ?? 9) - (order[b.kind] ?? 9) || a.title.localeCompare(b.title))
    .map((p) => ({ id: p.id, serviceId: p.serviceId, title: p.title, kind: p.kind, url: p.url }));
}

/**
 * Today's coverage without one person, at today's bar: "who could step in today, minus them".
 * Removing the most active person must not lower the bar for everyone else, or a lane could
 * look covered only because its expert is gone. So counts can only fall, never rise.
 */
export function withoutPerson(coverage, personId) {
  return {
    ...coverage,
    excluded: [...(coverage.excluded ?? []), personId],
    services: coverage.services.map((s) => {
      const lanes = {};
      for (const lane of LANES) {
        const l = s.lanes[lane];
        const understudies = l.understudies.filter((u) => u.personId !== personId);
        lanes[lane] = {
          ...l,
          count: understudies.length,
          practiceCount: understudies.filter((u) => u.practice).length,
          understudies,
          contributors: l.contributors.filter((c) => c.personId !== personId),
        };
      }
      const cov = Math.min(...LANES.map((l) => lanes[l].count));
      return { ...s, coverage: cov, weakestLanes: LANES.filter((l) => lanes[l].count === cov), lanes };
    }),
  };
}

/**
 * Redraws coverage without one person (FR-3).
 * `gaps` lists the lanes this absence pushes down to zero or one.
 * `holds` lists the lanes where the person currently counts as an understudy.
 */
export function simulateAbsence(dataset, personId, opts = {}) {
  const contributions = opts.contributions ?? toContributions(dataset);
  const before = coverageFromContributions(contributions, dataset.services, { now: opts.now, scoring: opts.scoring });
  const after = withoutPerson(before, personId);

  const gaps = [];
  const holds = [];
  before.services.forEach((sBefore, i) => {
    const sAfter = after.services[i];
    for (const lane of LANES) {
      const b = sBefore.lanes[lane];
      const a = sAfter.lanes[lane];
      if (b.understudies.some((u) => u.personId === personId)) {
        holds.push({ serviceId: sBefore.id, lane, count: b.count });
      }
      if (a.count < b.count && a.count <= 1) {
        gaps.push({ serviceId: sBefore.id, serviceName: sBefore.name, lane, before: b.count, after: a.count });
      }
    }
  });
  gaps.sort((x, y) => x.after - y.after || x.serviceId.localeCompare(y.serviceId) || LANES.indexOf(x.lane) - LANES.indexOf(y.lane));

  return {
    personId,
    before,
    after,
    gaps,
    holds,
    soleEditorPages: soleEditorPages(dataset, personId),
  };
}
