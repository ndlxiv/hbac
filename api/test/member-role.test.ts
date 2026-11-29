import { describe, expect, it } from 'vitest';
import { memberRoleStatements } from '../src/db/member-role';
import { sqliteD1 } from './support/sqlite-d1';

// Thành viên, the role every current member holds (Plan DG B, migration 0067): given at the end of a batch that adds or
// brings back members, to every current member who lacks it, with a line of history; never to alumni or the locked.
describe('the member role', () => {
  const setup = () => {
    const db = sqliteD1();
    const roleId = (db.raw.prepare("SELECT value FROM system_config WHERE key = 'MEMBER_ROLE_ID'").get() as { value: string }).value;
    db.raw.exec(`INSERT INTO members (id, full_name, email, active, status) VALUES
      (201, 'Mới', 'moi@x.vn', 1, 'active'), (202, 'Cựu', 'cuu@x.vn', 1, 'alumni'), (203, 'Khoá', 'khoa@x.vn', 0, 'active')`);
    const holders = () => (db.raw.prepare('SELECT member_id FROM member_roles WHERE role_id = ? AND member_id > 200 ORDER BY member_id').all(Number(roleId)) as Array<{ member_id: number }>).map((r) => r.member_id);
    const history = () => (db.raw.prepare("SELECT COUNT(*) AS n FROM role_history WHERE role_id = ? AND member_id > 200 AND action = 'grant'").get(Number(roleId)) as { n: number }).n;
    return { db, roleId, holders, history };
  };

  it('migration 0067 made the role, with mail.draft, and named it in system_config', () => {
    const { db, roleId } = setup();
    expect(db.raw.prepare('SELECT name FROM roles WHERE id = ?').get(Number(roleId))).toEqual({ name: 'Thành viên' });
    expect(db.raw.prepare('SELECT permission FROM role_permissions WHERE role_id = ?').all(Number(roleId))).toEqual([{ permission: 'mail.draft' }]);
  });

  it('gives it to a current member who lacks it, once, with history; never to alumni or the locked', async () => {
    const { db, holders, history } = setup();
    await db.batch(memberRoleStatements(db));
    expect(holders()).toEqual([201]);
    expect(history()).toBe(1);
    await db.batch(memberRoleStatements(db));
    expect(holders()).toEqual([201]);
    expect(history()).toBe(1);
  });

  it('follows the role by id, whatever it is called, and gives nothing once it is deleted', async () => {
    const { db, roleId, holders } = setup();
    db.raw.prepare("UPDATE roles SET name = 'Hội viên' WHERE id = ?").run(Number(roleId));
    await db.batch(memberRoleStatements(db));
    expect(holders()).toEqual([201]);
    db.raw.exec('DELETE FROM member_roles WHERE member_id > 200');
    db.raw.prepare('DELETE FROM roles WHERE id = ?').run(Number(roleId));
    await db.batch(memberRoleStatements(db));
    expect(holders()).toEqual([]);
  });
});
