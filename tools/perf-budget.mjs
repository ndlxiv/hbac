#!/usr/bin/env node
/**
 * Size budget for what a first-time visitor downloads, checked against a
 * finished build (frontend/dist). Run after `npm run build`; exits 1 when a
 * budget is exceeded so a deploy stops before shipping a regression.
 *
 * The entry set is read from index.html (the module script, its
 * modulepreloads and the stylesheet), so a member-only screen that slips back
 * into the entry bundle is caught here rather than on a phone.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const BUDGETS = {
  /** gzip KB of JS + CSS in the entry set, what every visitor pays. */
  // 137 since 29/09/2026: the contract's action table grows with each feature; 138 since
  // 30/09/2026, the club header's HBAAC pill and the home page's HBAAC part; 139 since
  // 01/10/2026, the task board's wide-screen layout and projects.create; 141 since 17/10/2026,
  // the accessibility pass (dialog focus, contrast colours); 143 since 17/10/2026, the redesign's
  // layouts, whose Tailwind classes land in the one CSS file every page loads;
  // 145 since 24/10/2026: the live bill signal, the toast's progress bar (Plan BM) and the landing's news cards.
  // 144 since 18/10/2026: "Theo máy" in the theme and opening the account dialog from any screen
  // (Plan BI, +0.6 KB; the dialog itself is its own chunk).
  // 146 since 20/11/2026: signing out on a session ended elsewhere (Plan CE), formatMoney and the status words (Plan BE).
  // 147 since 29/11/2026: every dialog is the native Modal, which now owns Esc and the close before it leaves the page,
  // and the bottom sheet became one (Plan CY 2); 146.1 KB.
  // 150 since 02/12/2026: the session is held by `AuthSession` (token only in the browser, one cache per access context,
  // late answers dropped), which must be in the entry; 149.6 KB.
  entryGzipKB: 150,
  /** gzip KB of any single lazy chunk, except the ones listed below. */
  chunkGzipKB: 40,
  /** Lazy chunks allowed to be big, with their own ceiling (gzip KB). */
  bigChunks: { charts: 115, markdown: 40 },
  /** Bytes of any one file in public/logo. */
  logoKB: 120,
};

export function entryFiles(html) {
  const refs = [...html.matchAll(/(?:src|href)="\/assets\/([^"]+\.(?:js|css))"/g)].map((m) => m[1]);
  return [...new Set(refs)];
}

export function check(dist) {
  const assets = join(dist, 'assets');
  const gz = (f) => gzipSync(readFileSync(join(assets, f))).length / 1024;
  const problems = [];
  const report = [];

  const entry = entryFiles(readFileSync(join(dist, 'index.html'), 'utf8'));
  const entryKB = entry.reduce((a, f) => a + gz(f), 0);
  report.push(`entry (${entry.length} files)`.padEnd(34) + `${entryKB.toFixed(1)} KB gz / ${BUDGETS.entryGzipKB}`);
  if (entryKB > BUDGETS.entryGzipKB) problems.push(`entry bundle ${entryKB.toFixed(1)} KB gz > ${BUDGETS.entryGzipKB}`);

  for (const f of readdirSync(assets).filter((n) => n.endsWith('.js') && !entry.includes(n))) {
    const name = f.replace(/-[\w-]{8}\.js$/, '');
    const limit = BUDGETS.bigChunks[name] ?? BUDGETS.chunkGzipKB;
    const kb = gz(f);
    if (kb > limit) problems.push(`chunk ${f} ${kb.toFixed(1)} KB gz > ${limit}`);
    if (name in BUDGETS.bigChunks) report.push(`lazy ${name}`.padEnd(34) + `${kb.toFixed(1)} KB gz / ${limit}`);
  }

  const logo = join(dist, 'logo');
  for (const f of readdirSync(logo)) {
    const kb = statSync(join(logo, f)).size / 1024;
    if (kb > BUDGETS.logoKB) problems.push(`logo/${f} ${kb.toFixed(0)} KB > ${BUDGETS.logoKB}`);
  }
  return { problems, report };
}

// Run as a script, not imported by its test. Compared as URLs: on Windows `file://${argv[1]}` never
// matched (D:\... against file:///D:/...), so `npm run budget` there checked nothing at all.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dist = process.argv[2] ?? fileURLToPath(new URL('../frontend/dist', import.meta.url));
  const { problems, report } = check(dist);
  console.log(report.join('\n'));
  if (problems.length) {
    console.error(`\nOver budget:\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
  console.log('\nWithin budget.');
}
