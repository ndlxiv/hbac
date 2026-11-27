#!/usr/bin/env node
/**
 * Copies production into staging (Plan V): `npm run staging:refresh`.
 *
 * Reads production (an export, which changes nothing) and writes staging only:
 * the database it replaces is named in one place below and checked before
 * anything is dropped. Staging keeps its own mail settings, because the SMTP
 * password production stores is encrypted with production's key and cannot be
 * read there, and its own PUBLIC_APP_URL, so links in its mail stay on staging.
 * Article images are copied from bucket to bucket. The export holds members'
 * personal data: it lives in a temporary folder and is deleted at the end.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { orderDump, parentsFirst } from './dump-order.mjs';

const API = fileURLToPath(new URL('../api/', import.meta.url));
const SOURCE = { db: 'hbac', bucket: 'hbac-media' };
const TARGET = { db: 'hbac-staging', bucket: 'hbac-media-staging', env: 'staging', url: 'https://staging.hbac.io.vn' };
// Staging has its own sending accounts. Never carry production credentials or account order across.
const ACCOUNT_KEYS = ['MAIL_PROVIDER', 'MAIL_FROM_ADDRESS', 'MAIL_FROM_NAME', 'SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASSWORD_ENC', 'RESEND_API_KEY_ENC', 'MAIL_DAILY_BUDGET'];
const KEEP_KEYS = ['MAIL_ACCOUNTS', 'MAIL_SYSTEM_ACCOUNT', 'MAIL_SYSTEM_FROM_NAME', 'MAIL_REPLY_INBOX', 'MAIL_REPLY_FORWARD_TO', ...ACCOUNT_KEYS];
const ACCOUNT_COLUMNS = ['provider', 'from_address', 'from_name', 'smtp_host', 'smtp_port', 'smtp_user', 'smtp_password_enc', 'resend_api_key_enc', 'daily_budget'];

if (TARGET.db === SOURCE.db || !TARGET.db.endsWith('-staging')) throw new Error(`Từ chối: đích ${TARGET.db} không phải staging.`);

const wrangler = (args) => execFileSync('npx', ['wrangler', ...args], { cwd: API, stdio: ['ignore', 'pipe', 'inherit'] }).toString();
const staging = (sql) => JSON.parse(wrangler(['d1', 'execute', TARGET.db, '--remote', '--env', TARGET.env, '--json', '--command', sql]))[0].results;
const q = (v) => (v === null || v === undefined ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`);
const MAIL_CONFIG_FILTER = [
  `key IN (${KEEP_KEYS.map(q).join(', ')})`,
  ...[...ACCOUNT_KEYS, 'MAIL_ACCOUNT_ENABLED'].map((key) => `key GLOB ${q(`${key}_[0-9]*`)}`),
].join(' OR ');

const dir = mkdtempSync(join(tmpdir(), 'hbac-staging-'));
try {
  console.log(`1/5 Xuất ${SOURCE.db} (chỉ đọc)`);
  const dump = join(dir, 'prod.sql');
  wrangler(['d1', 'export', SOURCE.db, '--remote', '--output', dump]);

  console.log('2/5 Giữ cấu hình mail của staging');
  const kept = staging(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'system_config'`).length
    ? staging(`SELECT key, value FROM system_config WHERE ${MAIL_CONFIG_FILTER}`)
    : [];

  const accounts = staging("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'mail_accounts'").length
    ? staging(`SELECT id, enabled, ${ACCOUNT_COLUMNS.join(', ')} FROM mail_accounts`)
    : [];
  const exported = readFileSync(dump, 'utf8');
  const hasAccountTable = /CREATE TABLE(?: IF NOT EXISTS)? ["`]?mail_accounts["`]?\s*\(/i.test(exported);
  const configRows = new Map(kept.map(({ key, value }) => [key, value]));
  const legacyCapacity = !hasAccountTable || /id BETWEEN 1 AND 6/i.test(exported);
  const tableRows = accounts.filter((row) => hasAccountTable && (!legacyCapacity || row.id <= 6));
  for (const row of accounts) {
    if (!tableRows.includes(row)) {
      ACCOUNT_KEYS.forEach((key, index) => configRows.set(row.id === 1 ? key : `${key}_${row.id}`, row[ACCOUNT_COLUMNS[index]]));
      configRows.set(`MAIL_ACCOUNT_ENABLED_${row.id}`, String(row.enabled));
    }
  }

  console.log(`3/5 Xoá dữ liệu cũ của ${TARGET.db}`);
  const schema = staging(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'`).map((t) => t.sql);
  // Children first: dropping a table others still point at breaks their foreign keys.
  const tables = parentsFirst(schema).reverse();
  if (tables.length) {
    const drop = join(dir, 'drop.sql');
    writeFileSync(drop, ['PRAGMA defer_foreign_keys = true;', ...tables.map((t) => `DROP TABLE IF EXISTS "${t}";`)].join('\n'));
    wrangler(['d1', 'execute', TARGET.db, '--remote', '--env', TARGET.env, '--yes', '--file', drop]);
  }

  console.log(`4/5 Nạp bản của production vào ${TARGET.db}`);
  const load = join(dir, 'load.sql');
  const restore = [
    `DELETE FROM system_config WHERE ${MAIL_CONFIG_FILTER};`,
    ...[...configRows].map(([key, value]) => `INSERT INTO system_config (key, value) VALUES (${q(key)}, ${q(value)});`),
    ...(hasAccountTable ? [
      'DELETE FROM mail_accounts;',
      ...tableRows.map((row) => `INSERT INTO mail_accounts (id, enabled, ${ACCOUNT_COLUMNS.join(', ')})
        VALUES (${[row.id, row.enabled, ...ACCOUNT_COLUMNS.map((column) => row[column])].map(q).join(', ')});`),
    ] : []),
    `INSERT INTO system_config (key, value) VALUES ('PUBLIC_APP_URL', ${q(TARGET.url)}) ON CONFLICT(key) DO UPDATE SET value = excluded.value;`,
  ];
  // The export fills tables alphabetically, children before parents: D1 refuses it as is.
  writeFileSync(load, [orderDump(exported), ...restore].join('\n'));
  wrangler(['d1', 'execute', TARGET.db, '--remote', '--env', TARGET.env, '--yes', '--file', load]);

  console.log('5/5 Chép ảnh bài viết');
  const keys = staging('SELECT key FROM media').map((r) => r.key);
  for (const key of keys) {
    const file = join(dir, 'obj');
    wrangler(['r2', 'object', 'get', `${SOURCE.bucket}/${key}`, '--remote', '--file', file]);
    wrangler(['r2', 'object', 'put', `${TARGET.bucket}/${key}`, '--remote', '--file', file]);
  }

  const [n] = staging('SELECT (SELECT COUNT(*) FROM members) AS members, (SELECT COUNT(*) FROM bills) AS bills');
  console.log(`Xong: staging có ${n.members} thành viên, ${n.bills} bill, ${keys.length} ảnh; giữ ${kept.length} dòng cấu hình mail.`);
  if (!kept.some((r) => /^(SMTP_PASSWORD_ENC|RESEND_API_KEY_ENC)(_|$)/.test(r.key) && r.value)
      && !accounts.some((r) => r.smtp_password_enc || r.resend_api_key_enc)) {
    console.log('Staging chưa có mật khẩu gửi mail: nhập lại ở Cài đặt → Email trên staging.hbac.io.vn.');
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
