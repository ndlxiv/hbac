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

import { eventIsDue, eventReminderTitle, reminderDaysAhead, remindEventsDue } from '../src/domain/event-reminders';
import { jobsDue } from '../src/domain/schedule';
import type { Env } from '../src/env';

/** 20:00 on 27/11/2026, Vietnam time. */
const NOW = Date.UTC(2026, 10, 27, 13, 0);

describe('which events are due', () => {
  it('is the events that chose it, starting the day asked and not started yet', () => {
    expect(eventIsDue({ startsAt: '2026-11-28T19:00', remindByMail: true }, NOW, 1)).toBe(true);
    expect(eventIsDue({ startsAt: '2026-11-28 19:00', remindByMail: true }, NOW, 1)).toBe(true);
    expect(eventIsDue({ startsAt: '2026-11-28T19:00', remindByMail: false }, NOW, 1)).toBe(false);
    expect(eventIsDue({ startsAt: '2026-11-29T19:00', remindByMail: true }, NOW, 1)).toBe(false);
    expect(eventIsDue({ startsAt: '2026-11-29T19:00', remindByMail: true }, NOW, 2)).toBe(true);
  });
  it('today only while it has not started', () => {
    expect(eventIsDue({ startsAt: '2026-11-27T21:00', remindByMail: true }, NOW, 0)).toBe(true);
    expect(eventIsDue({ startsAt: '2026-11-27T09:00', remindByMail: true }, NOW, 0)).toBe(false);
  });
  it('reads the day in Vietnam, not UTC', () => {
    // 01:00 on the 28th in Vietnam is still the 27th in UTC.
    const late = Date.UTC(2026, 10, 27, 18, 0);
    expect(eventIsDue({ startsAt: '2026-11-29T08:00', remindByMail: true }, late, 1)).toBe(true);
    expect(eventIsDue({ startsAt: '2026-11-28T08:00', remindByMail: true }, late, 1)).toBe(false);
  });
  it('days ahead: a whole number 0 to 14, otherwise tomorrow', () => {
    expect(reminderDaysAhead('3')).toBe(3);
    expect(reminderDaysAhead('0')).toBe(0);
    expect(reminderDaysAhead('15')).toBe(1);
    expect(reminderDaysAhead('x')).toBe(1);
    expect(reminderDaysAhead(undefined)).toBe(1);
  });
  it('titles say how far off, without a middle dot or a dash', () => {
    expect(eventReminderTitle('Họp ban', 0)).toBe('Sự kiện hôm nay: Họp ban');
    expect(eventReminderTitle('Họp ban', 1)).toBe('Sự kiện ngày mai: Họp ban');
    expect(eventReminderTitle('Họp ban', 3)).toBe('Sự kiện sau 3 ngày: Họp ban');
  });
});

describe('the events job in the schedule', () => {
  const cfg = (o: Record<string, string>) => new Map(Object.entries(o));
  it('runs at its own hour when switched on, and not before', () => {
    expect(jobsDue(20, cfg({ EVENT_REMINDER_ENABLED: 'true', EVENT_REMINDER_TIME: '20' }))).toEqual(['events']);
    expect(jobsDue(19, cfg({ EVENT_REMINDER_ENABLED: 'true', EVENT_REMINDER_TIME: '20' }))).toEqual([]);
    expect(jobsDue(20, cfg({ EVENT_REMINDER_ENABLED: 'false', EVENT_REMINDER_TIME: '20' }))).toEqual([]);
  });
});

function setup() {
  sent.length = 0;
  const db = sqliteD1();
  const set = (k: string, v: string) => db.raw.prepare('INSERT INTO system_config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, v);
  for (const [k, v] of [['MAIL_PROVIDER', 'smtp'], ['MAIL_FROM_ADDRESS', 'clb@x.vn'], ['SMTP_HOST', 'smtp.gmail.com'], ['SMTP_PORT', '465'], ['SMTP_USER', 'clb@x.vn'], ['PUBLIC_APP_URL', 'https://hbac.io.vn'], ['CLUB_NAME', 'HBAC']]) set(k, v);
  db.raw.exec(`INSERT INTO members (id, full_name, email) VALUES (1, 'Tạo', 'tao@x.vn'), (2, 'An', 'an@x.vn'), (3, 'Bình', 'binh@x.vn'), (4, 'Cố Vấn', 'covan@x.vn')`);
  db.raw.exec("INSERT INTO members (id, full_name, email, status) VALUES (5, 'Cựu', 'cuu@x.vn', 'alumni')");
  db.raw.exec(`INSERT INTO events (id, title, kind, location, starts_at, audience, created_by, remind_by_mail)
    VALUES (1, 'Họp ban', 'meeting', 'D9-201', '2026-11-28T19:00', '{"kind":"all"}', 1, 1),
           (2, 'Không nhắc', 'event', '', '2026-11-28T19:00', '{"kind":"all"}', 1, 0)`);
  const env = { DB: db, CACHE: memoryKv(), ENVIRONMENT: 'production' } as unknown as Env;
  return { env, db };
}

beforeEach(() => vi.useRealTimers());

describe('reminding the people invited', () => {
  it('mails each current member once but not the one checked in, with a button to the event', async () => {
    const { env, db } = setup();
    db.raw.exec("INSERT INTO event_checkins (event_id, member_id, method) VALUES (1, 3, 'manual')");
    const r = await remindEventsDue(env, NOW);
    expect(r).toEqual({ ok: true, summary: '1 sự kiện, nhắc 3 người' });
    expect(sent.map((m) => m.to).sort()).toEqual(['an@x.vn', 'covan@x.vn', 'tao@x.vn']);
    const mail = sent.find((m) => m.to === 'an@x.vn')!;
    expect(mail.subject).toBe('[HBAC] Sự kiện ngày mai: Họp ban');
    expect(mail.html).toContain('19:00 28/11/2026');
    expect(mail.html).toContain('D9-201');
    expect(mail.html).toContain('Xem sự kiện');
    expect(mail.text).toContain('Xem sự kiện: https://hbac.io.vn/portal');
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
    expect(await remindEventsDue(env, NOW)).toEqual({ ok: true, summary: '1 sự kiện, nhắc 0 người' });
    expect(sent).toHaveLength(first);
    expect((db.raw.prepare('SELECT COUNT(*) AS n FROM event_reminders').get() as { n: number }).n).toBe(4);
  });

  it('an event that did not choose it, or starts another day, is left alone', async () => {
    const { env, db } = setup();
    db.raw.exec("UPDATE events SET remind_by_mail = 0 WHERE id = 1");
    expect(await remindEventsDue(env, NOW)).toEqual({ ok: true, summary: 'không có sự kiện cần nhắc' });
    expect(sent).toHaveLength(0);
  });
});
