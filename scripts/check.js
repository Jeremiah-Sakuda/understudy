/**
 * Bundles the backend and the UI the way Forge will, to catch syntax errors and missing
 * imports before a deploy. Output goes to a temp folder and is thrown away.
 *   npm run check
 */
import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const out = mkdtempSync(join(tmpdir(), 'understudy-check-'));
const common = { bundle: true, write: true, logLevel: 'warning', metafile: true };
try {
  await build({ ...common, entryPoints: ['src/index.js'], platform: 'node', format: 'esm', target: 'node22', outfile: join(out, 'backend.js') });
  await build({
    ...common,
    entryPoints: ['src/frontend/index.jsx'],
    platform: 'browser',
    format: 'esm',
    jsx: 'automatic',
    loader: { '.js': 'jsx' },
    outfile: join(out, 'ui.js'),
  });

  // UI Kit is CommonJS, so esbuild cannot check named imports: check them by hand.
  const require = createRequire(import.meta.url);
  const src = (await import('node:fs')).readFileSync('src/frontend/index.jsx', 'utf8');
  const names = /import ForgeReconciler, \{([^}]+)\} from '@forge\/react'/.exec(src)[1].split(',').map((s) => s.trim()).filter(Boolean);
  globalThis.window ??= {};
  let reactExports;
  try {
    reactExports = require('@forge/react');
  } catch {
    reactExports = null;
  }
  if (reactExports) {
    const missing = names.filter((n) => !(n in reactExports));
    if (missing.length) throw new Error(`@forge/react has no export named: ${missing.join(', ')}`);
    console.log(`UI Kit imports present: ${names.length}`);
  } else {
    const fsm = await import('node:fs');
    const dts = ['out/index.d.ts', 'out/components/index.d.ts', 'out/components/ui-kit-components.d.ts'].map((f) => fsm.readFileSync(join('node_modules/@forge/react', f), 'utf8')).join('\n');
    const missing = names.filter((n) => n !== 'xcss' && !new RegExp(`\\b${n}\\b`).test(dts));
    if (missing.length) throw new Error(`@forge/react has no export named: ${missing.join(', ')}`);
    console.log(`UI Kit imports present (checked against types): ${names.length}`);
  }
  console.log('Backend and UI bundle cleanly.');

  // The same validator forge lint and forge deploy use (scope names are not checked offline).
  const { validate } = require('@forge/manifest');
  const result = await validate(false);
  if (!result.success) {
    throw new Error(`manifest.yml is invalid:\n${(result.errors ?? []).map((e) => `  - ${e.message}`).join('\n')}`);
  }
  console.log('manifest.yml passes the Forge schema.');
} finally {
  rmSync(out, { recursive: true, force: true });
}
