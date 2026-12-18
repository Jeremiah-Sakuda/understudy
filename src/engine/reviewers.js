import { LANES } from './constants.js';
import { computeCoverage } from './coverage.js';

/**
 * Who should review the next pull request to a service so that coverage grows:
 * one person who knows the code well, plus one "learner" who is closest to becoming a backup.
 * The learner's progress assumes each review is one fresh contribution (weight about 1).
 */
export function suggestReviewers(dataset, serviceId, { now, scoring, exclude = [] } = {}) {
  const coverage = computeCoverage(dataset, { now, scoring });
  const service = coverage.services.find((s) => s.id === serviceId);
  if (!service) return null;
  const lane = service.lanes.code;
  const skip = new Set(exclude);
  const nameOf = (id) => dataset.people.find((p) => p.id === id)?.name ?? id;
  const weightIn = (l, id) => service.lanes[l].contributors.find((c) => c.personId === id)?.weight ?? 0;

  // One expert, chosen to spread the load: the qualified person with the least recent work across
  // the whole service, so the person the service already leans on (often for incidents) isn't asked.
  const available = lane.understudies.filter((u) => !skip.has(u.personId));
  const load = (id) => LANES.reduce((n, l) => n + weightIn(l, id), 0);
  const experts = [...available]
    .sort((a, b) => load(a.personId) - load(b.personId) || a.personId.localeCompare(b.personId))
    .slice(0, 1)
    .map((u) => ({ personId: u.personId, name: nameOf(u.personId) }));
  const understudyIds = new Set(lane.understudies.map((u) => u.personId));
  const learner = dataset.people
    .filter((p) => !understudyIds.has(p.id) && !skip.has(p.id) && p.canCover !== false)
    .map((p) => {
      const inLane = weightIn('code', p.id);
      const nearby = LANES.filter((l) => l !== 'code').reduce((n, l) => n + weightIn(l, p.id), 0);
      return { p, inLane, nearby, score: inLane + 0.25 * nearby };
    })
    .sort((a, b) => b.score - a.score || a.p.name.localeCompare(b.p.name))[0];

  return {
    serviceId,
    serviceName: service.name,
    count: lane.count,
    available: available.length,
    experts,
    learner: learner
      ? {
          personId: learner.p.id,
          name: learner.p.name,
          noExposure: learner.inLane === 0 && learner.nearby === 0,
          reviewsToQualify: Math.max(1, Math.ceil(lane.threshold - learner.inLane)),
        }
      : null,
  };
}
