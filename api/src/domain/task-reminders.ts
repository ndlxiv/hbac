import { parseReminderOffsets, vnMs, vnStamp } from '@hbac/contract';
import { getConfigValue } from '../db/config';
import type { Env } from '../env';
import { dueOffset } from './event-reminders';
import { deliverEach } from './inbox';

/**
 * The reminder before a task with a time: each moment the club chose (`TASK_REMINDER_OFFSETS`, minutes before
 * `due_date` + `due_time`, 1 hour until chosen) tells the task's people, or its creator while nobody has it. Run by the
 * minute job while `TASK_REMINDER_ENABLED` is on. A task with only a day keeps the daily job (`remindTasksDue`).
 *
 * Once only per moment: `task_reminder_marks` is claimed first, in one statement, and only the rows it really inserted
 * are told. A task given a time after a moment passed is reminded at the nearest moment still ahead.
 */

const MIN_MS = 60_000;

/** How far off the task is, for the notification's title. */
export function taskReminderTitle(title: string, dueMs: number, nowMs: number): string {
  const min = Math.max(1, Math.round((dueMs - nowMs) / MIN_MS));
  if (min >= 1440) return `Còn ${Math.round(min / 1440)} ngày đến hạn: ${title}`;
  if (min >= 60) return `Còn ${Math.round(min / 60)} giờ đến hạn: ${title}`;
  return `Còn ${min} phút đến hạn: ${title}`;
}

interface DueRow {
  id: number;
  public_id: string;
  title: string;
  due_date: string;
  due_time: string;
}

export async function remindTimedTasksDue(env: Env, nowMs = Date.now()): Promise<{ ok: boolean; summary: string; people: number }> {
  const offsets = parseReminderOffsets(await getConfigValue(env.DB, 'TASK_REMINDER_OFFSETS', ''));
  if (offsets.length === 0) return { ok: true, summary: 'không có mốc nhắc', people: 0 };
  const from = vnStamp(nowMs).slice(0, 16).replace(' ', 'T');
  const to = vnStamp(nowMs + Math.max(...offsets) * MIN_MS).slice(0, 16).replace(' ', 'T');
  // Through the day index first, then the exact minute; archived projects and finished work are left alone.
  const { results } = await env.DB.prepare(
    `SELECT t.id, t.public_id, t.title, t.due_date, t.due_time
       FROM tasks t JOIN projects p ON p.id = t.project_id AND p.archived_at IS NULL
      WHERE t.due_date >= substr(?1, 1, 10) AND t.due_date <= substr(?2, 1, 10) AND t.due_time IS NOT NULL
        AND t.status IN ('todo', 'doing')
        AND t.due_date || 'T' || t.due_time > ?1 AND t.due_date || 'T' || t.due_time <= ?2
      ORDER BY t.due_date, t.due_time, t.id`,
  ).bind(from, to).all<DueRow>();
  let people = 0;
  let tasks = 0;
  for (const t of results) {
    const dueMs = vnMs(`${t.due_date} ${t.due_time}:00`);
    const offset = dueOffset(dueMs, nowMs, offsets);
    if (offset === null) continue;
    const { results: claimed } = await env.DB.prepare(
      `INSERT OR IGNORE INTO task_reminder_marks (task_id, member_id, offset_minutes)
       SELECT ?1, w.member_id, ?2 FROM (
         SELECT member_id FROM task_assignees WHERE task_id = ?1
         UNION
         SELECT created_by FROM tasks WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM task_assignees x WHERE x.task_id = ?1)
       ) w JOIN members m ON m.id = w.member_id WHERE m.active = 1 AND m.status = 'active'
       RETURNING member_id`,
    ).bind(t.id, offset).all<{ member_id: number }>();
    if (claimed.length === 0) continue;
    tasks += 1;
    await deliverEach(
      env,
      claimed.map((c) => ({
        memberId: c.member_id,
        kind: 'TASK_DUE' as const,
        title: taskReminderTitle(t.title, dueMs, nowMs),
        body: `Hạn lúc ${t.due_time} ngày ${t.due_date.split('-').reverse().join('/')}. Việc chưa được nộp.`,
        link: `/tasks?task=${t.public_id}`,
      })),
    );
    people += claimed.length;
  }
  return { ok: true, summary: `${tasks} việc, nhắc ${people} người`, people };
}
