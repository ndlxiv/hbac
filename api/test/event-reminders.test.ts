import { beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryKv, sqliteD1 } from './support/sqlite-d1';

// The SMTP server stands in; what it is sent is what the club's mail would carry.
const sent: Array<{ to: string; subject: string; html: string; text?: string }> = [];
vi.mock('../src/mail/smtp', () => ({
  readSmtpConfig: (e: Record<string, string>) => ({ user: e.SMTP_USER, from: e.MAIL_FROM }),
  SmtpProvider: class {
    readonly name = 'smtp';
    async send(m: { to: string; subject: string; html: string; text?: string }) {
      sent.push(m);
    }
  },
}));

import { dueOffset, eventReminderTitle, remindEventsDue } from '../src/domain/event-reminders';
import type { Env } from '../src/env';

/** 18:00 on 28/11/2026, Vietnam time: an hour before the 19:00 event. */
const NOW = Date.UTC(2026, 10, 28, 11, 0);
const STARTS = Date.UTC(2026, 10, 28, 12, 0);
const MIN = 60_000;

describe('which moment is due', () => {
  it('is the nearest moment reached while the event has not started', () => {
    expect(dueOffset(STARTS, NOW, [60])).toBe(60);
    expect(dueOffset(STARTS, NOW - MIN, [60])).toBe(null);
    expect(dueOffset(STARTS, NOW, [1440, 60, 30])).toBe(60);
    expect(dueOffset(STARTS, STARTS - 20 * MIN, [1440, 60, 30])).toBe(30);
  });
  it('one reminder for an event made late: the nearest moment, not every one passed', () => {
    expect(dueOffset(STARTS, STARTS - 90 * MIN, [1440, 60])).toBe(1440);
    expect(dueOffset(STARTS, STARTS - 10 * MIN, [1440, 60])).toBe(60);
  });
  it('never once it started, and nothing without a moment', () => {
    expect(dueOffset(STARTS, STARTS, [60])).toBe(null);
    expect(dueOffset(STARTS, STARTS + MIN, [60])).toBe(null);
    expect(dueOffset(STARTS, NOW, [])).toBe(null);
  });
  it('titles say how far off, without a middle dot or a dash', () => {
    expect(eventReminderTitle('Họp ban', STARTS, NOW)).toBe('Sự kiện sau 1 giờ: Họp ban');
    expect(eventReminderTitle('Họp ban', STARTS, STARTS - 30 * MIN)).toBe('Sự kiện sau 30 phút: Họp ban');
    expect(eventReminderTitle('Họp ban', STARTS, STARTS - 1440 * MIN)).toBe('Sự kiện sau 1 ngày: Họp ban');
  });
});

function setup() {
  sent.length = 0;
  const db = sqliteD1();
  const set = (k: string, v: string) => db.raw.prepare('INSERT INTO system_config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, v);
  for (const [k, v] of [['MAIL_PROVIDER', 'smtp'], ['MAIL_FROM_ADDRESS', 'clb@x.vn'], ['SMTP_HOST', 'smtp.gmail.com'], ['SMTP_PORT', '465'], ['SMTP_USER', 'clb@x.vn'], ['PUBLIC_APP_URL', 'https://hbac.io.vn'], ['CLUB_NAME', 'HBAC']]) set(k, v);
  db.raw.exec(`INSERT INTO members (id, full_name, email) VALUES (1, 'Tạo', 'tao@x.vn'), (2, 'An', 'an@x.vn'), (3, 'Bình', 'binh@x.vn'), (4, 'Cố Vấn', 'covan@x.vn')`);
  db.raw.exec("INSERT INTO members (id, full_name, email, status) VALUES (5, 'Cựu', 'cuu@x.vn', 'alumni')");
  db.raw.exec(`INSERT INTO events (id, title, kind, location, starts_at, audience, created_by)
    VALUES (1, 'Họp ban', 'meeting', 'D9-201', '2026-11-28T19:00', '{"kind":"all"}', 1),
           (2, 'Còn xa', 'event', '', '2026-11-30T19:00', '{"kind":"all"}', 1)`);
  const env = { DB: db, CACHE: memoryKv(), ENVIRONMENT: 'production' } as unknown as Env;
  return { env, db };
}

beforeEach(() => vi.useRealTimers());

describe('reminding the people invited', () => {
  it('mails each current member once but not the one checked in, with a button to the event', async () => {
    const { env, db } = setup();
    db.raw.exec("INSERT INTO event_checkins (event_id, member_id, method) VALUES (1, 3, 'manual')");
    const r = await remindEventsDue(env, NOW);
    expect(r).toEqual({ ok: true, summary: '1 sự kiện, nhắc 3 người', people: 3 });
    expect(sent.map((m) => m.to).sort()).toEqual(['an@x.vn', 'covan@x.vn', 'tao@x.vn']);
    const mail = sent.find((m) => m.to === 'an@x.vn')!;
    expect(mail.subject).toBe('[HBAC] Sự kiện sau 1 giờ: Họp ban');
    expect(mail.html).toContain('19:00 28/11/2026');
    expect(mail.html).toContain('D9-201');
    expect(mail.html).toContain('Xem sự kiện');
    expect(mail.text).toContain('Xem sự kiện: https://hbac.io.vn/home');
    expect(mail.html).not.toMatch(/[·—]/);
    expect((db.raw.prepare('SELECT COUNT(*) AS n FROM notifications WHERE kind = ?').get('EVENT_REMINDER') as { n: number }).n).toBe(3);
  });

  it('tells how to check in and from when it is late, except to an advisor', async () => {
    const { env, db } = setup();
    db.raw.exec("UPDATE events SET late_minutes = 20 WHERE id = 1");
    db.raw.exec("INSERT INTO team_members (team_id, member_id) SELECT id, 4 FROM teams WHERE name = 'Cố vấn'");
    await remindEventsDue(env, NOW);
    const an = sent.find((m) => m.to === 'an@x.vn')!;
    expect(an.text).toContain('Điểm danh: khi đến nơi, quét mã QR');
    expect(an.text).toContain('Đến sau 19:20 (quá 20 phút từ lúc bắt đầu) sẽ tính là đi muộn.');
    const advisor = sent.find((m) => m.to === 'covan@x.vn')!;
    expect(advisor.text).toContain('19:00 28/11/2026');
    expect(advisor.text).not.toContain('Điểm danh');
  });

  it('offers to add the event to a calendar', async () => {
    const { env } = setup();
    await remindEventsDue(env, NOW);
    const mail = sent.find((m) => m.to === 'an@x.vn')!;
    expect(mail.html).toContain('Thêm vào lịch');
    expect(mail.text).toContain('Thêm vào Google Calendar: https://calendar.google.com/calendar/render?');
    expect(mail.text).toContain('dates=20261128T190000%2F20261128T210000');
  });

  it('never twice: a rerun of the job reminds nobody again', async () => {
    const { env, db } = setup();
    await remindEventsDue(env, NOW);
    const first = sent.length;
    expect(first).toBe(4);
    expect(await remindEventsDue(env, NOW)).toEqual({ ok: true, summary: '1 sự kiện, nhắc 0 người', people: 0 });
    expect(sent).toHaveLength(first);
    expect((db.raw.prepare('SELECT COUNT(*) AS n FROM event_reminder_marks').get() as { n: number }).n).toBe(4);
  });

  it('an event far off is left alone, and so is everything when no moment is chosen', async () => {
    const { env, db } = setup();
    expect(await remindEventsDue(env, NOW - 30 * MIN)).toEqual({ ok: true, summary: 'không có sự kiện cần nhắc', people: 0 });
    expect(sent).toHaveLength(0);
    db.raw.prepare("INSERT INTO system_config (key, value) VALUES ('EVENT_REMINDER_OFFSETS', 'none') ON CONFLICT(key) DO UPDATE SET value = 'none'").run();
    expect(await remindEventsDue(env, NOW)).toEqual({ ok: true, summary: 'không có mốc nhắc', people: 0 });
    expect(sent).toHaveLength(0);
  });

  it('a second moment reminds again, once', async () => {
    const { env, db } = setup();
    db.raw.prepare("INSERT INTO system_config (key, value) VALUES ('EVENT_REMINDER_OFFSETS', '60,30') ON CONFLICT(key) DO UPDATE SET value = '60,30'").run();
    await remindEventsDue(env, NOW);
    const first = sent.length;
    await remindEventsDue(env, NOW + 31 * MIN);
    expect(sent.length).toBe(first * 2);
    await remindEventsDue(env, NOW + 32 * MIN);
    expect(sent.length).toBe(first * 2);
  });
});
