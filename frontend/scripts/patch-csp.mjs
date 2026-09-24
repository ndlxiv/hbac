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

import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const file = resolve(here, '../dist/index.html');
const PLACEHOLDER = "'sha256-REPLACED_AT_BUILD'";

let html = readFileSync(file, 'utf8');

if (!html.includes(PLACEHOLDER)) {
  console.error(`patch-csp: placeholder ${PLACEHOLDER} not found in dist/index.html`);
  process.exit(1);
}

// Inline scripts only — a <script src=...> has no body to hash.
const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);

if (inline.length === 0) {
  console.error('patch-csp: no inline <script> found; the CSP hash would protect nothing');
  process.exit(1);
}

const hashes = inline
  .map((body) => `'sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}'`)
  .join(' ');

html = html.replace(PLACEHOLDER, hashes);
writeFileSync(file, html);
console.log(`patch-csp: pinned ${inline.length} inline script(s) → ${hashes}`);
