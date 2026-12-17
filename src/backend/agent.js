import { LANES, LANE_LABELS, computeCoverage, planHandovers, simulateAbsence } from '../engine/index.js';
import { loadDataset } from './data.js';
import { getSettings } from './db.js';
import { createHandovers } from './service.js';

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

const nameOf = (dataset, id) => dataset.people.find((p) => p.id === id)?.name ?? 'someone';
const list = (names) => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

export function describeServiceCoverage(dataset, serviceQuery, { now, named = true } = {}) {
  const svc = findService(dataset, serviceQuery);
  if (!svc) return `I could not find a service called "${serviceQuery}". Services I know: ${dataset.services.map((s) => s.name).join(', ')}.`;
  const cov = computeCoverage(dataset, { now }).services.find((s) => s.id === svc.id);
  const lines = LANES.map((lane) => {
    const l = cov.lanes[lane];
    const names = l.understudies.map((u) => nameOf(dataset, u.personId));
    if (!names.length) return `${LANE_LABELS[lane]}: nobody has recent enough work here to step in.`;
    const practice = l.understudies.filter((u) => u.practice).length;
    const note = practice ? ` ${practice} of them only through handover practice so far.` : '';
    const who = named ? ` (${list(names)})` : '';
    return `${LANE_LABELS[lane]}: ${names.length} ${names.length === 1 ? 'person' : 'people'} could step in${who}.${note}`;
  });
  const weakest = cov.weakestLanes.map((l) => LANE_LABELS[l].toLowerCase()).join(' and ');
  return [`${svc.name} has a coverage of ${cov.coverage}; its weakest lane is ${weakest}.`, ...lines].join('\n');
}

export function describeAbsence(dataset, personQuery, { now } = {}) {
  const person = findPerson(dataset, personQuery);
  if (!person) return `I could not find "${personQuery}" in this data.`;
  const sim = simulateAbsence(dataset, person.id, { now });
  if (!sim.gaps.length) return `If ${person.name} stepped away, no lane would fall to zero or one understudy.`;
  const gaps = sim.gaps.map(
    (g) => `${g.serviceName} ${LANE_LABELS[g.lane].toLowerCase()} would go from ${g.before} to ${g.after}${g.after === 0 ? ' (nobody left)' : ''}.`,
  );
  const pages = sim.soleEditorPages.length ? `Pages only ${person.name} has edited: ${sim.soleEditorPages.map((p) => p.title).join(', ')}.` : '';
  return [`If ${person.name} stepped away:`, ...gaps, pages].filter(Boolean).join('\n');
}

export function describeHandover(dataset, personQuery, { now } = {}) {
  const person = personQuery ? findPerson(dataset, personQuery) : null;
  if (personQuery && !person) return `I could not find "${personQuery}" in this data.`;
  const plan = planHandovers(dataset, { now, absentPersonId: person?.id ?? null });
  if (!plan.length) return person ? `${person.name} leaves no gaps, so there is nothing to hand over.` : 'Every lane has at least two understudies.';
  const steps = plan.map((p, i) => {
    const who = p.candidate ? p.candidate.name : 'someone on the team';
    const pending = p.pendingIssueKey ? ` Already in progress as ${p.pendingIssueKey}.` : '';
    return `${i + 1}. ${p.task.title}: ${who}${p.mentor ? `, with ${p.mentor.name}` : ''}. ${p.task.detail}${pending}`;
  });
  const head = person ? `Handover draft for ${person.name}:` : 'Handover draft for the current gaps:';
  return [head, ...steps, 'I can create these as Jira work items if you tell me which Jira space to use, or you can create them from Understudy in Jira.'].join('\n');
}

async function data() {
  const settings = await getSettings();
  const { dataset } = await loadDataset(settings);
  return { settings, dataset };
}

export async function coverageAction(payload) {
  const { settings, dataset } = await data();
  return describeServiceCoverage(dataset, payload?.service, { named: settings.whatIfEnabled });
}

export async function absenceAction(payload) {
  const { settings, dataset } = await data();
  if (!settings.whatIfEnabled) return 'An admin has turned off what-if on this site, so I cannot simulate an absence.';
  return describeAbsence(dataset, payload?.person);
}

export async function handoverAction(payload) {
  const { settings, dataset } = await data();
  if (payload?.person && !settings.whatIfEnabled) return 'An admin has turned off what-if on this site, so I can only draft a handover for current gaps.';
  return describeHandover(dataset, payload?.person);
}

/**
 * CREATE action: turns the drafted handover into Jira work items, as the user who asked.
 * The agent prompt shows the draft and asks for a yes first; the action recomputes the plan
 * itself, so it creates exactly what the draft showed and skips anything already in progress.
 */
export async function createAction(payload) {
  const { settings, dataset } = await data();
  const query = payload?.person ? String(payload.person) : '';
  const person = query ? findPerson(dataset, query) : null;
  if (query && !person) return `I could not find "${query}" in this data, so I created nothing.`;
  if (person && !settings.whatIfEnabled) return 'An admin has turned off what-if on this site, so I can only create items for the current gaps.';
  const space = String(payload?.space ?? '').trim().toUpperCase() || settings.projectKey;
  if (!space) return 'Which Jira space should the work items go in? Give me its key, for example OPS.';
  const plan = planHandovers(dataset, { absentPersonId: person?.id ?? null });
  const ids = plan.filter((p) => p.candidate && !p.pendingIssueKey).map((p) => p.id);
  if (!ids.length) return 'There is nothing new to create: every gap already has a work item in progress, or nobody is free to take it.';
  const { created, failed } = await createHandovers({ proposalIds: ids, personId: person?.id ?? null, projectKey: space });
  const lines = created.map((c) => `${c.issueKey}: ${c.summary}`);
  const head = created.length ? `Created ${created.length} work ${created.length === 1 ? 'item' : 'items'} in ${space}:` : `I could not create the work items in ${space}.`;
  const errors = failed.length ? [`${failed.length} failed: ${failed[0].error}`] : [];
  return [head, ...lines, ...errors].join('\n');
}
