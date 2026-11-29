import assert from 'node:assert/strict';
import { test } from 'node:test';
import { orderDump, parentsFirst, splitStatements } from './dump-order.mjs';

const DUMP = `PRAGMA defer_foreign_keys=TRUE;
CREATE TABLE IF NOT EXISTS "bills" (id INTEGER PRIMARY KEY, payer INTEGER REFERENCES members (id), note TEXT);
INSERT INTO "bills" ("id","payer","note") VALUES(1,2,'a; b ''quoted''');
CREATE TABLE IF NOT EXISTS "members" (id INTEGER PRIMARY KEY, gen_id INTEGER REFERENCES "generations" (id), boss INTEGER REFERENCES members (id));
INSERT INTO "members" ("id","gen_id","boss") VALUES(2,1,NULL);
CREATE TABLE IF NOT EXISTS "generations" (id INTEGER PRIMARY KEY);
INSERT INTO "generations" ("id") VALUES(1);
DELETE FROM sqlite_sequence;
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('bills',1);
CREATE INDEX idx_bills_payer ON bills (payer);
`;

test('splits on semicolons outside quotes only', () => {
  const s = splitStatements(DUMP);
  assert.equal(s.length, 10);
  assert.match(s[2], /'a; b ''quoted'''\);$/);
});

test('puts parents before children, ignoring self references', () => {
  const creates = splitStatements(DUMP).filter((x) => x.startsWith('CREATE TABLE'));
  assert.deepEqual(parentsFirst(creates), ['generations', 'members', 'bills']);
});

test('creates every table, then rows parents first, then the sequence, then indexes', () => {
  const out = splitStatements(orderDump(DUMP));
  const at = (re) => out.findIndex((s) => re.test(s));
  assert.equal(at(/^PRAGMA/), 0);
  assert.ok(Math.max(at(/CREATE TABLE .*"bills"/), at(/CREATE TABLE .*"members"/), at(/CREATE TABLE .*"generations"/)) < at(/^INSERT/));
  assert.ok(at(/INSERT INTO "generations"/) < at(/INSERT INTO "members"/));
  assert.ok(at(/INSERT INTO "members"/) < at(/INSERT INTO "bills"/));
  assert.ok(at(/INSERT INTO "bills"/) < at(/DELETE FROM sqlite_sequence/));
  assert.ok(at(/DELETE FROM sqlite_sequence/) < at(/INSERT INTO "sqlite_sequence"/));
  assert.equal(at(/CREATE INDEX/), out.length - 1);
  assert.equal(out.length, 10, 'nothing lost');
});

test('a reference cycle still yields every table', () => {
  const creates = ['CREATE TABLE a (x REFERENCES b (id))', 'CREATE TABLE b (y REFERENCES a (id))'];
  assert.deepEqual(parentsFirst(creates).sort(), ['a', 'b']);
});

test('a trigger stays one statement, its body intact, and comes after the rows', () => {
  const sql = `CREATE TABLE members (id INTEGER PRIMARY KEY, public_id TEXT);
INSERT INTO members VALUES (1, 'a; b');
CREATE TRIGGER set_member_public_id AFTER INSERT ON members WHEN NEW.public_id IS NULL BEGIN
  UPDATE members SET public_id = lower(hex(randomblob(16))) WHERE id = NEW.id;
END;
CREATE INDEX idx_m ON members (public_id);`;
  const parts = splitStatements(sql);
  assert.equal(parts.length, 4);
  assert.match(parts[2], /^CREATE TRIGGER[\s\S]*WHERE id = NEW\.id;\s*END;$/);
  const ordered = splitStatements(orderDump(sql));
  assert.ok(ordered.findIndex((s) => s.startsWith('CREATE TRIGGER')) > ordered.findIndex((s) => s.startsWith('INSERT')));
});

test("a comment holding ';' or an apostrophe does not cut a statement", () => {
  const sql = `CREATE TABLE t (
  a INTEGER, -- who did it; the member's own
  b TEXT /* x; y's */
);
INSERT INTO t VALUES (1, 'z');`;
  const parts = splitStatements(sql);
  assert.equal(parts.length, 2);
  assert.match(parts[0], /^CREATE TABLE t[\s\S]*\);$/);
});
