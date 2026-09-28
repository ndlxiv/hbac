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

const API = fileURLToPath(new URL('../api/', import.meta.url));
const SOURCE = { db: 'hbac', bucket: 'hbac-media' };
const TARGET = { db: 'hbac-staging', bucket: 'hbac-media-staging', env: 'staging', url: 'https://staging.hbac.io.vn' };
// Settings that belong to the staging Worker, not to the data.
const KEEP_KEYS = ['MAIL_PROVIDER', 'MAIL_FROM_ADDRESS', 'MAIL_FROM_NAME', 'SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASSWORD_ENC', 'RESEND_API_KEY_ENC'];

if (TARGET.db === SOURCE.db || !TARGET.db.endsWith('-staging')) throw new Error(`Từ chối: đích ${TARGET.db} không phải staging.`);

const wrangler = (args) => execFileSync('npx', ['wrangler', ...args], { cwd: API, stdio: ['ignore', 'pipe', 'inherit'] }).toString();
const staging = (sql) => JSON.parse(wrangler(['d1', 'execute', TARGET.db, '--remote', '--env', TARGET.env, '--json', '--command', sql]))[0].results;
const q = (v) => (v === null || v === undefined ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`);

const dir = mkdtempSync(join(tmpdir(), 'hbac-staging-'));
try {
  console.log(`1/5 Xuất ${SOURCE.db} (chỉ đọc)`);
  const dump = join(dir, 'prod.sql');
  wrangler(['d1', 'export', SOURCE.db, '--remote', '--output', dump]);

  console.log('2/5 Giữ cấu hình mail của staging');
  const kept = staging(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'system_config'`).length
    ? staging(`SELECT key, value FROM system_config WHERE key IN (${KEEP_KEYS.map(q).join(', ')})`)
    : [];

  console.log(`3/5 Xoá dữ liệu cũ của ${TARGET.db}`);
  const tables = staging(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'`).map((t) => t.name);
  if (tables.length) {
    const drop = join(dir, 'drop.sql');
    writeFileSync(drop, ['PRAGMA defer_foreign_keys = true;', ...tables.map((t) => `DROP TABLE IF EXISTS "${t}";`)].join('\n'));
    wrangler(['d1', 'execute', TARGET.db, '--remote', '--env', TARGET.env, '--yes', '--file', drop]);
  }

  console.log(`4/5 Nạp bản của production vào ${TARGET.db}`);
  const load = join(dir, 'load.sql');
  const restore = [
    // Production's own mail settings do not work here (see above); staging's come back.
    `DELETE FROM system_config WHERE key IN (${KEEP_KEYS.map(q).join(', ')});`,
    ...kept.map((r) => `INSERT INTO system_config (key, value) VALUES (${q(r.key)}, ${q(r.value)});`),
    `INSERT INTO system_config (key, value) VALUES ('PUBLIC_APP_URL', ${q(TARGET.url)}) ON CONFLICT(key) DO UPDATE SET value = excluded.value;`,
  ];
  writeFileSync(load, ['PRAGMA defer_foreign_keys = true;', readFileSync(dump, 'utf8'), ...restore].join('\n'));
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
  if (!kept.some((r) => r.key === 'SMTP_PASSWORD_ENC' || r.key === 'RESEND_API_KEY_ENC')) {
    console.log('Staging chưa có mật khẩu gửi mail: nhập ở Cài đặt → Email trên staging.hbac.io.vn.');
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
