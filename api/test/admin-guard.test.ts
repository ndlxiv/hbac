import { PERMISSION_NAMES, type Me } from '@hbac/contract';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryKv, sqliteD1 } from './support/sqlite-d1';

// Notices and live sockets are tested elsewhere; here only the rows matter.
vi.mock('../src/domain/inbox', () => ({ deliver: async () => undefined }));
vi.mock('../src/live/task-push', () => ({ kickFromTasks: async () => undefined }));

import { adminGuardStatement, batchKeepingAnAdmin, LAST_ADMIN_MESSAGE, otherActiveAdministrators } from '../src/db/roles';
import { setMemberActive } from '../src/domain/members';
import { setMemberRoles } from '../src/domain/roles';
import { openGrant } from '../src/domain/temp-grants';
import { setMemberStatus } from '../src/domain/generations';
import type { Env } from '../src/env';

// Plan BU: the system always keeps at least one administrator who can sign in. Run on a real SQLite
// with every migration, so the guard's NOT NULL and the batch rollback are the real ones.

function setup() {
  const db = sqliteD1();
  const env = { DB: db, CACHE: memoryKv() } as unknown as Env;
  const sql = (q: string) => db.raw.exec(q);
  const one = <T>(q: string) => db.raw.prepare(q).get() as T;
  const systemRoleId = one<{ id: number }>('SELECT id FROM roles WHERE is_system = 1').id;
  const otherRoleId = one<{ id: number }>('SELECT id FROM roles WHERE is_system = 0 LIMIT 1').id;
  // 1 and 2 are administrators with a password, 3 is invited (no password) and holds the role, 4 is a plain member.
  sql(`INSERT INTO members (id, full_name, email, active, status, password_hash) VALUES
    (1, 'An', 'an@x.vn', 1, 'active', 'h'), (2, 'Bình', 'binh@x.vn', 1, 'active', 'h'),
    (3, 'Chi', 'chi@x.vn', 1, 'active', NULL), (4, 'Dũng', 'dung@x.vn', 1, 'active', 'h')`);
  const grant = (memberId: number) => sql(`INSERT INTO member_roles (member_id, role_id) VALUES (${memberId}, ${systemRoleId})`);
  const admins = () => (db.raw.prepare(
    `SELECT m.id FROM members m JOIN member_roles mr ON mr.member_id = m.id JOIN roles r ON r.id = mr.role_id
     WHERE r.is_system = 1 AND m.active = 1 AND m.status = 'active' AND m.password_hash IS NOT NULL AND m.password_hash != '' ORDER BY m.id`,
  ).all() as Array<{ id: number }>).map((r) => r.id);
  // The actor holds every permission, so the escalation guard lets the change through and only the admin rule decides.
  const actor = {
    memberId: '4', fullName: 'Dũng', email: 'dung@x.vn', bankCode: '', bankNumber: '', bankOwner: '',
    roles: [{ id: systemRoleId, name: 'Quản trị viên', isSystem: true }], active: true, status: 'active', genName: null,
    permissions: [...PERMISSION_NAMES],
  } as unknown as Me;
  return { db, env, sql, one, grant, admins, actor, systemRoleId, otherRoleId };
}

let t: ReturnType<typeof setup>;
beforeEach(() => {
  t = setup();
});

describe('who counts as an administrator', () => {
  it('needs the system role, an unlocked account, current membership and a password', async () => {
    t.grant(1);
    t.grant(2);
    t.grant(3); // invited, never set a password
    t.sql('INSERT INTO members (id, full_name, email, active, status, password_hash) VALUES (5, \'Locked\', \'l@x.vn\', 0, \'active\', \'h\'), (6, \'Gone\', \'g@x.vn\', 1, \'alumni\', \'h\')');
    t.grant(5);
    t.grant(6);
    expect(t.admins()).toEqual([1, 2]);
    // Seen from member 1: member 2 is the only other one who counts.
    expect(await otherActiveAdministrators(t.db, 1)).toBe(1);
    expect(await otherActiveAdministrators(t.db, 4)).toBe(2);
  });

  it('does not count an administrator whose password is empty', async () => {
    t.grant(1);
    t.grant(2);
    t.sql("UPDATE members SET password_hash = '' WHERE id = 2");
    expect(await otherActiveAdministrators(t.db, 1)).toBe(0);
  });
});

describe('the guard statement', () => {
  it('passes while one administrator is left and rolls the whole batch back when none is', async () => {
    t.grant(1);
    t.grant(2);
    await batchKeepingAnAdmin(t.db, [t.db.prepare('UPDATE members SET active = 0 WHERE id = 1')]);
    expect(t.admins()).toEqual([2]);
    await expect(batchKeepingAnAdmin(t.db, [t.db.prepare('UPDATE members SET active = 0 WHERE id = 2'), t.db.prepare("UPDATE members SET full_name = 'Đổi' WHERE id = 4")])).rejects.toThrow(LAST_ADMIN_MESSAGE);
    // Nothing of the refused batch stuck: the administrator is still unlocked and the other statement did not run.
    expect(t.admins()).toEqual([2]);
    expect(t.one<{ full_name: string }>('SELECT full_name FROM members WHERE id = 4').full_name).toBe('Dũng');
  });

  it('is what refuses when nobody can sign in, even with an invited administrator left', async () => {
    t.grant(1);
    t.grant(3);
    await expect(batchKeepingAnAdmin(t.db, [t.db.prepare('UPDATE members SET active = 0 WHERE id = 1')])).rejects.toThrow(LAST_ADMIN_MESSAGE);
    expect(t.admins()).toEqual([1]);
  });

  it('keeps one row at most and holds no data', async () => {
    t.grant(1);
    await t.db.batch([adminGuardStatement(t.db), adminGuardStatement(t.db)]);
    await t.db.batch([adminGuardStatement(t.db)]);
    expect(t.one<{ n: number }>('SELECT COUNT(*) AS n FROM admin_guard').n).toBe(1);
  });
});

describe('two requests at once', () => {
  it('cannot both remove the other administrator', async () => {
    t.grant(1);
    t.grant(2);
    // Both requests looked first and each saw the other administrator still there.
    expect(await otherActiveAdministrators(t.db, 1)).toBe(1);
    expect(await otherActiveAdministrators(t.db, 2)).toBe(1);
    // Then they write, one after the other: the second batch finds nobody left and is refused.
    const first = batchKeepingAnAdmin(t.db, [t.db.prepare('DELETE FROM member_roles WHERE member_id = 1')]);
    const second = batchKeepingAnAdmin(t.db, [t.db.prepare('DELETE FROM member_roles WHERE member_id = 2')]);
    const results = await Promise.allSettled([first, second]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    const refused = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(String(refused.reason.message)).toBe(LAST_ADMIN_MESSAGE);
    expect(t.admins()).toHaveLength(1);
  });

  it('would leave nobody without the guard (the hole it closes)', async () => {
    t.grant(1);
    t.grant(2);
    await Promise.all([
      t.db.batch([t.db.prepare('DELETE FROM member_roles WHERE member_id = 1')]),
      t.db.batch([t.db.prepare('DELETE FROM member_roles WHERE member_id = 2')]),
    ]);
    expect(t.admins()).toEqual([]);
  });
});

describe('every way of removing the last administrator', () => {
  it('refuses taking the role from the last one, and allows it when another remains', async () => {
    t.grant(1);
    await expect(setMemberRoles(t.env, t.actor, '1', [])).rejects.toThrow('người cuối cùng');
    expect(t.admins()).toEqual([1]);
    t.grant(2);
    await setMemberRoles(t.env, t.actor, '1', []);
    expect(t.admins()).toEqual([2]);
  });

  it('refuses taking the role when the other holder cannot sign in', async () => {
    t.grant(1);
    t.grant(3);
    await expect(setMemberRoles(t.env, t.actor, '1', [])).rejects.toThrow('người cuối cùng');
    expect(t.admins()).toEqual([1]);
  });

  it('refuses locking the last one, and allows it when another remains', async () => {
    t.grant(1);
    await expect(setMemberActive(t.env, t.actor, '1', false)).rejects.toThrow('Quản trị viên cuối cùng');
    t.grant(2);
    await setMemberActive(t.env, t.actor, '1', false);
    expect(t.admins()).toEqual([2]);
  });

  it('refuses turning the last one into an alumnus, and allows it when another remains', async () => {
    t.grant(1);
    await expect(setMemberStatus(t.env, t.actor, '1', 'alumni', '')).rejects.toThrow('cuối cùng');
    expect(t.admins()).toEqual([1]);
    t.grant(2);
    await setMemberStatus(t.env, t.actor, '1', 'alumni', '');
    expect(t.admins()).toEqual([2]);
  });

  it('keeps an administrator when a non-administrator changes', async () => {
    t.grant(1);
    await setMemberRoles(t.env, t.actor, '4', [t.otherRoleId]);
    await setMemberActive(t.env, t.actor, '4', false);
    expect(t.admins()).toEqual([1]);
  });
});

it('ends a member’s unused grants when leaving, including legacy rows when returning', async () => {
  t.grant(1);
  const insert = (kind: 'post' | 'campaign') => t.sql(`INSERT INTO temp_grants (member_id, kind, expires_at)
    VALUES (2, '${kind}', datetime('now', '+7 hours', '+3 days'))`);
  insert('post');
  expect(await openGrant(t.env, 2, 'post')).not.toBeNull();
  await setMemberStatus(t.env, t.actor, '2', 'alumni', '');
  expect(await openGrant(t.env, 2, 'post')).toBeNull();
  insert('campaign'); // Simulate a row left open before this change.
  expect(await openGrant(t.env, 2, 'campaign')).toBeNull();
  await setMemberStatus(t.env, t.actor, '2', 'active', '');
  expect(await openGrant(t.env, 2, 'post')).toBeNull();
  expect(await openGrant(t.env, 2, 'campaign')).toBeNull();
});
