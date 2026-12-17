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
 * Redraws coverage without one person (FR-3).
 * `gaps` lists the lanes this absence pushes down to zero or one.
 * `holds` lists the lanes where the person currently counts as an understudy.
 */
export function simulateAbsence(dataset, personId, opts = {}) {
  const contributions = opts.contributions ?? toContributions(dataset);
  const base = { now: opts.now, scoring: opts.scoring };
  const before = coverageFromContributions(contributions, dataset.services, base);
  const after = coverageFromContributions(contributions, dataset.services, { ...base, exclude: [personId] });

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
