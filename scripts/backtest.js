/**
 * Replays the Fernhill sample: for every incident, recompute coverage from only the work done
 * before it opened, and ask whether the person who handled it was already an understudy, or at
 * least had earlier incident work on that service. Skips each service's first three incidents
 * (no history yet). Compares with what a code-only view would have said (the code lane).
 *
 * The sample is a designed demo world, not a team's real history: read docs/METHOD.md before
 * reading anything into these numbers.
 *   npm run backtest
 */
import fernhill from '../src/sample/fernhill.data.js';
import { computeCoverage } from '../src/engine/index.js';

const incidents = [...fernhill.incidents].sort((a, b) => Date.parse(a.openedAt) - Date.parse(b.openedAt));
let scored = 0;
let hitExposure = 0;
let hitIncidents = 0;
let hitCode = 0;
let flaggedSingle = 0;
let naiveHit = 0;
let naiveSingleHit = 0;
let singleHandledBySame = 0;
const misses = [];

for (const inc of incidents) {
  const t = Date.parse(inc.openedAt) - 1;
  const handler = inc.resolver ?? inc.assignee;
  if (!handler) continue;
  const prior = fernhill.incidents.filter((x) => x.serviceId === inc.serviceId && Date.parse(x.openedAt) <= t).length;
  if (prior < 3) continue;
  // Only work before this incident counts (contributions dated later are ignored by the scorer).
  const cov = computeCoverage(fernhill, { now: t }).services.find((s) => s.id === inc.serviceId);
  if (!cov) continue;
  scored++;
  const inLane = (lane) => cov.lanes[lane].understudies.some((u) => u.personId === handler);
  if (inLane('incidents')) hitIncidents++;
  else misses.push(`${inc.key} ${inc.serviceId}: handled by ${handler}, not yet an incidents understudy`);
  if (inLane('code')) hitCode++;
  if (cov.lanes.incidents.contributors.some((c) => c.personId === handler)) hitExposure++;
  // Naive baseline: whoever has handled the most of this service's incidents so far (all time, no decay).
  const tally = {};
  for (const x of fernhill.incidents) {
    if (x.serviceId !== inc.serviceId || Date.parse(x.openedAt) > t) continue;
    const who = x.resolver ?? x.assignee;
    if (who) tally[who] = (tally[who] ?? 0) + 1;
  }
  const naive = Object.entries(tally).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
  if (naive === handler) naiveHit++;
  if (cov.lanes.incidents.count === 1) {
    flaggedSingle++;
    if (cov.lanes.incidents.understudies[0].personId === handler) singleHandledBySame++;
    if (naive === handler) naiveSingleHit++;
  }
}

const pct = (n, d) => (d ? `${Math.round((n / d) * 100)}%` : 'n/a');
console.log(`Incidents replayed: ${scored}`);
console.log(`Handled by someone the incidents lane already listed as an understudy: ${hitIncidents} (${pct(hitIncidents, scored)})`);
console.log(`Handled by someone with earlier incident work on that service:          ${hitExposure} (${pct(hitExposure, scored)})`);
console.log(`Handled by someone a code-only view would list (code lane understudy):   ${hitCode} (${pct(hitCode, scored)})`);
console.log(
  `When the incidents lane said "one person", that person handled it: ${singleHandledBySame} of ${flaggedSingle} (${pct(singleHandledBySame, flaggedSingle)})`,
);
console.log(`Naive baseline, "the top handler so far" handled it:            ${naiveHit} of ${scored} (${pct(naiveHit, scored)})`);
console.log(`  ...on the incidents the lane flagged as "one person":         ${naiveSingleHit} of ${flaggedSingle} (${pct(naiveSingleHit, flaggedSingle)})`);
if (misses.length) console.log(`\nMisses (first 8):\n  ${misses.slice(0, 8).join('\n  ')}`);
