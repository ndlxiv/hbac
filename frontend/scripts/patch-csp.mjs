#!/usr/bin/env node
/**
 * Replaces the CSP placeholder in dist/index.html with the real sha256 of the
 * inline theme script.
 *
 * That script has to be inline — it runs before first paint to avoid a flash of
 * the wrong theme — and a static host cannot issue per-request nonces. Hashing
 * it at build time is what lets script-src stay strict instead of falling back
 * to 'unsafe-inline'.
 *
 * Fails the build if the placeholder is missing or no inline script is found,
 * because silently shipping a CSP that blocks its own script would show every
 * visitor a flash, and silently shipping 'unsafe-inline' would lose the
 * protection without anyone noticing.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pinInlineScripts } from './csp-hash.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const file = resolve(here, '../dist/index.html');

const out = pinInlineScripts(readFileSync(file, 'utf8'));
if (out.error) {
  console.error(`patch-csp: ${out.error}`);
  process.exit(1);
}
writeFileSync(file, out.html);
console.log(`patch-csp: pinned ${out.count} inline script(s) → ${out.hashes}`);
