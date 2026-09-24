#!/usr/bin/env node
/**
 * Generates backend/src/98_actions.generated.js from shared/contract.
 *
 * Apps Script has no module system and cannot import TypeScript, so the contract
 * is projected into a plain global object that 99_router.js dispatches against.
 *
 *   npm run gen:router          # write the file
 *   npm run check:contract      # exit 1 if the file is stale (used by CI)
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const OUT = resolve(root, 'backend/src/98_actions.generated.js');

const { ACTIONS } = await import(
  resolve(root, 'shared/contract/dist/actions.js')
).catch(() => {
  console.error('shared/contract is not built. Run: npm run build -w @hbac/contract');
  process.exit(2);
});

const entries = Object.entries(ACTIONS);

const rows = entries
  .map(([name, spec]) => {
    const token = spec.tokenArg === null ? 'null' : JSON.stringify(spec.tokenArg);
    return `  ${name}: { argc: ${spec.args.length}, auth: '${spec.auth}', tokenArg: ${token} }`;
  })
  .join(',\n');

const body = `/**
 * GENERATED FILE — DO NOT EDIT.
 * Source: shared/contract/src/actions.ts
 * Regenerate: npm run gen:router
 *
 * ${entries.length} actions. 99_router.js reads this to dispatch and to enforce
 * auth before the handler runs, so a handler can no longer be reached by
 * forgetting its own requireAdminToken_ call.
 */

var ACTION_SPECS = {
${rows}
};
`;

if (process.argv.includes('--check')) {
  let current = '';
  try { current = readFileSync(OUT, 'utf8'); } catch { /* missing counts as drift */ }
  if (current !== body) {
    console.error(
      'API contract drift: backend/src/98_actions.generated.js is stale.\n' +
      'Run `npm run gen:router` and commit the result.',
    );
    process.exit(1);
  }
  console.log(`contract in sync (${entries.length} actions)`);
} else {
  writeFileSync(OUT, body);
  console.log(`wrote ${OUT} (${entries.length} actions)`);
}
