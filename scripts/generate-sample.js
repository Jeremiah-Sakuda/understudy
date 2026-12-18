/**
 * Generates the Fernhill Payments sample company (fictional) into src/sample/fernhill.data.js.
 * Seeded, so every run and every install gets identical data.
 *
 *   npm run sample
 *
 * Incidents and pages are written out by hand because they carry the demo's planted stories.
 * Pull requests are generated from per-service specs; ledger uses a strict review rotation so
 * that nobody but Maya clears the floor there.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'sample', 'fernhill.data.js');
const AS_OF = Date.UTC(2026, 11, 17, 12, 0, 0);
const DAY = 86_400_000;
const HISTORY_DAYS = 180;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261217);
const iso = (daysAgo) => new Date(AS_OF - daysAgo * DAY).toISOString();
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const pad = (n, w) => String(n).padStart(w, '0');

// ---------------------------------------------------------------- people
const people = [
  ['maya', 'Maya Lindqvist', 'Senior engineer'],
  ['priya', 'Priya Nair', 'Engineering manager', false],
  ['tomas', 'Tomás Reyes', 'Engineer'],
  ['aiko', 'Aiko Tanaka', 'Engineer'],
  ['ben', 'Ben Adeyemi', 'Engineer'],
  ['chloe', 'Chloe Martin', 'Engineer'],
  ['diego', 'Diego Alvarez', 'Engineer'],
  ['fatima', 'Fatima Haddad', 'Senior engineer'],
  ['jonah', 'Jonah Weiss', 'Engineer'],
  ['kira', 'Kira Novak', 'Engineer'],
  ['leo', 'Leo Brennan', 'Senior engineer'],
  ['nadia', 'Nadia Petrov', 'Engineer'],
].map(([slug, name, role, canCover = true]) => ({
  id: `fh-${slug}`,
  name,
  role,
  email: `${slug}@fernhill.example.com`,
  canCover,
}));
const P = (slug) => `fh-${slug}`;

// ---------------------------------------------------------------- services
const services = [
  ['payments-api', 'Card authorization, capture and refunds', 'tier-1'],
  ['ledger', 'Double-entry ledger and month-end close', 'tier-1'],
  ['fraud-rules', 'Rule engine that scores every payment', 'tier-1'],
  ['notifications', 'Email, SMS and webhook delivery', 'tier-2'],
  ['onboarding-web', 'Merchant sign-up and KYC flow', 'tier-2'],
].map(([id, description, tier]) => ({
  id,
  name: id,
  description,
  tier,
  repos: [`fernhill/${id}`],
  incidentProject: `${id}-incidents`,
  docLabel: `service:${id}`,
}));

// ---------------------------------------------------------------- pull requests
const TITLES = {
  'payments-api': {
    verbs: ['Add', 'Fix', 'Refactor', 'Harden', 'Retry', 'Log', 'Speed up', 'Validate'],
    nouns: ['idempotency keys on refunds', 'capture timeout handling', '3DS challenge flow', 'card BIN lookup', 'partial capture', 'webhook signature checks', 'acquirer failover', 'refund reconciliation job', 'currency rounding', 'auth hold expiry'],
  },
  ledger: {
    verbs: ['Add', 'Fix', 'Refactor', 'Backfill', 'Speed up', 'Validate'],
    nouns: ['journal entry batching', 'FX revaluation', 'month-end close checks', 'balance snapshot query', 'reversal postings', 'account hierarchy', 'settlement import', 'audit trail export'],
  },
  'fraud-rules': {
    verbs: ['Add', 'Tune', 'Fix', 'Retire', 'Refactor', 'Score'],
    nouns: ['velocity rule for new cards', 'device fingerprint rule', 'rule simulation harness', 'chargeback feedback loop', 'merchant risk tiers', 'BIN country mismatch rule', 'rule evaluation cache', 'manual review queue'],
  },
  notifications: {
    verbs: ['Add', 'Fix', 'Retry', 'Refactor', 'Throttle', 'Template'],
    nouns: ['SMS provider failover', 'webhook backoff', 'email template rendering', 'delivery receipts', 'unsubscribe handling', 'push token cleanup', 'dead-letter replay', 'rate limiter'],
  },
  'onboarding-web': {
    verbs: ['Add', 'Fix', 'Polish', 'Refactor', 'Test', 'Localize'],
    nouns: ['KYC document upload', 'business details step', 'bank account verification', 'sign-up error states', 'progress indicator', 'address autocomplete', 'terms acceptance screen', 'beneficial owner form'],
  },
};

// [person, weight, minDaysAgo, maxDaysAgo]
const PR_SPECS = {
  'payments-api': {
    count: 90,
    secondReviewer: 0.3,
    authors: [['maya', 3], ['tomas', 3], ['aiko', 3], ['ben', 2.5], ['chloe', 0.4, 100, 180]],
    reviewers: [['maya', 3], ['tomas', 3], ['aiko', 3], ['ben', 3], ['diego', 0.4, 100, 180], ['chloe', 0.3, 100, 180]],
  },
  'fraud-rules': {
    count: 60,
    secondReviewer: 0.2,
    authors: [['leo', 3], ['kira', 3], ['nadia', 2.5], ['chloe', 0.4, 120, 180]],
    reviewers: [['leo', 3], ['kira', 3], ['nadia', 3], ['fatima', 0.4, 120, 180]],
  },
  notifications: {
    count: 70,
    secondReviewer: 0.25,
    authors: [['fatima', 3], ['jonah', 3], ['diego', 2.5], ['nadia', 0.4, 110, 180]],
    reviewers: [['fatima', 3], ['jonah', 3], ['diego', 3], ['tomas', 0.4, 120, 180]],
  },
  'onboarding-web': {
    count: 76,
    secondReviewer: 0.3,
    authors: [['chloe', 3], ['diego', 2.5], ['ben', 2.5], ['aiko', 2.5], ['jonah', 0.4, 120, 180]],
    reviewers: [['chloe', 3], ['diego', 3], ['ben', 3], ['aiko', 3], ['priya', 0.3, 120, 180]],
  },
};

function weightedPick(spec, daysAgo, exclude = []) {
  const pool = spec.filter(([p, , min = 0, max = HISTORY_DAYS]) => !exclude.includes(p) && daysAgo >= min && daysAgo <= max);
  const total = pool.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [p, w] of pool) {
    r -= w;
    if (r <= 0) return p;
  }
  return pool[pool.length - 1][0];
}

const prDrafts = [];
for (const [serviceId, spec] of Object.entries(PR_SPECS)) {
  for (let i = 0; i < spec.count; i++) {
    const daysAgo = 0.5 + rand() * (HISTORY_DAYS - 0.5);
    const author = weightedPick(spec.authors, daysAgo);
    const reviewers = [weightedPick(spec.reviewers, daysAgo, [author])];
    if (rand() < spec.secondReviewer) reviewers.push(weightedPick(spec.reviewers, daysAgo, [author, ...reviewers]));
    prDrafts.push({ serviceId, daysAgo, author, reviewers });
  }
}

// Ledger: Maya authors 22 of 24 PRs; a fixed rotation reviews them, so each reviewer gets
// two reviews about 90 days apart and stays under the 1.5 floor once Maya is gone.
const LEDGER_ROTATION = ['tomas', 'aiko', 'ben', 'chloe', 'diego', 'fatima', 'leo', 'nadia', 'priya', 'kira', 'jonah'];
for (let i = 0; i < 22; i++) {
  const daysAgo = 4 + i * 7.8 + rand() * 1.5;
  prDrafts.push({ serviceId: 'ledger', daysAgo, author: 'maya', reviewers: [LEDGER_ROTATION[i % LEDGER_ROTATION.length]] });
}
prDrafts.push({ serviceId: 'ledger', daysAgo: 152, author: 'jonah', reviewers: ['maya'] });
prDrafts.push({ serviceId: 'ledger', daysAgo: 118, author: 'kira', reviewers: ['maya'] });

prDrafts.sort((a, b) => b.daysAgo - a.daysAgo);
const prCounters = {};
const pullRequests = prDrafts.map((d) => {
  prCounters[d.serviceId] = (prCounters[d.serviceId] ?? 100) + 1;
  const number = prCounters[d.serviceId];
  const t = TITLES[d.serviceId];
  const repo = `fernhill/${d.serviceId}`;
  return {
    id: `pr-${d.serviceId}-${number}`,
    serviceId: d.serviceId,
    repo,
    number,
    title: `${pick(t.verbs)} ${pick(t.nouns)}`,
    url: `https://code.fernhill.example/${repo}/pull/${number}`,
    author: P(d.author),
    createdAt: iso(d.daysAgo),
    reviewers: d.reviewers.map((r) => ({ personId: P(r), at: iso(Math.max(0.1, d.daysAgo - 0.2 - rand() * 1.2)) })),
    status: 'merged',
  };
});

// ---------------------------------------------------------------- incidents
// [service, assignee, daysAgo, severity, title, resolver?, pirAuthor?]
// Resolver and review author default to the assignee.
const INCIDENTS = [
  // payments-api: Maya handled 9 of the last 11
  ['payments-api', 'maya', 3, 2, 'Capture latency above 2s for one acquirer'],
  ['payments-api', 'maya', 9, 1, 'Refunds stuck in pending after deploy'],
  ['payments-api', 'maya', 17, 3, 'Elevated 3DS challenge failures'],
  ['payments-api', 'maya', 26, 2, 'Duplicate captures on retried requests'],
  ['payments-api', 'maya', 38, 2, 'Auth holds expiring early'],
  ['payments-api', 'ben', 44, 3, 'Webhook signature check rejecting valid calls'],
  ['payments-api', 'maya', 52, 1, 'Acquirer failover did not trigger'],
  ['payments-api', 'maya', 63, 3, 'Currency rounding error on JPY refunds'],
  ['payments-api', 'ben', 71, 3, 'BIN lookup cache stale'],
  ['payments-api', 'maya', 80, 2, 'Partial capture rejected by acquirer'],
  ['payments-api', 'maya', 98, 2, 'Connection pool exhaustion at peak'],
  ['payments-api', 'tomas', 120, 3, 'Slow refund report query'],
  ['payments-api', 'maya', 140, 1, 'Card authorizations failing in one region'],
  ['payments-api', 'ben', 165, 3, 'Idempotency key collisions'],
  // ledger
  ['ledger', 'fatima', 6, 2, 'Month-end close job timed out'],
  ['ledger', 'diego', 12, 3, 'Balance snapshot off by one day'],
  ['ledger', 'fatima', 22, 3, 'Settlement import skipped a file'],
  ['ledger', 'diego', 35, 2, 'Reversal postings out of order'],
  ['ledger', 'fatima', 47, 3, 'FX revaluation used stale rates'],
  ['ledger', 'diego', 60, 3, 'Audit export missing entries'],
  ['ledger', 'maya', 90, 1, 'Journal entries double-posted'],
  // fraud-rules
  ['fraud-rules', 'leo', 4, 2, 'Velocity rule blocking repeat customers'],
  ['fraud-rules', 'kira', 15, 3, 'Manual review queue backlog'],
  ['fraud-rules', 'leo', 28, 3, 'Rule cache not invalidated after change'],
  ['fraud-rules', 'kira', 40, 2, 'Device fingerprint service timing out'],
  ['fraud-rules', 'leo', 55, 3, 'BIN country rule false positives'],
  ['fraud-rules', 'kira', 66, 3, 'Chargeback feed delayed'],
  ['fraud-rules', 'nadia', 130, 3, 'Scoring latency spike'],
  ['fraud-rules', 'chloe', 170, 3, 'Merchant risk tier import failed'],
  // notifications
  ['notifications', 'jonah', 2, 3, 'SMS delivery delayed in one region'],
  ['notifications', 'fatima', 7, 2, 'Webhook retries storming one merchant'],
  ['notifications', 'nadia', 10, 3, 'Email templates rendering blank'],
  ['notifications', 'jonah', 25, 3, 'Push tokens not cleaned up'],
  ['notifications', 'fatima', 30, 3, 'Delivery receipts missing'],
  ['notifications', 'nadia', 33, 2, 'Provider failover flapping'],
  ['notifications', 'nadia', 50, 3, 'Unsubscribe link broken'],
  ['notifications', 'fatima', 58, 3, 'Dead-letter queue not draining'],
  ['notifications', 'jonah', 62, 3, 'Rate limiter rejecting system mail'],
  // onboarding-web
  ['onboarding-web', 'chloe', 5, 2, 'KYC uploads failing for large files'],
  ['onboarding-web', 'diego', 14, 3, 'Address autocomplete down'],
  ['onboarding-web', 'chloe', 20, 3, 'Sign-up form losing progress'],
  ['onboarding-web', 'diego', 36, 3, 'Bank verification stuck'],
  ['onboarding-web', 'chloe', 45, 2, 'Terms screen blocking submit'],
  ['onboarding-web', 'diego', 58, 3, 'Beneficial owner form validation error'],
  ['onboarding-web', 'jonah', 150, 3, 'Progress indicator wrong on mobile'],
];

const incCounters = {};
const incidents = INCIDENTS.slice()
  .sort((a, b) => b[2] - a[2])
  .map(([serviceId, assignee, daysAgo, severity, title, resolver = assignee, pirAuthor = assignee]) => {
    const prefix = serviceId.split('-').map((w) => w[0]).join('').toUpperCase();
    incCounters[prefix] = (incCounters[prefix] ?? 0) + 1;
    const key = `INC-${prefix}${pad(incCounters[prefix], 2)}`;
    const durationDays = 0.05 + rand() * 0.3;
    return {
      id: `inc-${key.toLowerCase()}`,
      key,
      serviceId,
      title,
      severity,
      url: `https://status.fernhill.example/${serviceId}/incidents/${key}`,
      assignee: P(assignee),
      openedAt: iso(daysAgo),
      resolver: P(resolver),
      resolvedAt: iso(daysAgo - durationDays),
      pirAuthor: severity <= 2 ? P(pirAuthor) : null,
      pirAt: severity <= 2 ? iso(Math.max(0.1, daysAgo - 1 - rand() * 2)) : null,
    };
  });

// ---------------------------------------------------------------- pages
// [service, title, kind, [[person, daysAgo], ...]]  First entry is the creator.
const PAGES = [
  ['payments-api', 'Payments API runbook', 'runbook', [['maya', 8]]],
  ['payments-api', 'Payments architecture', 'architecture', [['maya', 30], ['aiko', 25]]],
  ['payments-api', 'Payments API reference', 'reference', [['aiko', 15], ['maya', 50]]],
  ['payments-api', 'Payments onboarding notes', 'onboarding', [['tomas', 150], ['aiko', 40]]],
  ['payments-api', 'Settlement FAQ', 'reference', [['ben', 120]]],
  ['payments-api', 'Rate limiting notes', 'reference', [['tomas', 70]]],

  ['ledger', 'Ledger runbook', 'runbook', [['maya', 20]]],
  ['ledger', 'Double-entry model', 'architecture', [['jonah', 160], ['maya', 35]]],
  ['ledger', 'Reconciliation guide', 'reference', [['maya', 60]]],
  ['ledger', 'Month-end close process', 'reference', [['kira', 100]]],
  ['ledger', 'Ledger schema notes', 'reference', [['leo', 130]]],
  ['ledger', 'Ledger onboarding', 'onboarding', [['jonah', 170]]],

  ['fraud-rules', 'Fraud rules runbook', 'runbook', [['leo', 140]]],
  ['fraud-rules', 'Rule authoring guide', 'reference', [['kira', 110]]],
  ['fraud-rules', 'Fraud scoring architecture', 'architecture', [['leo', 175], ['nadia', 160]]],
  ['fraud-rules', 'Model features', 'reference', [['kira', 95]]],
  ['fraud-rules', 'Alert tuning', 'reference', [['chloe', 125]]],
  ['fraud-rules', 'Fraud onboarding', 'onboarding', [['nadia', 150]]],

  ['notifications', 'Notifications runbook', 'runbook', [['nadia', 18], ['fatima', 5]]],
  ['notifications', 'Provider failover', 'reference', [['fatima', 33], ['nadia', 12]]],
  ['notifications', 'Template guide', 'reference', [['fatima', 21]]],
  ['notifications', 'Notifications architecture', 'architecture', [['jonah', 130], ['nadia', 40]]],
  ['notifications', 'Retry policy', 'reference', [['diego', 100]]],
  ['notifications', 'Notifications onboarding', 'onboarding', [['priya', 160], ['jonah', 150]]],

  ['onboarding-web', 'Onboarding-web runbook', 'runbook', [['diego', 14], ['chloe', 6]]],
  ['onboarding-web', 'Frontend architecture', 'architecture', [['ben', 30], ['diego', 22]]],
  ['onboarding-web', 'Design system usage', 'reference', [['chloe', 26], ['ben', 9]]],
  ['onboarding-web', 'KYC flow notes', 'reference', [['ben', 48], ['chloe', 41]]],
  ['onboarding-web', 'Release checklist', 'reference', [['aiko', 120], ['diego', 55]]],
  ['onboarding-web', 'New hire guide', 'onboarding', [['ben', 140], ['priya', 90]]],
];

const pages = PAGES.map(([serviceId, title, kind, touches], i) => {
  const [creator, lastTouch] = touches[0];
  // The creator made the page before their latest touch; only the latest touch counts.
  const createdDaysAgo = Math.min(HISTORY_DAYS + 60, lastTouch + 30 + Math.floor(rand() * 60));
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return {
    id: `page-${pad(i + 1, 2)}`,
    serviceId,
    title,
    kind,
    url: `https://wiki.fernhill.example/${serviceId}/${slug}`,
    createdBy: P(creator),
    createdAt: iso(createdDaysAgo),
    editors: touches.map(([p, d]) => ({ personId: P(p), at: iso(d) })),
  };
});

// ---------------------------------------------------------------- write
const dataset = {
  company: 'Fernhill Payments',
  fictional: true,
  asOf: new Date(AS_OF).toISOString(),
  people,
  services,
  pullRequests,
  incidents,
  pages,
  handovers: [],
};

function block(name, rows) {
  return `  ${JSON.stringify(name)}: [\n${rows.map((r) => `    ${JSON.stringify(r)},`).join('\n')}\n  ]`;
}
const body = [
  `  "company": ${JSON.stringify(dataset.company)}`,
  `  "fictional": true`,
  `  "asOf": ${JSON.stringify(dataset.asOf)}`,
  block('people', people),
  block('services', services),
  block('pullRequests', pullRequests),
  block('incidents', incidents),
  block('pages', pages),
  `  "handovers": []`,
].join(',\n');

writeFileSync(
  OUT,
  `// Generated by scripts/generate-sample.js. Do not edit by hand: change the script and run npm run sample.\n` +
    `// Fernhill Payments is a fictional company. Every person, service and URL here is made up.\n` +
    `export default {\n${body},\n};\n`,
);
console.log(`Wrote ${OUT}: ${people.length} people, ${services.length} services, ${pullRequests.length} PRs, ${incidents.length} incidents, ${pages.length} pages.`);
