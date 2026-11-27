import { describe, expect, it, vi } from 'vitest';
import { PERMISSION_NAMES, type Me } from '@hbac/contract';
import { memoryKv, sqliteD1 } from './support/sqlite-d1';

// Plan CN 2: what touches other people tells them. Real SQLite; the outside (live push, mail) stands in.
const mailed: Array<{ to: string; subject: string; html: string }> = [];
const mailAnswer = vi.hoisted(() => ({ ok: true }));
vi.mock('../src/live/bill-push', () => ({ pushBillDeleted: async () => undefined }));
vi.mock('../src/live/push', () => ({ liveEnabled: async () => false, pushLive: () => undefined }));
vi.mock('../src/mail/send', async (orig) => ({
  ...(await orig<typeof import('../src/mail/send')>()),
  sendMail: async (_e: unknown, m: { to: string; subject: string; html: string }) => {
    if (!mailAnswer.ok) return { ok: false, provider: 'test', error: 'refused' };
    mailed.push(m);
    return { ok: true, provider: 'test' };
  },
}));

import { createEvent, deleteEvent, setAttendance, updateEvent } from '../src/domain/club-events';
import { deleteBill } from '../src/domain/bill-delete';
import { setMembersTeam } from '../src/domain/teams';
import { createDoc, updateDoc } from '../src/domain/docs';
import { publishDuePosts } from '../src/domain/posts';
import { setMemberActive, updateMemberInfo } from '../src/domain/members';
import type { Env } from '../src/env';

const admin = { memberId: '1', fullName: 'Quản trị', email: 'admin@x.vn', permissions: [...PERMISSION_NAMES] } as unknown as Me;

function setup() {
  mailed.length = 0;
  mailAnswer.ok = true;
  const db = sqliteD1();
  const env = { DB: db, CACHE: memoryKv(), MEDIA: { delete: async () => undefined }, ENVIRONMENT: 'development' } as unknown as Env;
  const sql = (q: string) => db.raw.exec(q);
  sql(`INSERT INTO members (id, full_name, email, active) VALUES (1, 'Quản trị', 'admin@x.vn', 1), (2, 'An', 'an@x.vn', 1), (3, 'Bình', 'binh@x.vn', 1)`);
  sql("INSERT INTO members (id, full_name, email, active, status) VALUES (4, 'Cựu', 'cuu@x.vn', 1, 'alumni')");
  // The administrator holds the system role, so an account change passes the escalation guard and the last-admin guard.
  sql("INSERT INTO member_roles (member_id, role_id) SELECT 1, id FROM roles WHERE is_system = 1");
  sql("UPDATE members SET password_hash = 'x' WHERE id = 1");
  const inbox = (memberId: number, kind?: string) =>
    db.raw.prepare(`SELECT kind, title, body, link FROM notifications WHERE member_id = ?${kind ? ' AND kind = ?' : ''} ORDER BY id`).all(...(kind ? [memberId, kind] : [memberId])) as Array<{ kind: string; title: string; body: string; link: string | null }>;
  const kinds = (memberId: number) => inbox(memberId).map((n) => n.kind);
  return { env, db, sql, inbox, kinds };
}

const input = (over: Record<string, unknown> = {}) => ({ title: 'Họp ban', kind: 'meeting', location: 'P.301', startsAt: '2026-12-01T19:00', lateMinutes: 15, audience: { kind: 'all' }, ...over });

describe('events tell the people invited', () => {
  it('a new event reaches the invited, not its creator, not alumni, and links to Cá nhân', async () => {
    const { env, kinds, inbox } = setup();
    await createEvent(env, admin, input());
    expect(kinds(2)).toEqual(['EVENT_NEW']);
    expect(kinds(3)).toEqual(['EVENT_NEW']);
    expect(kinds(1)).toEqual([]);
    expect(kinds(4)).toEqual([]);
    const n = inbox(2)[0]!;
    expect(n.title).toBe('Sự kiện mới: Họp ban');
    expect(n.body).toContain('19:00 01/12/2026');
    expect(n.body).toContain('P.301');
    expect(n.link).toBe('/portal');
  });

  it('a change of time or place tells them; a change of nothing but the name does not', async () => {
    const { env, kinds, db } = setup();
    const ev = await createEvent(env, admin, input());
    db.raw.exec('DELETE FROM notifications');
    await updateEvent(env, admin, ev.id, input({ title: 'Họp ban mới' }));
    expect(kinds(2)).toEqual([]);
    await updateEvent(env, admin, ev.id, input({ title: 'Họp ban mới', startsAt: '2026-12-02T20:00' }));
    expect(kinds(2)).toEqual(['EVENT_CHANGED']);
    expect(kinds(1)).toEqual([]);
    await updateEvent(env, admin, ev.id, input({ title: 'Họp ban mới', startsAt: '2026-12-02T20:00', location: 'P.402' }));
    expect(kinds(3)).toEqual(['EVENT_CHANGED', 'EVENT_CHANGED']);
  });

  it('a deleted event tells the invited, read before the delete', async () => {
    const { env, kinds, inbox } = setup();
    const ev = await createEvent(env, admin, input({ audience: { kind: 'members', memberIds: ['2'] } }));
    expect(kinds(3)).toEqual([]);
    await deleteEvent(env, admin, ev.id);
    expect(kinds(2)).toEqual(['EVENT_NEW', 'EVENT_CANCELLED']);
    expect(kinds(3)).toEqual([]);
    expect(kinds(1)).toEqual([]);
    expect(inbox(2, 'EVENT_CANCELLED')[0]!.title).toBe('Sự kiện bị huỷ: Họp ban');
  });
});

describe('attendance set by someone else tells that member', () => {
  it('present, then taken back; the one acting on themselves is told nothing', async () => {
    const { env, kinds, db } = setup();
    const ev = await createEvent(env, admin, input());
    db.raw.exec('DELETE FROM notifications');
    await setAttendance(env, admin, ev.id, 2, true);
    expect(kinds(2)).toEqual(['ATTENDANCE_CHANGED']);
    await setAttendance(env, admin, ev.id, 2, false);
    expect(kinds(2)).toEqual(['ATTENDANCE_CHANGED', 'ATTENDANCE_CHANGED']);
    // Taking back a mark that was never there says nothing.
    await setAttendance(env, admin, ev.id, 3, false);
    expect(kinds(3)).toEqual([]);
    await setAttendance(env, admin, ev.id, 1, true);
    expect(kinds(1)).toEqual([]);
  });
});

describe('a khoản deleted for good', () => {
  it('tells the people on it and the payer, not the administrator who deleted it', async () => {
    const { env, kinds, inbox, sql } = setup();
    sql(`INSERT INTO bills (id, description, total_amount, paid_by_member_id, split_type, bill_date, status, created_by, kind) VALUES (10, 'Ăn uống', 300, 2, 1, '2026-11-01', 'OPEN', 2, 'split')`);
    sql(`INSERT INTO splits (bill_id, member_id, amount, transfer_content, paid_status) VALUES (10, 3, 150, 'A', 'UNPAID'), (10, 1, 150, 'B', 'UNPAID')`);
    await deleteBill(env, admin, 10, '10', 'Tạo nhầm');
    expect(kinds(2)).toEqual(['BILL_DELETED']);
    expect(kinds(3)).toEqual(['BILL_DELETED']);
    expect(kinds(1)).toEqual([]);
    const n = inbox(3)[0]!;
    expect(n.title).toBe('Khoản đã bị xoá: Ăn uống');
    expect(n.body).toContain('Tạo nhầm');
    expect(n.link).toBe('/bills');
  });
});

describe('a Ban move tells the member', () => {
  it('moved in, moved out; someone already there is not told again', async () => {
    const { env, kinds, inbox, sql } = setup();
    sql("INSERT INTO teams (id, name) VALUES (500, 'Ban thử nghiệm')");
    await setMembersTeam(env, admin, [2, 3], 500);
    expect(kinds(2)).toEqual(['TEAM_MOVED']);
    expect(inbox(2)[0]!.title).toBe('Bạn đã vào Ban thử nghiệm');
    await setMembersTeam(env, admin, [2], 500);
    expect(kinds(2)).toEqual(['TEAM_MOVED']);
    await setMembersTeam(env, admin, [2], null);
    expect(inbox(2).map((n) => n.title)).toEqual(['Bạn đã vào Ban thử nghiệm', 'Bạn không còn thuộc ban nào']);
    // Nobody was in a Ban to be taken out of.
    await setMembersTeam(env, admin, [1], null);
    expect(kinds(1)).toEqual([]);
    // The actor moving themselves is not told.
    await setMembersTeam(env, admin, [1], 500);
    expect(kinds(1)).toEqual([]);
  });
});

describe('a scheduled article that went up tells its author', () => {
  it('only the due ones, each author, with a link to the article', async () => {
    const { env, kinds, inbox, sql } = setup();
    sql(`INSERT INTO posts (id, slug, title, body, author_id, status, scheduled_at) VALUES
      (1, 'tin-hen-gio', 'Tin hẹn giờ', 'x', 2, 'DRAFT', '2020-01-01 08:00:00'),
      (2, 'tin-chua-den', 'Tin chưa đến', 'x', 3, 'DRAFT', '2999-01-01 08:00:00')`);
    expect(await publishDuePosts(env)).toBe(1);
    expect(kinds(2)).toEqual(['POST_PUBLISHED']);
    expect(kinds(3)).toEqual([]);
    expect(inbox(2)[0]!.link).toBe('/news/tin-hen-gio');
    // A second run finds nothing due and tells nobody again.
    expect(await publishDuePosts(env)).toBe(0);
    expect(kinds(2)).toEqual(['POST_PUBLISHED']);
  });
});

describe('documents notify only eligible readers', () => {
  it('tells current readers about a pinned document and an explicit update', async () => {
    const { env, inbox, kinds, sql } = setup();
    sql("INSERT INTO roles (id, name) VALUES (70, 'Được đọc'); INSERT INTO member_roles (member_id, role_id) VALUES (2, 70), (4, 70)");
    const actor = { ...admin, status: 'active' as const, active: true, roles: [] };
    const draft = {
      title: 'Hướng dẫn riêng', category: 'guide', body: 'Nội dung', readerRoleIds: [70], editorRoleIds: [],
    };
    const doc = await createDoc(env, actor, { ...draft, pinned: true });
    expect(inbox(2)[0]).toMatchObject({ kind: 'DOC_UPDATED', link: `/docs/${doc.slug}` });
    expect([kinds(1), kinds(3), kinds(4)]).toEqual([[], [], []]);

    await updateDoc(env, actor, doc.id, { ...draft, body: 'Bản sửa' });
    expect(kinds(2)).toEqual(['DOC_UPDATED']);
    await updateDoc(env, actor, doc.id, { ...draft, body: 'Bản sửa mới', notifyReaders: true });
    expect(kinds(2)).toEqual(['DOC_UPDATED', 'DOC_UPDATED']);
  });
});

describe('an account changed by an administrator is told by mail', () => {
  it('locking and unlocking mail the member, once each, and never the administrator themselves', async () => {
    const { env, db } = setup();
    await setMemberActive(env, admin, '2', false);
    expect(mailed.map((m) => [m.to, m.subject])).toEqual([['an@x.vn', '[HBAC] Tài khoản của bạn đã bị khoá']]);
    // Already locked: nothing changed, nothing sent.
    await setMemberActive(env, admin, '2', false);
    expect(mailed).toHaveLength(1);
    await setMemberActive(env, admin, '2', true);
    expect(mailed[1]!.subject).toBe('[HBAC] Tài khoản của bạn đã được mở lại');
    // Mail, not an in-app notice: a locked member cannot open the app.
    expect((db.raw.prepare('SELECT COUNT(*) AS n FROM notifications WHERE member_id = 2').get() as { n: number }).n).toBe(0);
  });

  it('a new email mails the old and the new address; a new name alone mails nobody', async () => {
    const { env } = setup();
    await updateMemberInfo(env, admin, '3', 'Bình Mới', 'binh@x.vn');
    expect(mailed).toHaveLength(0);
    await updateMemberInfo(env, admin, '3', 'Bình Mới', 'binh.moi@x.vn');
    expect(mailed.map((m) => m.to).sort()).toEqual(['binh.moi@x.vn', 'binh@x.vn']);
    expect(mailed[0]!.html).toContain('binh.moi@x.vn');
  });

  it('a refused mail never fails the change', async () => {
    const { env, db } = setup();
    mailAnswer.ok = false;
    await expect(setMemberActive(env, admin, '2', false)).resolves.toEqual({ success: true });
    expect((db.raw.prepare('SELECT active FROM members WHERE id = 2').get() as { active: number }).active).toBe(0);
    expect((db.raw.prepare("SELECT COUNT(*) AS n FROM system_log WHERE action = 'ACCOUNT_MAIL_FAILED'").get() as { n: number }).n).toBe(1);
  });
});
