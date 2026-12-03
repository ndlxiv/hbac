import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { fixtureSql, receipt, receiptKey } from './staging-refresh.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));

test('staging fixtures load locally, retain QA edits on retry and contain only synthetic records', (t) => {
  const state = mkdtempSync(join(tmpdir(), 'hbac-staging-test-'));
  t.after(() => rmSync(state, { recursive: true, force: true }));
  const node = (args) => execFileSync(process.execPath, args, {
    cwd: root, encoding: 'utf8', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
  });
  const seed = () => node(['tools/staging-refresh.mjs', '--local', state]);
  const wrangler = (...args) => node([
    'node_modules/wrangler/bin/wrangler.js', ...args, '--config', 'api/wrangler.toml',
    '--env', 'staging', '--local', '--persist-to', state,
  ]);
  const query = (sql) => JSON.parse(wrangler('d1', 'execute', 'hbac-staging', '--json', '--command', sql))[0].results;

  seed();
  query("UPDATE splits SET paid_status = 'PENDING' WHERE member_id = (SELECT id FROM members WHERE email = 'member@hbac-fixture.invalid')");
  seed();
  assert.deepEqual(query(`SELECT COUNT(*) AS members, COUNT(password_hash) AS credentials
    FROM members WHERE email LIKE '%@hbac-fixture.invalid'`), [{ members: 2, credentials: 0 }]);
  assert.deepEqual(query(`SELECT b.kind, b.total_amount AS amount, COUNT(s.member_id) AS shares,
    COALESCE(SUM(s.amount), 0) AS split_total, COUNT(CASE WHEN s.paid_status = 'PENDING' THEN 1 END) AS pending
    FROM bills b LEFT JOIN splits s ON s.bill_id = b.id GROUP BY b.id ORDER BY b.kind`), [
    { kind: 'reimburse', amount: 100000, shares: 0, split_total: 0, pending: 0 },
    { kind: 'split', amount: 100000, shares: 2, split_total: 100000, pending: 1 },
  ]);
  assert.deepEqual(query('SELECT key, size FROM bill_attachments'), [{ key: receiptKey, size: receipt.length }]);
  const downloaded = join(state, 'downloaded.png');
  wrangler('r2', 'object', 'get', `hbac-media-staging/${receiptKey}`, '--file', downloaded);
  assert.deepEqual(readFileSync(downloaded), receipt);

  const fixture = join(state, 'source-shaped.sql');
  writeFileSync(fixture, fixtureSql([
    { kind: 'split', status: 'PENDING_APPROVAL', description: 'private@example.test', total_amount: 1234567 },
    { kind: 'unexpected', status: 'OPEN' },
  ]));
  wrangler('d1', 'execute', 'hbac-staging', '--file', fixture, '--yes');
  assert.deepEqual(query("SELECT kind, status, description, total_amount, opened_at FROM bills WHERE status = 'PENDING_APPROVAL'"), [
    { kind: 'split', status: 'PENDING_APPROVAL', description: '[HBAC QA] split / PENDING_APPROVAL', total_amount: 100000, opened_at: null },
  ]);
  assert.equal(query('SELECT COUNT(*) AS count FROM bills')[0].count, 3);
});

// Plan DV: a webhook channel holds a bot token or a webhook address that can post to a real chat. Staging has its own
// channels, made by hand there; the refresh never carries production's, and never touches the tables.
test('the staging refresh neither reads nor writes webhook channels or their queue', () => {
  const script = readFileSync(join(root, 'tools/staging-refresh.mjs'), 'utf8');
  const sql = fixtureSql([{ kind: 'split', status: 'OPEN' }]);
  for (const text of [script, sql]) assert.doesNotMatch(text, /webhook_(channels|outbox)/i);
});
