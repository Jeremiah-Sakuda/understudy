import { LANES } from './constants.js';
import { toContributions } from './contributions.js';
import { coverageFromContributions, sureCount, weakest } from './coverage.js';

const asSet = (ids) => new Set([].concat(ids ?? []).filter(Boolean));

/**
 * Pages that only the absent people have created or edited, runbooks first.
 * One id or several (several people away at once).
 */
export function soleEditorPages(dataset, personIds) {
  const away = asSet(personIds);
  const order = { runbook: 0, architecture: 1, onboarding: 2, reference: 3 };
  return (dataset.pages ?? [])
    .filter((p) => {
      const touched = [...new Set([p.createdBy, ...(p.editors ?? []).map((e) => e.personId)].filter(Boolean))];
      return touched.length > 0 && touched.every((id) => away.has(id));
    })
    .sort((a, b) => (order[a.kind] ?? 9) - (order[b.kind] ?? 9) || a.title.localeCompare(b.title))
    .map((p) => ({ id: p.id, serviceId: p.serviceId, title: p.title, kind: p.kind, url: p.url }));
}

/**
 * Today's coverage without one person, at today's bar: "who could step in today, minus them".
 * Removing the most active person must not lower the bar for everyone else, or a lane could
 * look covered only because its expert is gone. So counts can only fall, never rise.
 */
export function withoutPerson(coverage, personIds) {
  const away = asSet(personIds);
  return {
    ...coverage,
    excluded: [...(coverage.excluded ?? []), ...away],
    services: coverage.services.map((s) => {
      const lanes = {};
      for (const lane of LANES) {
        const l = s.lanes[lane];
        const understudies = l.understudies.filter((u) => !away.has(u.personId));
        lanes[lane] = {
          ...l,
          count: understudies.length,
          practiceCount: understudies.filter((u) => u.practice).length,
          understudies,
          contributors: l.contributors.filter((c) => !away.has(c.personId)),
        };
      }
      return { ...s, ...weakest(lanes), lanes };
    }),
  };
}

/**
 * Redraws coverage without one person (FR-3).
 * `gaps` lists the lanes this absence pushes down to zero or one.
 * `holds` lists the lanes where the person currently counts as an understudy.
 */
export function simulateAbsence(dataset, personIds, opts = {}) {
  const away = asSet(personIds);
  const personId = [...away].length === 1 ? [...away][0] : [...away];
  const contributions = opts.contributions ?? toContributions(dataset);
  const before = coverageFromContributions(contributions, dataset.services, { now: opts.now, scoring: opts.scoring, noDataLanes: dataset.noDataLanes });
  const after = withoutPerson(before, [...away]);

  const gaps = [];
  const holds = [];
  before.services.forEach((sBefore, i) => {
    const sAfter = after.services[i];
    for (const lane of LANES) {
      const b = sBefore.lanes[lane];
      const a = sAfter.lanes[lane];
      if (b.understudies.some((u) => away.has(u.personId))) {
        holds.push({ serviceId: sBefore.id, lane, count: b.count });
      }
      // Someone there only through practice doesn't make the lane safe while its expert is away.
      if (a.count < b.count && sureCount(a.count, a.practiceCount) <= 1) {
        const gap = { serviceId: sBefore.id, serviceName: sBefore.name, lane, before: b.count, after: a.count };
        if (b.practiceCount) gap.beforePractice = b.practiceCount;
        if (a.practiceCount) gap.afterPractice = a.practiceCount;
        gaps.push(gap);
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
    soleEditorPages: soleEditorPages(dataset, [...away]),
  };
}
