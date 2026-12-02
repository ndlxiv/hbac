import { describe, expect, it, vi } from 'vitest';
import { memoryKv, sqliteD1 } from './support/sqlite-d1';

vi.mock('../src/mail/smtp', () => ({
  readSmtpConfig: (e: Record<string, string>) => ({ user: e.SMTP_USER, from: e.MAIL_FROM }),
  SmtpProvider: class {
    readonly name = 'smtp';
    async send() {}
  },
}));

import { remindTimedTasksDue, taskReminderTitle } from '../src/domain/task-reminders';
import { sanitizeTask } from '../src/domain/task-rules';
import type { Env } from '../src/env';

/** 17:00 on 28/11/2026, Vietnam time: an hour before 18:00. */
const NOW = Date.UTC(2026, 10, 28, 10, 0);
const MIN = 60_000;
const DUE = Date.UTC(2026, 10, 28, 11, 0);

function setup() {
  const db = sqliteD1();
  db.raw.exec("INSERT INTO members (id, full_name, email) VALUES (1, 'Tạo', 'tao@x.vn'), (2, 'An', 'an@x.vn'), (3, 'Bình', 'binh@x.vn')");
  db.raw.exec("INSERT INTO projects (id, name, created_by) VALUES (1, 'Dự án', 1)");
  const task = (id: number, extra: string) => db.raw.exec(`INSERT INTO tasks (id, project_id, title, created_by, status, due_date, due_time) VALUES (${id}, 1, 'Việc ${id}', 1, 'doing', ${extra})`);
  task(1, "'2026-11-28', '18:00'");
  task(2, "'2026-11-28', NULL");
  task(3, "'2026-11-29', '18:00'");
  db.raw.exec('INSERT INTO task_assignees (task_id, member_id) VALUES (1, 2), (1, 3)');
  return { env: { DB: db, CACHE: memoryKv(), ENVIRONMENT: 'production' } as unknown as Env, db };
}

describe('a task with a time', () => {
  it('is reminded once an hour before: its people, not a task with only a day or one far off', async () => {
    const { env, db } = setup();
    expect(await remindTimedTasksDue(env, NOW)).toEqual({ ok: true, summary: '1 việc, nhắc 2 người', people: 2 });
    const rows = db.raw.prepare("SELECT member_id, title FROM notifications WHERE kind = 'TASK_DUE' ORDER BY member_id").all() as Array<{ member_id: number; title: string }>;
    expect(rows.map((r) => r.member_id)).toEqual([2, 3]);
    expect(rows[0]!.title).toBe('Còn 1 giờ đến hạn: Việc 1');
    expect(await remindTimedTasksDue(env, NOW)).toEqual({ ok: true, summary: '0 việc, nhắc 0 người', people: 0 });
  });
  it('goes to its creator while nobody has it, and not once it is done', async () => {
    const { env, db } = setup();
    db.raw.exec('DELETE FROM task_assignees');
    expect((await remindTimedTasksDue(env, NOW)).people).toBe(1);
    expect((db.raw.prepare("SELECT member_id FROM notifications WHERE kind = 'TASK_DUE'").get() as { member_id: number }).member_id).toBe(1);
    db.raw.exec("DELETE FROM task_reminder_marks; UPDATE tasks SET status = 'done'");
    expect((await remindTimedTasksDue(env, NOW)).people).toBe(0);
  });
  it('titles say how far off', () => {
    expect(taskReminderTitle('X', DUE, DUE - 30 * MIN)).toBe('Còn 30 phút đến hạn: X');
    expect(taskReminderTitle('X', DUE, DUE - 1440 * MIN)).toBe('Còn 1 ngày đến hạn: X');
  });
});

describe('the time of a deadline', () => {
  const base = { title: 'T', description: '', assigneeIds: [], priority: 'normal', links: [] };
  it('is HH:MM on a day, and dropped without one', () => {
    expect(sanitizeTask({ ...base, dueDate: '2026-11-28', dueTime: '18:30' }).dueTime).toBe('18:30');
    expect(sanitizeTask({ ...base, dueDate: '2026-11-28', dueTime: '' }).dueTime).toBeNull();
    expect(sanitizeTask({ ...base, dueDate: null, dueTime: '18:30' }).dueTime).toBeNull();
    expect(() => sanitizeTask({ ...base, dueDate: '2026-11-28', dueTime: '25:00' })).toThrow();
  });
});
