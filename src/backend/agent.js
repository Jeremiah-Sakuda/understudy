import { LANES, LANE_LABELS, computeCoverage, planHandovers, simulateAbsence, suggestReviewers, sureCount } from '../engine/index.js';
import { loadDataset } from './data.js';
import { addAudit, getSettings } from './db.js';
import { createHandovers, planCode } from './service.js';

/**
 * Rovo actions (FR-10). Same engine and data as the page; answers in plain sentences the
 * agent can quote. Names appear only for who could step in, never with scores.
 */

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export function findService(dataset, query) {
  const q = norm(query);
  if (!q) return null;
  return (
    dataset.services.find((s) => norm(s.id) === q || norm(s.name) === q) ??
    dataset.services.find((s) => norm(s.id).includes(q) || q.includes(norm(s.id))) ??
    null
  );
}

export function findPerson(dataset, query) {
  const q = norm(query);
  if (!q) return null;
  const people = dataset.people;
  return (
    people.find((p) => norm(p.name) === q || norm(p.id) === q) ??
    people.find((p) => norm(p.name).split(' ')[0] === q) ??
    people.find((p) => norm(p.name).includes(q)) ??
    null
  );
}

/** "Maya", "Maya and Ben", "Maya, Ben, Diego" -> people; { missing } names any that don't match. */
export function findPeople(dataset, query) {
  const parts = String(query ?? '')
    .split(/,|&|\band\b/i)
    .map((x) => x.trim())
    .filter(Boolean);
  const people = [];
  for (const part of parts) {
    const p = findPerson(dataset, part);
    if (!p) return { missing: part };
    if (!people.includes(p)) people.push(p);
  }
  return { people };
}

const nameOf = (dataset, id) => dataset.people.find((p) => p.id === id)?.name ?? 'someone';
const list = (names) => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

// Incidents first, then code, then docs: the same order as the page's headline.
const LANE_URGENCY = ['incidents', 'code', 'docs'];

/** With no service named: every service whose weakest lane rests on one person or nobody. */
export function describeAllCoverage(dataset, { now } = {}) {
  const cov = computeCoverage(dataset, { now });
  const thin = [];
  for (const svc of cov.services) {
    for (const lane of LANE_URGENCY) {
      if (svc.lanes[lane].noData) continue;
      const { count, practiceCount } = svc.lanes[lane];
      const n = sureCount(count, practiceCount);
      if (n <= 1) thin.push({ name: dataset.services.find((x) => x.id === svc.id)?.name ?? svc.id, lane, n, count, practice: practiceCount });
    }
  }
  const blank = LANE_URGENCY.filter((l) => cov.services.some((s) => s.lanes[l].noData)).map((l) => LANE_LABELS[l].toLowerCase());
  if (blank.length === LANES.length) return 'No code, incidents or docs have been read for these services yet, so I can\'t say who could step in. Open Understudy and choose Read latest data, or check the service map.';
  const blankNote = blank.length ? `No data for ${blank.join(' or ')} was found on this site, so I can't say who could step in there.` : '';
  if (!thin.length && blankNote) return `Every lane with data has at least two people who could step in. ${blankNote}`;
  if (!thin.length) return `Every lane of all ${cov.services.length} services has at least two people who could step in.`;
  thin.sort((a, b) => a.n - b.n || LANE_URGENCY.indexOf(a.lane) - LANE_URGENCY.indexOf(b.lane));
  const services = new Set(thin.map((t) => t.name));
  const lines = thin.map((t) => `${t.name} ${LANE_LABELS[t.lane].toLowerCase()}: ${t.n === 0 ? 'nobody could step in' : t.count === t.practice ? `only ${t.practice} in practice, with no real work there yet` : `only one person could step in${t.practice ? `, plus ${t.practice} in practice` : ''}`}.`);
  return [
    `${services.size} of ${cov.services.length} services rest on one person or nobody in at least one lane, riskiest first:`,
    ...lines,
    ...(blankNote ? [blankNote] : []),
    'Ask about one service to see who could step in there, or ask for a handover to close these gaps.',
  ].join('\n');
}

export function describeServiceCoverage(dataset, serviceQuery, { now, named = true } = {}) {
  if (!norm(serviceQuery)) return describeAllCoverage(dataset, { now });
  const svc = findService(dataset, serviceQuery);
  if (!svc) return `I could not find a service called "${serviceQuery}". Services I know: ${dataset.services.map((s) => s.name).join(', ')}.`;
  const cov = computeCoverage(dataset, { now }).services.find((s) => s.id === svc.id);
  const lines = LANES.map((lane) => {
    const l = cov.lanes[lane];
    if (l.noData) return `${LANE_LABELS[lane]}: no data was found on this site, so I can't say who could step in.`;
    const names = l.understudies.map((u) => nameOf(dataset, u.personId));
    if (!names.length) return `${LANE_LABELS[lane]}: nobody has recent enough work here to step in.`;
    const practice = l.understudies.filter((u) => u.practice).length;
    const note = practice ? ` ${practice} of them only through handover practice so far.` : '';
    const who = named ? ` (${list(names)})` : '';
    return `${LANE_LABELS[lane]}: ${names.length} ${names.length === 1 ? 'person' : 'people'} could step in${who}.${note}`;
  });
  if (cov.noData) return [`No data has been read for ${svc.name} yet.`, ...lines].join('\n');
  const weakest = cov.weakestLanes.map((l) => LANE_LABELS[l].toLowerCase()).join(' and ');
  const held = cov.coverage === 0 ? 'nobody could step in' : cov.coverage === 1 ? 'only one person could step in' : `${cov.coverage} people could step in`;
  const lanesAre = cov.weakestLanes.length > 1 ? 'weakest lanes are' : 'weakest lane is';
  return [`${svc.name}'s ${lanesAre} ${weakest}: ${held}${cov.weakestLanes.length > 1 ? ' on each' : ''}.`, ...lines].join('\n');
}

export function describeAbsence(dataset, personQuery, { now } = {}) {
  const found = findPeople(dataset, personQuery);
  if (found.missing || !found.people.length) return `I could not find "${found.missing ?? personQuery}" in this data.`;
  const person = { id: found.people.map((p) => p.id), name: list(found.people.map((p) => p.name)) };
  const sim = simulateAbsence(dataset, person.id, { now });
  if (!sim.gaps.length) return `While ${person.name} ${found.people.length > 1 ? 'are' : 'is'} away, no lane drops to one person or nobody.`;
  const people = (n) => (n === 0 ? 'nobody' : n === 1 ? 'one person' : `${n} people`);
  const count = (n, practice = 0) => (!practice ? people(n) : n === practice ? `${practice} in practice` : `${people(n - practice)} plus ${practice} in practice`);
  const gaps = sim.gaps.map((g) => `${g.serviceName} ${LANE_LABELS[g.lane].toLowerCase()} would go from ${count(g.before, g.beforePractice)} to ${count(g.after, g.afterPractice)}.`);
  const several = found.people.length > 1;
  const pages = sim.soleEditorPages.length
    ? `Pages only ${person.name} ${several ? 'have' : 'has'} edited: ${sim.soleEditorPages.map((p) => p.title).join(', ')}.`
    : '';
  return [`While ${person.name} ${several ? 'are' : 'is'} away:`, ...gaps, pages].filter(Boolean).join('\n');
}

export function describeHandover(dataset, personQuery, { now } = {}) {
  let person = null;
  if (personQuery) {
    const found = findPeople(dataset, personQuery);
    if (found.missing || !found.people.length) return `I could not find "${found.missing ?? personQuery}" in this data.`;
    person = { id: found.people.map((p) => p.id), name: list(found.people.map((p) => p.name)) };
  }
  const plan = planHandovers(dataset, { now, absentPersonId: person?.id ?? null });
  if (!plan.length) return person ? `${person.name} leaves no gaps, so there is nothing to hand over.` : describeAllCoverage(dataset, { now });
  const steps = plan.map((p, i) => {
    const who = !p.candidate
      ? 'someone on the team'
      : p.candidate.noExposure
        ? `${p.candidate.name} (nobody has worked on this service yet, so this is only a default: choose anyone)`
        : p.candidate.name;
    const pending = p.pendingIssueKey ? ` Already in progress as ${p.pendingIssueKey}.` : '';
    return `${i + 1}. ${p.task.title}: ${who}${p.mentor ? `, with ${p.mentor.name}` : ''}. ${p.task.detail}${pending}`;
  });
  const head = person ? `Handover draft for ${person.name}:` : 'Handover draft for the current gaps:';
  const fresh = plan.some((p) => p.candidate && !p.pendingIssueKey);
  const tail = fresh
    ? `Draft code ${planCode(plan)}. I can create these as Jira work items: tell me which Jira space to use. Pass the draft code so nothing changes between this draft and the items.`
    : 'Every gap here already has a work item in progress.';
  return [head, ...steps, tail].join('\n');
}

async function data() {
  const settings = await getSettings();
  const { dataset } = await loadDataset(settings);
  return { settings, dataset };
}

const OFF = 'An admin has turned off absence planning on this site';

/** The person who asked, for the audit log: Rovo and MCP calls run as that user. */
const askerOf = (context, payload) => context?.principal?.accountId ?? context?.accountId ?? payload?.context?.accountId ?? null;

/**
 * Every absence plan through the agent or MCP is logged like one on the page, so admins see
 * all of them. Logged only when the name matched someone, as the page does.
 */
async function auditPlan(dataset, query, how, context, payload) {
  if (!query) return;
  const found = findPeople(dataset, String(query));
  if (found.missing || !found.people.length) return;
  await addAudit({
    accountId: askerOf(context, payload),
    action: 'what-if',
    subject: `${found.people.map((p) => p.name).join(', ')} (${how})`,
  }).catch((err) => console.warn('audit write failed:', String(err?.message ?? err)));
}

export async function coverageAction(payload) {
  const { settings, dataset } = await data();
  return describeServiceCoverage(dataset, payload?.service, { named: settings.whatIfEnabled });
}

export async function absenceAction(payload, context) {
  const { settings, dataset } = await data();
  if (!settings.whatIfEnabled) return `${OFF}, so I can't plan an absence.`;
  await auditPlan(dataset, payload?.person, 'through Rovo or MCP', context, payload);
  return describeAbsence(dataset, payload?.person);
}

export async function handoverAction(payload, context) {
  const { settings, dataset } = await data();
  if (payload?.person && !settings.whatIfEnabled) return `${OFF}, so I can only draft a handover for current gaps.`;
  await auditPlan(dataset, payload?.person, 'handover draft through Rovo or MCP', context, payload);
  return describeHandover(dataset, payload?.person);
}

/**
 * CREATE action: turns the drafted handover into Jira work items, as the user who asked.
 * The agent prompt shows the draft and asks for a yes first; the action recomputes the plan
 * itself, so it creates exactly what the draft showed and skips anything already in progress.
 */
/** YYYY-MM-DD from what an agent passes ("2027-01-04", "2027-01-04T00:00Z"), or null. */
function isoDate(value) {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(value ?? '').trim());
  return m ? m[1] : null;
}

export async function createAction(payload, context) {
  const { settings, dataset } = await data();
  const query = payload?.person ? String(payload.person) : '';
  let person = null;
  if (query) {
    const found = findPeople(dataset, query);
    if (found.missing || !found.people.length) return `I could not find "${found.missing ?? query}" in this data, so I created nothing.`;
    person = { id: found.people.map((p) => p.id) };
  }
  if (person && !settings.whatIfEnabled) return `${OFF}, so I can only create items for the current gaps.`;
  const space = String(payload?.space ?? '').trim().toUpperCase() || settings.projectKey;
  if (!space) return 'Which Jira space should the work items go in? Give me its key, for example OPS.';
  const plan = planHandovers(dataset, { absentPersonId: person?.id ?? null });
  const ids = plan.filter((p) => p.candidate && !p.pendingIssueKey).map((p) => p.id);
  if (!ids.length) return 'There is nothing new to create: every gap already has a work item in progress, or nobody is free to take it.';
  const expectCode = String(payload?.draft ?? '').trim().toUpperCase() || null;
  if (!expectCode) return 'Call draft-handover first and pass its draft code, so I create exactly what the user agreed to. I created nothing.';
  const absence = { reason: payload?.reason || null, from: isoDate(payload?.from), to: isoDate(payload?.to) };
  const res = await createHandovers(
    { proposalIds: ids, personId: person?.id ?? null, projectKey: space, expectCode, absence },
    { accountId: askerOf(context, payload), via: ', through Rovo or MCP' },
  );
  if (res.stale) {
    return `The plan has changed since draft ${expectCode} (someone's work or a work item moved), so I created nothing. Draft it again to see the new plan (code ${res.code}).`;
  }
  const { created, failed } = res;
  const lines = created.map((c) => `${c.issueKey}: ${c.summary}${c.dropped?.length ? ` (created without ${c.dropped.join(' or ')}: Jira refused it)` : ''}`);
  const head = created.length ? `Created ${created.length} work ${created.length === 1 ? 'item' : 'items'} in ${space}:` : `I could not create the work items in ${space}.`;
  const errors = failed.length ? [`${failed.length} failed: ${failed[0].error}`] : [];
  return [head, ...lines, ...errors].join('\n');
}

export function describeReviewers(dataset, serviceQuery, { now, away } = {}) {
  const svc = findService(dataset, serviceQuery);
  if (!svc) return `I could not find a service called "${serviceQuery}". Services I know: ${dataset.services.map((s) => s.name).join(', ')}.`;
  const awayFound = away ? findPeople(dataset, away) : { people: [] };
  if (awayFound.missing) return `I could not find "${awayFound.missing}" in this data. Check the name of who is away and ask again.`;
  const awayPeople = awayFound.people ?? [];
  const r = suggestReviewers(dataset, svc.id, { now, exclude: awayPeople.map((p) => p.id) });
  const n = r.available;
  const awayText = awayPeople.length
    ? ` while ${list(awayPeople.map((p) => p.name))} ${awayPeople.length === 1 ? 'is' : 'are'} away`
    : '';
  const lines = [`${svc.name} code: ${n === 0 ? 'nobody' : n === 1 ? '1 person' : `${n} people`} could step in${awayText}.`];
  if (!r.experts.length) lines.push('Ask whoever has touched this code most recently, and tell the team: this is a gap.');
  if (r.experts.length) {
    lines.push(
      n === 1
        ? `Ask ${r.experts[0].name} to review: they are the only one who knows this code, so the second reviewer matters more than usual.`
        : `Ask ${r.experts[0].name} to review: one of ${n} who know this code, picked to spread reviews so no one carries them all.`,
    );
  }
  if (r.learner?.noExposure) {
    lines.push('Add any teammate as a second reviewer to grow coverage: nobody else has worked on this service yet.');
  } else if (r.learner) {
    lines.push(
      `Add ${r.learner.name} as a second reviewer to grow coverage: about ${r.learner.reviewsToQualify} recent ${r.learner.reviewsToQualify === 1 ? 'review' : 'reviews'} would make them a backup.`,
    );
  }
  return lines.join('\n');
}

export async function reviewersAction(payload, context) {
  const { settings, dataset } = await data();
  if (!settings.whatIfEnabled) {
    // With absence planning off, the admin has chosen not to name people: give the count only.
    if (payload?.away) return `${OFF}, so I can't plan around someone being away.`;
    const svc = findService(dataset, payload?.service);
    if (!svc) return describeReviewers(dataset, payload?.service);
    const n = suggestReviewers(dataset, svc.id).available;
    return `${svc.name} code: ${n === 0 ? 'nobody' : n === 1 ? '1 person' : `${n} people`} could review. ${OFF}, so I don't name reviewers.`;
  }
  await auditPlan(dataset, payload?.away, `away, reviewers for ${payload?.service ?? 'a service'} through Rovo or MCP`, context, payload);
  return describeReviewers(dataset, payload?.service, { away: payload?.away });
}
