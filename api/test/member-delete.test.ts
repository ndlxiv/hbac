import { describe, expect, it, vi } from 'vitest';
import { PERMISSION_NAMES, type Me } from '@hbac/contract';
import { memoryKv, sqliteD1 } from './support/sqlite-d1';

vi.mock('../src/live/task-push', () => ({ kickFromTasks: async () => undefined }));

import { checkMemberDeletion, deleteMember } from '../src/domain/member-delete';
import type { Env } from '../src/env';

/** Deleting a member for good (19/11/2026): only someone the club keeps no record of. */

const admin = { memberId: '1', fullName: 'Quản trị', permissions: [...PERMISSION_NAMES] } as unknown as Me;

function setup() {
  const db = sqliteD1();
  const deleted: string[] = [];
  const env = { DB: db, CACHE: memoryKv(), MEDIA: { delete: async (k: string) => void deleted.push(k) } } as unknown as Env;
  const sql = (q: string) => db.raw.exec(q);
  sql(`INSERT INTO members (id, full_name, email, active) VALUES
    (1, 'Quản trị', 'admin@x.vn', 1), (2, 'Thêm Nhầm', 'nham@x.vn', 1), (3, 'Có Khoản', 'khoan@x.vn', 1), (4, 'Có Phần Chia', 'chia@x.vn', 1)`);
  sql('INSERT INTO member_roles (member_id, role_id) SELECT 1, id FROM roles WHERE is_system = 1');
  // The administrator acting can sign in: the one who keeps the system alive (Plan BU).
  sql("UPDATE members SET password_hash = 'pbkdf2$1$00$00' WHERE id = 1");
  sql(`INSERT INTO bills (id, description, total_amount, paid_by_member_id, split_type, bill_date, status, created_by, kind)
       VALUES (10, 'Ăn uống', 300, 3, 1, '2026-11-01', 'OPEN', 3, 'split')`);
  sql(`INSERT INTO splits (bill_id, member_id, amount, transfer_content, paid_status) VALUES (10, 3, 150, 'HBAC 10 A', 'PAID'), (10, 4, 150, 'HBAC 10 B', 'UNPAID')`);
  const count = (q: string) => (db.raw.prepare(q).get() as { n: number }).n;
  return { env, sql, count, deleted };
}

describe('checking before deleting', () => {
  it('lets a member with no history go, and says what goes with them', async () => {
    const { env, sql } = setup();
    sql("INSERT INTO notifications (member_id, kind, title, body) VALUES (2, 'ANNOUNCEMENT', 'Chào', 'x'), (2, 'ANNOUNCEMENT', 'Họp', 'y')");
    const c = await checkMemberDeletion(env, admin, 2);
    expect(c).toMatchObject({ canDelete: true, blockers: [], email: 'nham@x.vn' });
    expect(c.removes).toEqual([{ what: 'thông báo trong hộp thư', count: 2 }]);
  });

  it('names what holds a member whose name is on the money', async () => {
    const { env } = setup();
    const payer = await checkMemberDeletion(env, admin, 3);
    expect(payer.canDelete).toBe(false);
    expect(payer.blockers.map((b) => b.what)).toEqual(['khoản đã tạo, ứng tiền, duyệt, hoàn hoặc huỷ', 'phần chia trong khoản']);
    const share = await checkMemberDeletion(env, admin, 4);
    expect(share.blockers).toEqual([{ what: 'phần chia trong khoản', count: 1 }]);
  });

  it('refuses oneself and the last administrator, whatever their history', async () => {
    const { env } = setup();
    expect(await checkMemberDeletion(env, admin, 1)).toMatchObject({ canDelete: false, refused: 'Không tự xoá tài khoản của mình.' });
    const other = { ...admin, memberId: '2' } as Me;
    expect(await checkMemberDeletion(env, other, 1)).toMatchObject({ canDelete: false, refused: 'Đây là Quản trị viên cuối cùng.' });
  });

  it('a member nobody has is a 404', async () => {
    const { env } = setup();
    await expect(checkMemberDeletion(env, admin, 99)).rejects.toThrow(/Không tìm thấy/);
  });
});

describe('deleting', () => {
  it('needs the email typed back', async () => {
    const { env, count } = setup();
    await expect(deleteMember(env, admin, 2, 'sai@x.vn')).rejects.toThrow(/không khớp/);
    expect(count('SELECT COUNT(*) AS n FROM members WHERE id = 2')).toBe(1);
  });

  it('removes the member and what is theirs alone, logs it, and lets their picture go', async () => {
    const { env, sql, count, deleted } = setup();
    sql("UPDATE members SET avatar_key = 'avatar/abc.webp' WHERE id = 2");
    sql("INSERT INTO notifications (member_id, kind, title, body) VALUES (2, 'ANNOUNCEMENT', 'Chào', 'x')");
    sql("INSERT INTO roles (id, name, description) VALUES (50, 'Ban thử', '')");
    sql('INSERT INTO member_roles (member_id, role_id) VALUES (2, 50)');
    await deleteMember(env, admin, 2, ' NHAM@x.vn ');
    expect(count('SELECT COUNT(*) AS n FROM members WHERE id = 2')).toBe(0);
    expect(count('SELECT COUNT(*) AS n FROM notifications WHERE member_id = 2')).toBe(0);
    expect(count('SELECT COUNT(*) AS n FROM member_roles WHERE member_id = 2')).toBe(0);
    expect(count("SELECT COUNT(*) AS n FROM system_log WHERE action = 'DELETE_MEMBER' AND details LIKE '%nham@x.vn%'")).toBe(1);
    expect(deleted).toEqual(['avatar/abc.webp']);
  });

  it('keeps a picture another member still shows', async () => {
    const { env, sql, deleted } = setup();
    sql("UPDATE members SET avatar_key = 'avatar/same.webp' WHERE id IN (2, 4)");
    await deleteMember(env, admin, 2, 'nham@x.vn');
    expect(deleted).toEqual([]);
  });

  it('refuses a member with history, and nothing changes', async () => {
    const { env, count } = setup();
    await expect(deleteMember(env, admin, 3, 'khoan@x.vn')).rejects.toThrow(/Không xoá hẳn được: còn 1 khoản/);
    await expect(deleteMember(env, admin, 4, 'chia@x.vn')).rejects.toThrow(/1 phần chia/);
    expect(count('SELECT COUNT(*) AS n FROM members')).toBe(4);
    expect(count('SELECT COUNT(*) AS n FROM splits')).toBe(2);
  });

  it('refuses oneself', async () => {
    const { env } = setup();
    await expect(deleteMember(env, admin, 1, 'admin@x.vn')).rejects.toThrow(/Không tự xoá/);
  });

  it('the database itself refuses what the checks did not foresee, whole', async () => {
    const { env, sql, count } = setup();
    // A record the list of blockers does not name (a table added later, say): the foreign key still holds.
    sql("INSERT INTO mail_forms (name, sheet_url, created_by) VALUES ('Form', 'https://docs.google.com/spreadsheets/d/abcdefghijklmnopqrstuvwxyz', 2)");
    sql('DELETE FROM mail_forms');
    sql('CREATE TABLE later_thing (id INTEGER PRIMARY KEY, member_id INTEGER NOT NULL REFERENCES members (id))');
    sql('INSERT INTO later_thing (member_id) VALUES (2)');
    await expect(deleteMember(env, admin, 2, 'nham@x.vn')).rejects.toThrow(/Còn dữ liệu gắn với thành viên này/);
    expect(count('SELECT COUNT(*) AS n FROM members WHERE id = 2')).toBe(1);
  });
});

describe('deleting and the last administrator (Plan BU)', () => {
  it('the guard in the delete batch refuses to leave nobody who can sign in', async () => {
    const { batchKeepingAnAdmin } = await import('../src/db/roles');
    const { sqliteD1 } = await import('./support/sqlite-d1');
    const db = sqliteD1();
    db.raw.exec("INSERT INTO members (id, full_name, email, active, password_hash) VALUES (1, 'Quản trị', 'a@x.vn', 1, 'h')");
    db.raw.exec('INSERT INTO member_roles (member_id, role_id) SELECT 1, id FROM roles WHERE is_system = 1');
    await expect(batchKeepingAnAdmin(db, [db.prepare('DELETE FROM members WHERE id = 1')])).rejects.toThrow(/quản trị viên/);
    expect((db.raw.prepare('SELECT COUNT(*) AS n FROM members').get() as { n: number }).n).toBe(1);
  });
});
