import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { listMembers } from '../src/db/members';
import { currentGenForMembersStatement, currentGenForStatement, joinGensStatement, setMemberGensStatements } from '../src/db/member-gens';
import { sqliteD1 } from './support/sqlite-d1';

/** Plan CD: every gen a member has been in, on a real SQLite. */

// The migration's own back-fill, run again on the rows each test seeds.
const migration = readFileSync(new URL('../migrations/0045_member_gens.sql', import.meta.url), 'utf8');
const BACKFILL = migration.slice(migration.indexOf('INSERT OR IGNORE INTO member_gens'));

function setup() {
  const db = sqliteD1();
  const sql = (q: string) => db.raw.exec(q);
  const gensOf = (id: number) => (db.raw.prepare('SELECT gen_id FROM member_gens WHERE member_id = ? ORDER BY gen_id').all(id) as Array<{ gen_id: number }>).map((r) => r.gen_id);
  // Three gens: the second made on 1 June at 10:00, the third (current) on 1 September.
  sql(`DELETE FROM generations;
    INSERT INTO generations (id, name, term, started_at, status, created_at) VALUES
      (1, 'Gen 4', '', '2025-09-01', 'archived', '2025-09-01 08:00:00'),
      (2, 'Gen 5', '', '2026-06-01', 'archived', '2026-06-01 10:00:00'),
      (3, 'Gen 6', '', '2026-09-01', 'current',  '2026-09-01 08:00:00');`);
  return { db, sql, gensOf };
}

const member = (id: number, gen: number | null, status: 'active' | 'alumni' = 'active', leftAt: string | null = null) =>
  `INSERT INTO members (id, full_name, email, gen_id, status, left_at) VALUES (${id}, 'Người ${id}', 'n${id}@x.vn', ${gen ?? 'NULL'}, '${status}', ${leftAt ? `'${leftAt}'` : 'NULL'});`;

describe('what was there before (the migration back-fill)', () => {
  it('fills every gen from the one joined in to the last still in', () => {
    const { sql, gensOf } = setup();
    sql([
      member(1, 1), // joined in Gen 4, still a member: 4, 5, 6
      member(2, 1, 'alumni', '2026-06-01 10:00:00'), // left at the change to Gen 5, the same second: 4 only
      member(3, 2, 'alumni', '2026-07-15 09:00:00'), // joined in 5, left during it: 5
      member(4, 1, 'alumni', '2026-08-01 09:00:00'), // joined in 4, left during 5: 4, 5
      member(5, 3), // joined in 6: 6
      member(6, null), // no gen known: nothing
      member(7, 2, 'alumni', '2025-01-01 00:00:00'), // a left_at before their own gen: still their joining gen
    ].join('\n'));
    sql('DELETE FROM member_gens');
    sql(BACKFILL);
    expect(gensOf(1)).toEqual([1, 2, 3]);
    expect(gensOf(2)).toEqual([1]);
    expect(gensOf(3)).toEqual([2]);
    expect(gensOf(4)).toEqual([1, 2]);
    expect(gensOf(5)).toEqual([3]);
    expect(gensOf(6)).toEqual([]);
    expect(gensOf(7)).toEqual([2]);
  });
});

describe('what keeps it right afterwards', () => {
  it('someone added joins the current gen, and nobody else is touched', async () => {
    const { db, sql, gensOf } = setup();
    sql(member(1, 1) + "INSERT INTO member_gens (member_id, gen_id) VALUES (1, 1);" + member(2, 3));
    await db.batch([joinGensStatement(db)]);
    expect(gensOf(1)).toEqual([1]);
    expect(gensOf(2)).toEqual([3]);
  });

  it('a gen change puts every current member in the new gen, and no one who left', async () => {
    const { db, sql, gensOf } = setup();
    sql(member(1, 1) + member(2, 1, 'alumni', '2026-06-01 10:00:00') + "INSERT INTO member_gens VALUES (1, 1), (1, 2), (2, 1);");
    sql("UPDATE generations SET status = 'archived' WHERE id = 3; INSERT INTO generations (id, name, term, started_at, status) VALUES (4, 'Gen 7', '', '2027-09-01', 'current');");
    await db.batch([currentGenForMembersStatement(db)]);
    expect(gensOf(1)).toEqual([1, 2, 4]);
    expect(gensOf(2)).toEqual([1]);
    // Twice changes nothing.
    await db.batch([currentGenForMembersStatement(db)]);
    expect(gensOf(1)).toEqual([1, 2, 4]);
  });

  it('a former member who returns is in the gen running now, without a gap filled in', async () => {
    const { db, sql, gensOf } = setup();
    sql(member(1, 1) + 'INSERT INTO member_gens VALUES (1, 1);');
    await db.batch([currentGenForStatement(db, 1)]);
    await db.batch([currentGenForStatement(db, 1)]);
    expect(gensOf(1)).toEqual([1, 3]);
  });

  it('an administrator sets exactly the gens they were in, only gens that exist', async () => {
    const { db, sql, gensOf } = setup();
    sql(member(1, 1) + 'INSERT INTO member_gens VALUES (1, 1), (1, 2), (1, 3);');
    await db.batch(setMemberGensStatements(db, 1, [2, 3, 99]));
    expect(gensOf(1)).toEqual([2, 3]);
    await db.batch(setMemberGensStatements(db, 1, []));
    expect(gensOf(1)).toEqual([]);
  });

  it('deleting a member takes their rows with them', () => {
    const { sql, gensOf } = setup();
    sql(member(1, 1) + 'INSERT INTO member_gens VALUES (1, 1), (1, 2);');
    sql('DELETE FROM members WHERE id = 1');
    expect(gensOf(1)).toEqual([]);
  });

  it('every member read carries their gens, oldest first', async () => {
    const { db, sql } = setup();
    sql(member(1, 1) + member(2, 3) + member(3, null) + 'INSERT INTO member_gens VALUES (1, 3), (1, 1), (2, 3);');
    const byId = Object.fromEntries((await listMembers(db)).map((m) => [m.memberId, m.genIds]));
    expect(byId['1']).toEqual(['1', '3']);
    expect(byId['2']).toEqual(['3']);
    expect(byId['3']).toEqual([]);
  });
});
