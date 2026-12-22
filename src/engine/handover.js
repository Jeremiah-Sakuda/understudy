import { LANES } from './constants.js';
import { toContributions } from './contributions.js';
import { coverageFromContributions } from './coverage.js';
import { evidenceFor } from './evidence.js';
import { simulateAbsence } from './whatif.js';

const PAGE_PRIORITY = { runbook: 0, architecture: 1, onboarding: 2, reference: 3 };

function personName(dataset, id) {
  return dataset.people.find((p) => p.id === id)?.name ?? id;
}

function weightIn(coverageService, lane, personId) {
  return coverageService.lanes[lane].contributors.find((c) => c.personId === personId)?.weight ?? 0;
}

function pickPage(dataset, serviceId, solePages) {
  const sole = solePages.filter((p) => p.serviceId === serviceId);
  if (sole.length) return sole[0];
  const pages = (dataset.pages ?? []).filter((p) => p.serviceId === serviceId);
  pages.sort((a, b) => (PAGE_PRIORITY[a.kind] ?? 9) - (PAGE_PRIORITY[b.kind] ?? 9));
  return pages[0] ?? null;
}

function describeTask({ dataset, gap, mentorName, contributions, now, solePages }) {
  const svc = gap.serviceName;
  const withMentor = mentorName ? ` with ${mentorName}` : '';
  if (gap.lane === 'incidents') {
    const recent = evidenceFor(dataset, gap.serviceId, 'incidents', { now, limit: 3, contributions })
      .filter((e) => e.type === 'incident')
      .map((e) => e.title);
    return {
      kind: 'shadow-incident',
      title: `Shadow the next ${svc} incident`,
      detail:
        `Join the response to the next ${svc} incident${withMentor}, then co-write its post-incident review.` +
        (recent.length ? ` Before then, read the reviews for: ${recent.join('; ')}.` : ''),
    };
  }
  if (gap.lane === 'code') {
    const repo = dataset.services.find((s) => s.id === gap.serviceId)?.repos?.[0] ?? svc;
    return {
      kind: 'pair-review',
      title: `Pair-review the next ${svc} pull requests`,
      detail: `Review the next two pull requests to ${repo}${withMentor}, and author one small change end to end.`,
    };
  }
  const page = pickPage(dataset, gap.serviceId, solePages);
  if (!page) {
    return {
      kind: 'write-runbook',
      title: `Write the ${svc} runbook`,
      detail: `Draft a runbook for ${svc}${withMentor}: how to deploy, roll back, and handle the three most common alerts.`,
    };
  }
  return {
    kind: 'co-edit-page',
    title: `Co-edit the ${page.title}`,
    detail: `Walk through "${page.title}"${withMentor}, fix anything out of date, and add what you had to ask about.`,
    pageId: page.id,
    pageUrl: page.url,
  };
}

/**
 * FR-4: one proposed task and candidate per gap.
 *
 * With absentPersonId, gaps are the lanes that person's absence pushes to zero or one.
 * Without it, gaps are the lanes already at zero or one.
 * Gaps with an open handover item are returned with pendingIssueKey instead of a new task.
 */
export function planHandovers(dataset, opts = {}) {
  const now = opts.now ?? Date.now();
  const maxPerCandidate = opts.maxPerCandidate ?? 2;
  // One person or several away at once.
  const absentIds = [].concat(opts.absentPersonId ?? []).filter(Boolean);
  const absentSet = new Set(absentIds);
  const absent = absentIds.length ? absentIds : null;
  const contributions = opts.contributions ?? toContributions(dataset);

  let before;
  let after;
  let gaps;
  let solePages = [];
  if (absent) {
    const sim = simulateAbsence(dataset, absent, { now, scoring: opts.scoring, contributions });
    ({ before, after, gaps } = sim);
    solePages = sim.soleEditorPages;
  } else {
    before = after = coverageFromContributions(contributions, dataset.services, { now, scoring: opts.scoring, noDataLanes: dataset.noDataLanes });
    gaps = [];
    for (const s of after.services) {
      for (const lane of LANES) {
        if (s.lanes[lane].noData) continue; // nothing was read here, so it isn't a known gap
        // A lane whose second person is still in practice isn't planned again: its handover is under way.
        const count = s.lanes[lane].count;
        if (count <= 1) gaps.push({ serviceId: s.id, serviceName: s.name, lane, before: count, after: count });
      }
    }
    gaps.sort((x, y) => x.after - y.after || x.serviceId.localeCompare(y.serviceId));
  }

  const openHandovers = (dataset.handovers ?? []).filter((h) => !h.closedAt);
  const eligible = dataset.people.filter((p) => !absentSet.has(p.id) && p.canCover !== false);
  const load = new Map();

  return gaps.map((gap) => {
    const sAfter = after.services.find((s) => s.id === gap.serviceId);
    const sBefore = before.services.find((s) => s.id === gap.serviceId);
    const laneAfter = sAfter.lanes[gap.lane];
    const understudyIds = new Set(laneAfter.understudies.map((u) => u.personId));

    const pending = openHandovers.find((h) => h.serviceId === gap.serviceId && h.lane === gap.lane);

    // Mentor: whoever is leaving and held this lane (they hand over before they go), else a current understudy.
    const leavingHolder = sBefore.lanes[gap.lane].understudies.find((u) => absentSet.has(u.personId))?.personId ?? null;
    const mentorId = leavingHolder ?? laneAfter.understudies[0]?.personId ?? sBefore.lanes[gap.lane].understudies[0]?.personId ?? null;

    const scored = eligible
      .filter((p) => !understudyIds.has(p.id))
      .map((p) => {
        const inLane = weightIn(sAfter, gap.lane, p.id);
        const nearby = LANES.filter((l) => l !== gap.lane).reduce((sum, l) => sum + weightIn(sAfter, l, p.id), 0);
        const assigned = load.get(p.id) ?? 0;
        const score = inLane + 0.25 * nearby - 0.75 * assigned - (assigned >= maxPerCandidate ? 100 : 0);
        return { person: p, inLane, nearby, score };
      })
      .sort((a, b) => b.score - a.score || a.person.name.localeCompare(b.person.name));

    const pick = pending ? scored.find((s) => s.person.id === pending.personId) ?? scored[0] : scored[0];
    if (pick && !pending) load.set(pick.person.id, (load.get(pick.person.id) ?? 0) + 1);

    const mentorName = mentorId ? personName(dataset, mentorId) : null;
    // Payoff if the task is done: one fresh practice contribution (weight 1) for the candidate,
    // judged against today's bar for this lane.
    const reaches = Boolean(pick) && pick.inLane + 1 >= laneAfter.threshold;
    return {
      id: `${gap.serviceId}:${gap.lane}`,
      serviceId: gap.serviceId,
      serviceName: gap.serviceName,
      lane: gap.lane,
      before: gap.before,
      after: gap.after,
      task: describeTask({ dataset, gap, mentorName, contributions, now, solePages }),
      // noExposure: nobody eligible has touched this service, so the pick is only a default
      // (alphabetical among the least loaded). The UI says so and invites a choice.
      candidate: pick ? { personId: pick.person.id, name: pick.person.name, noExposure: pick.inLane === 0 && pick.nearby === 0 } : null,
      mentor: mentorId ? { personId: mentorId, name: mentorName } : null,
      pendingIssueKey: pending?.issueKey ?? null,
      afterPractice: laneAfter.practiceCount,
      projected: reaches ? gap.after + 1 : gap.after,
      progress: pick ? Math.min(1, Math.round(((pick.inLane + 1) / laneAfter.threshold) * 100) / 100) : 0,
    };
  });
}
