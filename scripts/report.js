/**
 * Prints the coverage map for the sample company, with each lane's margin over its threshold.
 *   npm run report              coverage as of the sample's anchor day
 *   npm run report -- fh-maya   the same, plus a what-if and handover plan without that person
 */
import fernhill from '../src/sample/fernhill.data.js';
import { computeCoverage, simulateAbsence, planHandovers, LANES } from '../src/engine/index.js';

const now = Date.parse(fernhill.asOf);
const name = (id) => fernhill.people.find((p) => p.id === id)?.name ?? id;
const f = (n) => n.toFixed(2);

function printMap(coverage, title) {
  console.log(`\n${title}`);
  for (const s of coverage.services) {
    const cells = LANES.map((l) => `${l} ${s.lanes[l].count}`).join('  ');
    console.log(`  ${s.id.padEnd(16)} ${cells}   coverage ${s.coverage}`);
    for (const l of LANES) {
      const lane = s.lanes[l];
      const top = lane.contributors.slice(0, 6).map((c) => `${name(c.personId).split(' ')[0]} ${f(c.weight)}`).join(', ');
      console.log(`      ${l.padEnd(10)} threshold ${f(lane.threshold)}  ${top}`);
    }
  }
}

printMap(computeCoverage(fernhill, { now }), 'Coverage');

const absent = process.argv[2];
if (absent) {
  const sim = simulateAbsence(fernhill, absent, { now });
  printMap(sim.after, `Without ${name(absent)}`);
  console.log('\nGaps:', sim.gaps.map((g) => `${g.serviceId}/${g.lane} ${g.before}->${g.after}`).join(', '));
  console.log('Pages only they edited:', sim.soleEditorPages.map((p) => p.title).join(', '));
  console.log('\nHandover plan:');
  for (const p of planHandovers(fernhill, { now, absentPersonId: absent })) {
    console.log(`  ${p.serviceId}/${p.lane}: ${p.task.title} -> ${p.candidate?.name} (mentor ${p.mentor?.name ?? 'none'})`);
  }
}
