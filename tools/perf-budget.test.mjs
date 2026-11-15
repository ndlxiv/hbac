import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { BUDGETS, check, entryFiles } from './perf-budget.mjs';

test('entryFiles reads the module script, preloads and stylesheet', () => {
  const html = `<script type="module" src="/assets/index-a1b2c3d4.js"></script>
    <link rel="modulepreload" href="/assets/react-a1b2c3d4.js">
    <link rel="stylesheet" href="/assets/index-a1b2c3d4.css">
    <link rel="icon" href="/logo/favicon-64.png">`;
  assert.deepEqual(entryFiles(html), ['index-a1b2c3d4.js', 'react-a1b2c3d4.js', 'index-a1b2c3d4.css']);
});

function fakeDist({ entryBytes = 10, lazyBytes = 10, logoBytes = 10 }) {
  const dist = mkdtempSync(join(tmpdir(), 'budget-'));
  mkdirSync(join(dist, 'assets'));
  mkdirSync(join(dist, 'logo'));
  // Random bytes do not compress, so gzip size tracks the byte count.
  const junk = (n) => Buffer.from(Array.from({ length: n }, () => Math.floor(Math.random() * 256)));
  writeFileSync(join(dist, 'index.html'), '<script type="module" src="/assets/index-AbCd1234.js"></script>');
  writeFileSync(join(dist, 'assets', 'index-AbCd1234.js'), junk(entryBytes));
  writeFileSync(join(dist, 'assets', 'Portal-AbCd1234.js'), junk(lazyBytes));
  writeFileSync(join(dist, 'logo', 'ava.webp'), junk(logoBytes));
  return dist;
}

test('a small build passes', () => {
  assert.deepEqual(check(fakeDist({})).problems, []);
});

test('an oversized entry, lazy chunk or logo is reported', () => {
  // Past each budget as it stands (a fixed 140 KB stopped being over when the entry budget rose to 145).
  const { problems } = check(fakeDist({ entryBytes: (BUDGETS.entryGzipKB + 5) * 1024, lazyBytes: 45 * 1024, logoBytes: 130 * 1024 }));
  assert.equal(problems.length, 3);
  assert.match(problems[0], /^entry bundle/);
  assert.match(problems.join('\n'), /Portal-AbCd1234\.js/);
  assert.match(problems.join('\n'), /logo\/ava\.webp/);
});
