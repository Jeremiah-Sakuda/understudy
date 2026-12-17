/**
 * Bundles the backend and both UIs the way Forge will, checks the UI Kit imports, checks that
 * the manifest's wiring points at real code, and runs the Forge manifest validator.
 * Output goes to a temp folder and is thrown away.
 *   npm run check
 */
import { build } from 'esbuild';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const UI_ENTRIES = ['src/frontend/index.jsx', 'src/frontend/panel.jsx', 'src/frontend/gadget.jsx'];
const out = mkdtempSync(join(tmpdir(), 'understudy-check-'));
const common = { bundle: true, write: true, logLevel: 'warning', metafile: true };

function fail(message) {
  throw new Error(message);
}

/** Every .d.ts under a folder, concatenated (fallback when @forge/react can't load in Node). */
function typesUnder(dir) {
  if (!existsSync(dir)) return '';
  let text = '';
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) text += typesUnder(p);
    else if (name.endsWith('.d.ts')) text += readFileSync(p, 'utf8');
  }
  return text;
}

try {
  // 1. Bundles.
  const backend = await build({ ...common, entryPoints: ['src/index.js'], platform: 'node', format: 'esm', target: 'node22', outfile: join(out, 'backend.js') });
  for (const entry of UI_ENTRIES) {
    await build({ ...common, entryPoints: [entry], platform: 'browser', format: 'esm', jsx: 'automatic', loader: { '.js': 'jsx' }, outfile: join(out, `${entry.replace(/\W+/g, '_')}.js`) });
  }
  console.log(`Backend and ${UI_ENTRIES.length} UI bundles build cleanly.`);

  // 2. UI Kit is CommonJS, so esbuild cannot check named imports: check them by hand.
  globalThis.window ??= {};
  let reactExports = null;
  try {
    reactExports = require('@forge/react');
  } catch {
    reactExports = null;
  }
  const dts = reactExports ? '' : typesUnder('node_modules/@forge/react/out') + typesUnder('node_modules/@atlaskit/forge-react-types/dist');
  for (const entry of UI_ENTRIES) {
    const src = readFileSync(entry, 'utf8');
    const names = /import ForgeReconciler, \{([^}]+)\} from '@forge\/react'/.exec(src)[1].split(',').map((s) => s.trim()).filter(Boolean);
    const missing = names.filter((n) => (reactExports ? !(n in reactExports) : n !== 'xcss' && !new RegExp(`\\b${n}\\b`).test(dts)));
    if (missing.length) fail(`${entry}: @forge/react has no export named ${missing.join(', ')}`);
    console.log(`${entry}: ${names.length} UI Kit imports present${reactExports ? '' : ' (checked against types)'}.`);
  }

  // 3. Manifest wiring: handlers exist, actions exist, skills are well formed.
  const yaml = require('yaml');
  const manifest = yaml.parse(readFileSync('manifest.yml', 'utf8'));
  const m = manifest.modules;
  const exportsOfIndex = new Set(Object.values(backend.metafile.outputs)[0].exports);
  for (const fn of m.function) {
    const name = fn.handler.replace(/^index\./, '');
    if (!exportsOfIndex.has(name)) fail(`function ${fn.key}: src/index.js does not export ${name}`);
  }
  const fnKeys = new Set(m.function.map((f) => f.key));
  const referenced = JSON.stringify(m).match(/"function":"([^"]+)"/g).map((s) => s.slice(12, -1));
  for (const key of referenced) if (!fnKeys.has(key)) fail(`a module refers to function ${key}, which is not declared`);
  const actionKeys = new Set(m.action.map((a) => a.key));
  const toolRefs = [
    ...m['rovo:agent'].flatMap((a) => a.actions ?? []),
    ...(m['rovo:mcp'] ?? []).flatMap((x) => x.tools),
    ...(m['rovo:skill'] ?? []).flatMap((x) => x.dependencies?.tools ?? []),
  ];
  for (const t of toolRefs) if (!actionKeys.has(t)) fail(`tool ${t} is not an action in the manifest`);
  for (const skill of m['rovo:skill'] ?? []) {
    const file = join(skill.source.dir, 'SKILL.md');
    if (!existsSync(file)) fail(`skill ${skill.key}: ${file} is missing`);
    const text = readFileSync(file, 'utf8');
    const front = yaml.parse(/^---\n([\s\S]+?)\n---/.exec(text)?.[1] ?? '');
    const dirName = skill.source.dir.split('/').pop();
    if (front.name !== dirName) fail(`skill ${skill.key}: name "${front.name}" must match its folder "${dirName}"`);
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(front.name) || front.name.length > 55) fail(`skill ${skill.key}: invalid name`);
    if (!front.description || front.description.length > 1024) fail(`skill ${skill.key}: description must be 1-1024 characters`);
    const allowed = String(front['allowed-tools'] ?? '').split(/\s+/).filter(Boolean);
    const deps = skill.dependencies?.tools ?? [];
    if (allowed.length && deps.some((d) => !allowed.includes(d))) fail(`skill ${skill.key}: allowed-tools must include every dependency`);
    if (text.split('\n').length > 500) fail(`skill ${skill.key}: SKILL.md is over 500 lines`);
  }
  for (const a of m['rovo:agent']) for (const s of a.skills ?? []) if (!(m['rovo:skill'] ?? []).some((x) => x.key === s)) fail(`agent ${a.key}: unknown skill ${s}`);
  console.log(`Manifest wiring: ${m.function.length} handlers exported, ${toolRefs.length} tool references resolve, skills well formed.`);

  // 4. The same validator forge lint and forge deploy use (scope names are not checked offline).
  const { validate } = require('@forge/manifest');
  const result = await validate(false);
  if (!result.success) fail(`manifest.yml is invalid:\n${(result.errors ?? []).map((e) => `  - ${e.message}`).join('\n')}`);
  console.log('manifest.yml passes the Forge schema.');
} finally {
  rmSync(out, { recursive: true, force: true });
}
