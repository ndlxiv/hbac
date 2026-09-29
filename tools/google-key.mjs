#!/usr/bin/env node
/**
 * Puts a Google service account's key into the Worker's secrets (Plan AB):
 *   node tools/google-key.mjs ~/Downloads/hbac-sheets-xxxx.json            # production
 *   node tools/google-key.mjs ~/Downloads/hbac-sheets-xxxx.json staging    # staging
 * Reads client_email and private_key from the downloaded JSON and hands each to
 * `wrangler secret put` on its standard input; the key is never printed. Delete
 * the JSON afterwards.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const [file, env] = process.argv.slice(2);
if (!file) {
  console.error('Cách dùng: node tools/google-key.mjs <file khoá .json> [staging]');
  process.exit(1);
}
const key = JSON.parse(readFileSync(file, 'utf8'));
if (key.type !== 'service_account' || !key.client_email || !key.private_key) {
  console.error('File này không phải khoá service account của Google (thiếu client_email hoặc private_key).');
  process.exit(1);
}
const api = fileURLToPath(new URL('../api/', import.meta.url));
for (const [name, value] of [['GOOGLE_SA_EMAIL', key.client_email], ['GOOGLE_SA_KEY', key.private_key]]) {
  execFileSync('npx', ['wrangler', 'secret', 'put', name, ...(env ? ['--env', env] : [])], { cwd: api, input: value, stdio: ['pipe', 'inherit', 'inherit'] });
}
console.log(`\nXong. Chia sẻ mỗi Google Sheet (quyền Xem) cho: ${key.client_email}\nNhớ xoá file khoá vừa tải về.`);
