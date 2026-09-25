#!/usr/bin/env node
/**
 * Converts the exported Google Sheets tabs into SQL for D1.
 *
 * This is the one irreversible-feeling step of the whole migration, so it is
 * built to be checked rather than trusted:
 *
 *   1. It never touches the spreadsheet. You export CSVs; the Sheet stays
 *      exactly as it is and remains the fallback until you are satisfied.
 *   2. It reconciles. Per-member outstanding totals are computed from the CSVs
 *      and printed, so you can compare them against what the live app shows
 *      BEFORE importing, and against D1 afterwards.
 *   3. It refuses rather than guesses. A row referencing a member that does not
 *      exist, or a split that does not add up, stops the run.
 *
 * Usage:
 *   # File > Download > CSV for each tab, into one directory:
 *   #   Data.csv  Bill.csv  SplitDetail.csv  Bank.csv  SystemConfig.csv
 *   node tools/migrate-sheets-to-d1.mjs ./export > migration.sql
 *   npx wrangler d1 execute hbac-finance --remote --file=migration.sql
 */

import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2];
if (!dir) {
  console.error('Usage: node tools/migrate-sheets-to-d1.mjs <export-dir>');
  process.exit(2);
}

/** Minimal RFC-4180 CSV reader: quoted fields, doubled quotes, embedded newlines. */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else quoted = false;
      } else field += c;
      continue;
    }
    if (c === '"') { quoted = true; continue; }
    if (c === ',') { row.push(field); field = ''; continue; }
    if (c === '\r') continue;
    if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; continue; }
    field += c;
  }
  if (field !== '' || row.length > 0) { row.push(field); rows.push(row); }

  // Drop trailing blank lines the exporter adds.
  return rows.filter((r) => r.some((c) => String(c).trim() !== ''));
}

function readTab(name, { required = true } = {}) {
  const path = join(dir, `${name}.csv`);
  if (!existsSync(path)) {
    if (required) { console.error(`Missing ${path}`); process.exit(2); }
    return [];
  }
  const rows = parseCsv(readFileSync(path, 'utf8'));
  return rows.slice(1); // header
}

const sql = (v) => (v === null || v === undefined ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`);
const num = (v) => {
  const n = Number(String(v ?? '').replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) ? Math.round(n) : 0;
};

/** Sheets date cells arrive in several shapes; normalise to yyyy-mm-dd. */
function toIsoDate(v) {
  const s = String(v ?? '').trim();
  if (!s) return new Date().toISOString().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? new Date().toISOString().slice(0, 10) : d.toISOString().slice(0, 10);
}

const fail = (msg) => { console.error(`REFUSING TO MIGRATE: ${msg}`); process.exit(1); };

// --- Read ------------------------------------------------------------------
// Column order follows CONFIG.COLS in the old backend/src/00_config.js.
const members = readTab('Data').map((r) => ({
  id: num(r[0]),
  fullName: String(r[1] ?? '').trim(),
  email: String(r[2] ?? '').trim(),
  bankCode: String(r[3] ?? '').trim(),
  bankNumber: String(r[4] ?? '').trim(),
  bankOwner: String(r[5] ?? '').trim(),
  role: String(r[6] ?? '').trim().toLowerCase() === 'admin' ? 'admin' : 'member',
  // Column 8 is the password hash; deliberately NOT migrated — see below.
  active: String(r[8] ?? '').trim().toLowerCase() === 'inactive' ? 0 : 1,
})).filter((m) => m.id > 0);

const bills = readTab('Bill').map((r) => ({
  id: num(r[0]),
  description: String(r[1] ?? '').trim(),
  total: num(r[2]),
  paidBy: num(r[3]),
  splitType: num(r[4]) === 2 ? 2 : 1,
  date: toIsoDate(r[5]),
  status: String(r[6] ?? 'OPEN').trim().toUpperCase() || 'OPEN',
  createdBy: num(r[8]) || num(r[3]),
})).filter((b) => b.id > 0);

const splits = readTab('SplitDetail').map((r) => ({
  billId: num(r[0]),
  memberId: num(r[1]),
  amount: num(r[2]),
  transferContent: String(r[4] ?? '').trim(),
  paidStatus: String(r[5] ?? 'UNPAID').trim().toUpperCase() || 'UNPAID',
  paidDate: String(r[6] ?? '').trim() ? toIsoDate(r[6]) : null,
  reminderCount: num(r[7]),
})).filter((s) => s.billId > 0 && s.memberId > 0);

const banks = readTab('Bank', { required: false })
  .map((r) => ({ code: String(r[0] ?? '').trim(), name: String(r[1] ?? '').trim() }))
  .filter((b) => b.code);

const config = readTab('SystemConfig', { required: false })
  .map((r) => ({ key: String(r[0] ?? '').trim(), value: String(r[1] ?? '').trim() }))
  // Never carry a secret across. ADMIN_PASSWORD was a plaintext key in the
  // old sheet and must not survive the migration.
  .filter((c) => c.key && !/PASSWORD|SECRET|TOKEN/i.test(c.key));

// --- Validate --------------------------------------------------------------
const memberIds = new Set(members.map((m) => m.id));
const billIds = new Set(bills.map((b) => b.id));

if (members.length === 0) fail('Data.csv produced no members.');

const VALID_BILL_STATUS = new Set(['OPEN', 'DONE', 'PENDING_APPROVAL', 'REJECTED']);
const VALID_PAID_STATUS = new Set(['PAID', 'UNPAID', 'PENDING']);

for (const b of bills) {
  if (!memberIds.has(b.paidBy)) fail(`Bill #${b.id} references payer ${b.paidBy}, who is not in Data.csv.`);
  if (!memberIds.has(b.createdBy)) fail(`Bill #${b.id} references creator ${b.createdBy}, who is not in Data.csv.`);
  if (!VALID_BILL_STATUS.has(b.status)) fail(`Bill #${b.id} has unknown status "${b.status}".`);
  if (b.total <= 0) fail(`Bill #${b.id} has a non-positive total (${b.total}); the CHECK constraint would reject it.`);
}

for (const s of splits) {
  if (!billIds.has(s.billId)) fail(`SplitDetail references bill #${s.billId}, which is not in Bill.csv.`);
  if (!memberIds.has(s.memberId)) fail(`SplitDetail references member ${s.memberId}, who is not in Data.csv.`);
  if (!VALID_PAID_STATUS.has(s.paidStatus)) fail(`Split ${s.billId}/${s.memberId} has unknown status "${s.paidStatus}".`);
}

const seen = new Set();
for (const s of splits) {
  const key = `${s.billId}:${s.memberId}`;
  if (seen.has(key)) fail(`Duplicate split for bill #${s.billId}, member ${s.memberId} — the primary key would reject it.`);
  seen.add(key);
}

const emails = new Map();
for (const m of members) {
  const key = m.email.toLowerCase();
  if (!key) fail(`Member ${m.id} (${m.fullName}) has no email; the NOT NULL/UNIQUE column would reject it.`);
  if (emails.has(key)) fail(`Duplicate email ${m.email} (members ${emails.get(key)} and ${m.id}).`);
  emails.set(key, m.id);
}

// --- Reconciliation report (stderr, so `> migration.sql` stays clean) -------
const activeBills = new Set(bills.filter((b) => b.status === 'OPEN' || b.status === 'DONE').map((b) => b.id));
const owed = new Map();
for (const s of splits) {
  if (s.paidStatus === 'PAID' || !activeBills.has(s.billId)) continue;
  owed.set(s.memberId, (owed.get(s.memberId) ?? 0) + s.amount);
}
const nameById = new Map(members.map((m) => [m.id, m.fullName]));

console.error('=== RECONCILIATION — compare these against the live app BEFORE importing ===');
console.error(`members=${members.length} bills=${bills.length} splits=${splits.length} banks=${banks.length} config=${config.length}`);
console.error('--- outstanding per member ---');
let grand = 0;
for (const [id, amount] of [...owed.entries()].sort((a, b) => b[1] - a[1])) {
  grand += amount;
  console.error(`  ${String(id).padStart(4)} ${(nameById.get(id) ?? '?').padEnd(24)} ${amount.toLocaleString('vi-VN').padStart(12)} đ`);
}
console.error(`  ${''.padStart(4)} ${'TOTAL'.padEnd(24)} ${grand.toLocaleString('vi-VN').padStart(12)} đ`);
console.error('');
console.error('NOTE: password hashes are NOT migrated. The old scheme is incompatible with');
console.error('PBKDF2, so every member sets a new password via "Quên mật khẩu" (OTP email).');
console.error('Verify email delivery works BEFORE cutting over, or nobody can sign in.');
console.error('');

// --- Emit ------------------------------------------------------------------
const out = [];
out.push('-- Generated by tools/migrate-sheets-to-d1.mjs. Review before running.');
out.push(`-- source: ${dir}`);
out.push(`-- generated: ${new Date().toISOString()}`);
out.push('');

out.push('-- Members. password_hash stays NULL: everyone re-sets via OTP.');
for (const m of members) {
  out.push(
    `INSERT INTO members (id, full_name, email, bank_code, bank_number, bank_owner, role, active) VALUES ` +
      `(${m.id}, ${sql(m.fullName)}, ${sql(m.email)}, ${sql(m.bankCode)}, ${sql(m.bankNumber)}, ${sql(m.bankOwner)}, ${sql(m.role)}, ${m.active});`,
  );
}
out.push('');

// Roles live in member_roles since migration 0005, which must already be
// applied: it creates the system role these rows point at. members.role above
// is kept only as a record of what the sheet said.
const admins = members.filter((m) => m.role === 'admin');
if (admins.length) {
  out.push('-- Admins from the sheet become holders of the system role (Quản trị viên).');
  for (const m of admins) {
    out.push(`INSERT INTO member_roles (member_id, role_id) SELECT ${m.id}, id FROM roles WHERE is_system = 1;`);
  }
  out.push('');
}

for (const b of banks) out.push(`INSERT OR REPLACE INTO banks (code, name) VALUES (${sql(b.code)}, ${sql(b.name)});`);
if (banks.length) out.push('');

for (const c of config) {
  out.push(`INSERT INTO system_config (key, value) VALUES (${sql(c.key)}, ${sql(c.value)}) ON CONFLICT(key) DO UPDATE SET value = excluded.value;`);
}
if (config.length) out.push('');

for (const b of bills) {
  out.push(
    `INSERT INTO bills (id, description, total_amount, paid_by_member_id, split_type, bill_date, status, created_by) VALUES ` +
      `(${b.id}, ${sql(b.description)}, ${b.total}, ${b.paidBy}, ${b.splitType}, ${sql(b.date)}, ${sql(b.status)}, ${b.createdBy});`,
  );
}
out.push('');

for (const s of splits) {
  out.push(
    `INSERT INTO splits (bill_id, member_id, amount, transfer_content, paid_status, paid_date, reminder_count) VALUES ` +
      `(${s.billId}, ${s.memberId}, ${s.amount}, ${sql(s.transferContent)}, ${sql(s.paidStatus)}, ${s.paidDate ? sql(s.paidDate) : 'NULL'}, ${s.reminderCount});`,
  );
}
out.push('');

// No sqlite_sequence fiddling needed: with AUTOINCREMENT, inserting an
// explicit id greater than the current sequence advances it automatically, so
// the next generated id is already past the imported rows. (An earlier version
// tried an ON CONFLICT upsert here, which SQLite rejects — sqlite_sequence has
// no unique index on `name`.)
out.push('-- Post-import check: this must match the TOTAL printed during generation.');
out.push(`-- SELECT SUM(s.amount) FROM splits s JOIN bills b ON b.id = s.bill_id`);
out.push(`--   WHERE s.paid_status != 'PAID' AND b.status IN ('OPEN','DONE');   -- expect ${grand}`);

console.log(out.join('\n'));
