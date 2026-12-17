/**
 * Prints every Teamwork Graph query Understudy uses, ready to save in the Query Builder,
 * then the forge variables commands that hand the returned keys to the app.
 *   npm run queries
 */
import { GRAPH_QUERIES } from '../src/backend/graph.js';

for (const [name, q] of Object.entries(GRAPH_QUERIES)) {
  console.log(`# ${name}  (${q.lane} lane, ${q.role})`);
  console.log(q.cypher);
  console.log('');
}
console.log('# After saving each query, copy its queryKey and run:');
for (const q of Object.values(GRAPH_QUERIES)) {
  console.log(`forge variables set --environment production ${q.env} <queryKey>`);
}
console.log('forge deploy --environment production');
