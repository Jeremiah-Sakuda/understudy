import Resolver from '@forge/resolver';
import { privacy } from '@forge/api';
import { ensureSchema } from './backend/db.js';
import {
  createHandovers,
  getEvidence,
  postCoverageAlerts,
  getOverview,
  getPlan,
  getSettingsView,
  handleIssueEvent,
  recompute,
  getGadget,
  getIssueHandover,
  refresh,
  reportPersonalData,
  suggestServiceMap,
  updateSettings,
  whatIf,
} from './backend/service.js';
import { onConnectionChange } from './backend/connector.js';
import { absenceAction, coverageAction, createAction, handoverAction, reviewersAction } from './backend/agent.js';

// ---------------------------------------------------------------- page resolver
const resolver = new Resolver();

/** Errors go back as { error } so the page can show them in its own words. */
const safe = (fn) => async (req) => {
  try {
    return await fn(req.payload ?? {}, req.context ?? {});
  } catch (err) {
    console.error(err);
    return { error: String(err?.message ?? err) };
  }
};

resolver.define('getOverview', safe((p, ctx) => getOverview({ accountId: ctx.accountId, refresh: Boolean(p.refresh) })));
resolver.define('getEvidence', safe((p) => getEvidence(p)));
resolver.define('whatIf', safe((p, ctx) => whatIf(p, { accountId: ctx.accountId })));
resolver.define('getPlan', safe((p, ctx) => getPlan(p, { accountId: ctx.accountId })));
resolver.define('createHandovers', safe((p, ctx) => createHandovers(p, { accountId: ctx.accountId })));
resolver.define('getSettings', safe(() => getSettingsView()));
resolver.define('updateSettings', safe((p) => updateSettings(p)));
resolver.define('refresh', safe(() => refresh()));
resolver.define('suggestServiceMap', safe(() => suggestServiceMap()));

export const handler = resolver.getDefinitions();

// ---------------------------------------------------------------- issue panel resolver
const panelResolver = new Resolver();
panelResolver.define('getIssueHandover', safe((p, ctx) => getIssueHandover({ issueId: ctx.extension?.issue?.id ?? p.issueId })));
export const panelHandler = panelResolver.getDefinitions();

// ---------------------------------------------------------------- dashboard gadget resolver
const gadgetResolver = new Resolver();
gadgetResolver.define('getGadget', safe(() => getGadget()));
export const gadgetHandler = gadgetResolver.getDefinitions();

// ---------------------------------------------------------------- triggers

/** scheduledTrigger, daily (FR-5). */
export async function nightly() {
  const delta = await recompute();
  const alert = await postCoverageAlerts().catch((err) => ({ posted: false, error: String(err.message ?? err) }));
  console.log('Nightly recompute', JSON.stringify({ delta, alert }));
}

/** avi:jira:updated:issue and avi:jira:deleted:issue (FR-5). */
export async function onIssueEvent(event) {
  const result = await handleIssueEvent(event);
  if (result.handled) console.log('Handover item event', event?.issue?.key, JSON.stringify(result));
}

/** scheduledTrigger, weekly: personal data reporting for stored Atlassian accounts. */
export async function privacyReport() {
  try {
    const result = await reportPersonalData((accounts) => privacy.reportPersonalData(accounts));
    console.log('Personal data report', JSON.stringify(result));
  } catch (err) {
    // On a refusal the Forge helper rejects with the raw HTTP response, not an Error, which would
    // crash the function with no reason in the log. The next weekly run tries again.
    const body = typeof err?.text === 'function' ? await err.text().catch(() => '') : '';
    console.error('Personal data report failed:', err?.status ?? '', String(body || err?.message || err).slice(0, 300));
  }
}

/** avi:forge:installed:app and avi:forge:upgraded:app: create tables up front. */
export async function onLifecycle() {
  await ensureSchema();
}

// ---------------------------------------------------------------- graph:connector (FR-6)
export const connectorChange = onConnectionChange;

// ---------------------------------------------------------------- Rovo actions (FR-10)
export const agentCoverage = (payload) => coverageAction(payload);
export const agentAbsence = (payload, context) => absenceAction(payload, context);
export const agentHandover = (payload, context) => handoverAction(payload, context);
export const agentCreate = (payload, context) => createAction(payload, context);
export const agentReviewers = (payload, context) => reviewersAction(payload, context);
