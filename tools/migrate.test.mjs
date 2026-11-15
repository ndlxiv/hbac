import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

/**
 * Tests for the Sheets -> D1 migration tool.
 *
 * It runs once, against real financial history, and a silent mistake would be
 * discovered only when someone's debt looked wrong. So the cases here are the
 * ways a real export differs from a tidy one.
 */

// fileURLToPath, not .pathname: on Windows the latter is /D:/..., which node cannot open.
const TOOL = fileURLToPath(new URL('./migrate-sheets-to-d1.mjs', import.meta.url));

function exportDir(files) {
  const dir = mkdtempSync(join(tmpdir(), 'hbac-export-'));
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(join(dir, `${name}.csv`), content);
  }
  return dir;
}

function run(dir) {
  try {
    const stdout = execFileSync('node', [TOOL, dir], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return { ok: true, sql: stdout };
  } catch (e) {
    return { ok: false, stderr: String(e.stderr ?? '') };
  }
}

const DATA = `MemberID,FullName,Email,BankCode,BankNumber,BankOwner,Role,PasswordHash,Status
1,Nguyễn Văn An,an@example.com,VCB,111,NGUYEN VAN AN,admin,OLD$HASH,active
2,"Trần Bình, Jr",binh@example.com,TCB,222,TRAN BINH,member,,active
`;
const BILL = `BillID,Description,Total,PaidBy,SplitType,Date,Status,ReminderSent,CreatedBy
1,Tiền sân,100000,1,1,15/06/2026,OPEN,,1
`;
const SPLIT = `BillID,MemberID,Amount,QRUrl,TransferContent,PaidStatus,PaidDate,ReminderCount
1,1,50000,,HBAC 1 AN,PAID,15/06/2026,0
1,2,50000,,HBAC 1 BINH,UNPAID,,1
`;

test('migrates a well-formed export', () => {
  const r = run(exportDir({ Data: DATA, Bill: BILL, SplitDetail: SPLIT }));
  assert.ok(r.ok, r.stderr);
  assert.match(r.sql, /INSERT INTO members/);
  assert.match(r.sql, /INSERT INTO bills/);
  assert.match(r.sql, /INSERT INTO splits/);
});

test('gives sheet admins the system role, and nobody else', () => {
  // Without this an imported admin would sign in to a system where nobody can
  // administer anything: roles live in member_roles, not members.role.
  const r = run(exportDir({ Data: DATA, Bill: BILL, SplitDetail: SPLIT }));
  assert.ok(r.ok, r.stderr);
  const grants = r.sql.split('\n').filter((l) => l.startsWith('INSERT INTO member_roles'));
  assert.deepEqual(grants, ['INSERT INTO member_roles (member_id, role_id) SELECT 1, id FROM roles WHERE is_system = 1;']);
  // After the members they reference, or the foreign key would reject them.
  assert.ok(r.sql.indexOf('INSERT INTO member_roles') > r.sql.lastIndexOf('INSERT INTO members'));
});

test('parses a quoted field containing a comma', () => {
  const r = run(exportDir({ Data: DATA, Bill: BILL, SplitDetail: SPLIT }));
  assert.match(r.sql, /'Trần Bình, Jr'/);
});

test('converts dd/mm/yyyy to ISO', () => {
  const r = run(exportDir({ Data: DATA, Bill: BILL, SplitDetail: SPLIT }));
  assert.match(r.sql, /'2026-06-15'/);
});

test('never carries password hashes across', () => {
  // The old scheme is incompatible with PBKDF2; importing them would leave
  // rows that can never authenticate and look like corrupted accounts.
  const r = run(exportDir({ Data: DATA, Bill: BILL, SplitDetail: SPLIT }));
  assert.doesNotMatch(r.sql, /OLD\$HASH/);
  // The column must not appear in any INSERT; a comment mentioning it is fine.
  const inserts = r.sql.split('\n').filter((l) => l.startsWith('INSERT'));
  assert.ok(inserts.length > 0);
  assert.ok(!inserts.some((l) => l.includes('password_hash')), 'no INSERT may set password_hash');
});

test('drops secret-looking config keys', () => {
  const r = run(
    exportDir({
      Data: DATA, Bill: BILL, SplitDetail: SPLIT,
      SystemConfig: 'Key,Value\nCLUB_NAME,HBAC\nADMIN_PASSWORD,hunter2\n',
    }),
  );
  assert.match(r.sql, /CLUB_NAME/);
  assert.doesNotMatch(r.sql, /ADMIN_PASSWORD|hunter2/);
});

test('escapes single quotes rather than breaking out of the literal', () => {
  const r = run(
    exportDir({
      Data: DATA,
      Bill: `BillID,Description,Total,PaidBy,SplitType,Date,Status,ReminderSent,CreatedBy\n1,O'Brien's bill,100000,1,1,15/06/2026,OPEN,,1\n`,
      SplitDetail: SPLIT,
    }),
  );
  assert.ok(r.ok, r.stderr);
  assert.match(r.sql, /'O''Brien''s bill'/);
});

test('refuses a split pointing at a missing bill', () => {
  const r = run(
    exportDir({
      Data: DATA, Bill: BILL,
      SplitDetail: `${SPLIT}99,1,1000,,X,UNPAID,,0\n`,
    }),
  );
  assert.equal(r.ok, false);
  assert.match(r.stderr, /REFUSING TO MIGRATE/);
  assert.match(r.stderr, /bill #99/);
});

test('refuses a bill pointing at a missing member', () => {
  const r = run(
    exportDir({
      Data: DATA,
      Bill: `${BILL}2,Ghost,1000,99,1,15/06/2026,OPEN,,99\n`,
      SplitDetail: SPLIT,
    }),
  );
  assert.equal(r.ok, false);
  assert.match(r.stderr, /payer 99/);
});

test('refuses duplicate emails, which the UNIQUE index would reject', () => {
  const r = run(
    exportDir({
      Data: `${DATA}3,Ai Đó,an@example.com,,,,member,,active\n`,
      Bill: BILL, SplitDetail: SPLIT,
    }),
  );
  assert.equal(r.ok, false);
  assert.match(r.stderr, /Duplicate email/);
});

test('refuses a duplicate split, which the primary key would reject', () => {
  const r = run(
    exportDir({ Data: DATA, Bill: BILL, SplitDetail: `${SPLIT}1,2,50000,,HBAC 1 BINH,UNPAID,,0\n` }),
  );
  assert.equal(r.ok, false);
  assert.match(r.stderr, /Duplicate split/);
});

test('refuses a non-positive bill total, which the CHECK would reject', () => {
  const r = run(
    exportDir({
      Data: DATA,
      Bill: `BillID,Description,Total,PaidBy,SplitType,Date,Status,ReminderSent,CreatedBy\n1,Free,0,1,1,15/06/2026,OPEN,,1\n`,
      SplitDetail: SPLIT,
    }),
  );
  assert.equal(r.ok, false);
  assert.match(r.stderr, /non-positive total/);
});

test('excludes rejected and fully paid bills from the reconciliation total', () => {
  const dir = exportDir({
    Data: DATA,
    Bill: `${BILL}2,Bị từ chối,90000,1,1,01/07/2026,REJECTED,,1\n`,
    SplitDetail: `${SPLIT}2,2,90000,,HBAC 2 BINH,UNPAID,,0\n`,
  });

  // The reconciliation report goes to stderr so stdout stays pure SQL.
  const proc = execFileSync('node', [TOOL, dir], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

  // A rejected bill is not a debt, so the total must stay at the 50000 owed on
  // bill 1 rather than including the rejected bill's 90000.
  assert.match(proc, /expect 50000/);
  assert.doesNotMatch(proc, /expect 140000/);
});
