/**
 * Sensitivity of the scoring to its three parameters, on the Fernhill sample.
 * For each setting: how many of the 15 service/lane counts differ from the defaults, and
 * whether the absence stories for Maya (the four gaps) still come out the same.
 *   npm run calibrate
 */
import fernhill from '../src/sample/fernhill.data.js';
import { DEFAULT_SCORING, LANES, computeCoverage, simulateAbsence } from '../src/engine/index.js';

const NOW = Date.parse(fernhill.asOf);
const counts = (scoring) =>
  Object.fromEntries(computeCoverage(fernhill, { now: NOW, scoring }).services.flatMap((s) => LANES.map((l) => [`${s.id}/${l}`, s.lanes[l].count])));
const gaps = (scoring) =>
  simulateAbsence(fernhill, 'fh-maya', { now: NOW, scoring })
    .gaps.map((g) => `${g.serviceId}/${g.lane} ${g.before}->${g.after}`)
    .sort()
    .join(', ');

const base = counts(DEFAULT_SCORING);
const baseGaps = gaps(DEFAULT_SCORING);

const rows = [];
for (const tauDays of [60, 90, 120, 180]) {
  for (const floor of [1, 1.25, 1.5, 2]) {
    for (const relativeShare of [0.15, 0.25, 0.35]) {
      const scoring = { ...DEFAULT_SCORING, tauDays, floor, relativeShare };
      const c = counts(scoring);
      const changed = Object.keys(base).filter((k) => c[k] !== base[k]);
      rows.push({ tauDays, floor, relativeShare, changed: changed.length, sameStory: gaps(scoring) === baseGaps, cells: changed.join(' ') });
    }
  }
}

console.log(`Default: tau ${DEFAULT_SCORING.tauDays} days, floor ${DEFAULT_SCORING.floor}, share ${DEFAULT_SCORING.relativeShare}`);
console.log(`Maya's absence at the default: ${baseGaps}\n`);
console.log('tau  floor  share  cells changed (of 15)  Maya story same  which cells');
for (const r of rows) {
  console.log(
    `${String(r.tauDays).padEnd(4)} ${String(r.floor).padEnd(6)} ${String(r.relativeShare).padEnd(6)} ${String(r.changed).padEnd(22)} ${(r.sameStory ? 'yes' : 'no').padEnd(16)} ${r.cells}`,
  );
}
const stable = rows.filter((r) => r.sameStory).length;
const exact = rows.filter((r) => r.changed === 0).length;
console.log(`\n${rows.length} settings tried. Maya's story is unchanged in ${stable}; the whole map is unchanged in ${exact}.`);
