#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const target = 'hbac-staging';
const bucket = 'hbac-media-staging';
const memberNames = ['QA Fixture Payer', 'QA Fixture Member'];
export const fixtureEmails = ['payer@hbac-fixture.invalid', 'member@hbac-fixture.invalid'];
// The one-pixel receipt from e2e/tests/bills-ar.spec.ts.
export const receipt = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
export const receiptKey = `receipt/${createHash('sha256').update(receipt).digest('hex').slice(0, 32)}.png`;

const kinds = ['split', 'reimburse'];
const statuses = ['OPEN', 'PENDING_APPROVAL'];
// Production returns only the presence of common workflow shapes. No IDs, counts, text or amounts.
const shapeQuery = `SELECT kind, status FROM bills
  WHERE kind IN ('split', 'reimburse') AND status IN ('OPEN', 'PENDING_APPROVAL')
  GROUP BY kind, status HAVING COUNT(*) >= 5`;

const literal = (value) => `'${value.replaceAll("'", "''")}'`;
const identity = (index) => `email = ${literal(fixtureEmails[index])} AND full_name = ${literal(memberNames[index])}`;
const id = (index) => `(SELECT id FROM members WHERE ${identity(index)})`;
const now = "datetime('now', '+7 hours')";

export function fixtureSql(shapes = []) {
  const fixtures = [
    { kind: 'split', status: 'OPEN', name: 'Khoản chung' },
    { kind: 'reimburse', status: 'OPEN', name: 'Hoàn ứng' },
  ];
  for (const kind of kinds) {
    for (const status of statuses) {
      if (shapes.some((shape) => shape.kind === kind && shape.status === status)) {
        fixtures.push({ kind, status, name: `${kind} / ${status}` });
      }
    }
  }
  const statements = memberNames.flatMap((name, index) => [
    `INSERT INTO members (full_name, email, bank_code, bank_number, bank_owner, gen_id)
     VALUES (${literal(name)}, ${literal(fixtureEmails[index])}, 'VCB', '0000000000', ${literal(name.toUpperCase())},
             (SELECT id FROM generations WHERE status = 'current'))
     ON CONFLICT(email) DO NOTHING;`,
    `INSERT INTO member_gens (member_id, gen_id)
     SELECT id, gen_id FROM members WHERE ${identity(index)} AND gen_id IS NOT NULL
     ON CONFLICT DO NOTHING;`,
  ]);

  for (const { kind, status, name } of fixtures) {
    const description = literal(`[HBAC QA] ${name}`);
    const bill = `SELECT id FROM bills WHERE description = ${description} AND created_by = ${id(0)} AND kind = '${kind}'`;
    statements.push(`INSERT INTO bills (description, total_amount, paid_by_member_id, split_type, bill_date, status, created_by, kind, opened_at)
      SELECT ${description}, 100000, ${id(0)}, 1, date(${now}), '${status}', ${id(0)}, '${kind}', ${status === 'OPEN' ? now : 'NULL'}
      WHERE ${id(0)} IS NOT NULL AND ${id(1)} IS NOT NULL AND NOT EXISTS (${bill});`);
    if (kind === 'split') {
      statements.push(`INSERT INTO splits (bill_id, member_id, amount, transfer_content)
        SELECT b.id, m.id, 50000, 'HBAC QA' FROM (${bill}) b CROSS JOIN members m
        WHERE ((${identity(0)}) OR (${identity(1)}))
          AND NOT EXISTS (SELECT 1 FROM splits WHERE bill_id = b.id);`);
    } else {
      statements.push(`INSERT INTO bill_attachments (bill_id, key, content_type, size, name, uploaded_by)
        SELECT b.id, '${receiptKey}', 'image/png', ${receipt.length}, 'fixture-qa.png', ${id(0)}
        FROM (${bill}) b WHERE NOT EXISTS (SELECT 1 FROM bill_attachments WHERE bill_id = b.id AND key = '${receiptKey}');`);
    }
  }
  return statements.join('\n');
}

function run(args) {
  const local = args.length === 2 && args[0] === '--local' && args[1] && !args[1].startsWith('-');
  const fromProduction = args.length === 1 && args[0] === '--from-production';
  if (args.length && !local && !fromProduction) {
    throw new Error('Dùng staging:refresh [--local <thư-mục-trạng-thái> | --from-production].');
  }
  const wrangler = (argv, output = "ignore") => execFileSync(process.execPath, [
    join(root, 'node_modules/wrangler/bin/wrangler.js'), ...argv, '--config', join(root, 'api/wrangler.toml'),
  ], { stdio: ['ignore', output, 'inherit'], env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } })?.toString();
  const mode = local ? ['--local', '--persist-to', args[1]] : ['--remote'];
  const dest = ['--env', 'staging', ...mode];
  const query = (db, flags, sql) => JSON.parse(wrangler(['d1', 'execute', db, ...flags, '--json', '--command', sql], 'pipe'))[0].results;
  const shapes = fromProduction ? query('hbac', ['--env=', '--remote'], shapeQuery) : [];
  if (local) wrangler(['d1', 'migrations', 'apply', target, ...dest]);
  const members = query(target, dest, `SELECT COUNT(*) AS conflicts FROM members
    WHERE email IN (${fixtureEmails.map(literal).join(', ')}) AND NOT ((${identity(0)}) OR (${identity(1)}))`);
  if (members[0].conflicts) throw new Error('Email fixture trùng với thành viên khác trong staging.');

  const dir = mkdtempSync(join(tmpdir(), 'hbac-qa-fixture-'));
  try {
    const png = join(dir, 'receipt.png');
    const seed = join(dir, 'fixture.sql');
    writeFileSync(png, receipt);
    writeFileSync(seed, fixtureSql(shapes));
    // Write the content-addressed object before its database reference. A retry reuses the same key.
    wrangler(['r2', 'object', 'put', `${bucket}/${receiptKey}`, ...dest, '--file', png,
      '--content-type', 'image/png', '--cache-control', 'private, no-store']);
    wrangler(['d1', 'execute', target, ...dest, '--yes', '--file', seed]);
    console.log(`Đã nạp fixture QA vào ${target} (${local ? 'local' : 'remote'}).`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    run(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
