import {
  EXPORT_TABLES, bridgeRows, dayRange, dimDateRow, toCsv, vnDate, vnIso, vnTime,
  type Audience, type ExportStatus, type ExportTable,
} from '@hbac/contract';
import { readExportSource, type ExportSource } from '../db/export';
import { resolveAudience } from '../db/notification-delivery';
import type { Env } from '../env';
import { attendanceStatus } from './checkin';

/**
 * The tables for Looker Studio and Power BI (Plan U, part 3): built from one read of the database, one CSV each,
 * written to R2 under `export/` (never a key the public media or avatar routes serve) and read back only with an
 * export key. Times are Vietnam time as stored ('YYYY-MM-DD HH:MM:SS'), so a report never has to shift them.
 * What a screen deleted is in it too, from its copy (`deleted` = 1), so a deletion never rewrites the past.
 */

export const EXPORT_PREFIX = 'export/';
export const EXPORT_STATUS_KEY = 'export:status';
export const exportObjectKey = (table: ExportTable) => `${EXPORT_PREFIX}${table}.csv`;

type Row = Record<string, unknown>;
const ids = (s: string | null | undefined) => (s ?? '').split(',').filter(Boolean).join(';');
const parse = <T>(s: string): T | null => { try { return JSON.parse(s) as T; } catch { return null; } };

/** Every table's rows, from the database as it is now. Pure apart from the audiences it resolves. */
export async function buildExportRows(env: Env, nowMs = Date.now()): Promise<Record<ExportTable, Row[]>> {
  const src = await readExportSource(env.DB);
  return shapeExport(src, nowMs, (a) => resolveAudience(env.DB, a));
}

export async function shapeExport(
  src: ExportSource,
  nowMs: number,
  resolve: (a: Audience) => Promise<number[]>,
): Promise<Record<ExportTable, Row[]>> {
  const today = vnDate(nowMs);

  // Events, the ones deleted from their copies.
  const deletedEvents = src.archived.filter((a) => a.kind === 'event').flatMap((a) => {
    const d = parse<{ event?: Row[]; checkins?: Row[]; invitees?: Row[]; partners?: Row[] }>(a.data);
    const e = d?.event?.[0];
    return e ? [{ e, d: d!, archivedAt: a.archived_at }] : [];
  });
  const dimEvent: Row[] = [
    ...src.events.map((e) => ({
      event_id: e.event_id, title: e.title, kind: e.kind, location: e.location, starts_at: e.starts_at.replace('T', ' '),
      ends_at: e.ends_at?.replace('T', ' ') ?? null, late_minutes: e.late_minutes, team_id: e.team_id,
      partner_team_ids: ids(e.partner_team_ids), created_at: e.created_at, deleted: 0, deleted_at: null,
    })),
    ...deletedEvents.map(({ e, d, archivedAt }) => ({
      event_id: e.id, title: e.title, kind: e.kind, location: e.location, starts_at: String(e.starts_at ?? '').replace('T', ' '),
      ends_at: e.ends_at ? String(e.ends_at).replace('T', ' ') : null, late_minutes: e.late_minutes, team_id: e.team_id ?? null,
      partner_team_ids: (d.partners ?? []).map((p) => p.team_id).join(';'), created_at: e.created_at, deleted: 1, deleted_at: archivedAt,
    })),
  ];

  // Attendance: who was expected (the list taken, or today's audience for an event that has not started or was
  // never reached), and who came. Only events that have started; a check-in outside the list still counts as came.
  const started = (startsAt: string) => vnTime(startsAt) <= nowMs;
  const inviteesOf = new Map<number, Set<number>>();
  for (const i of src.invitees) (inviteesOf.get(i.event_id) ?? inviteesOf.set(i.event_id, new Set()).get(i.event_id)!).add(i.member_id);
  const audienceCache = new Map<string, Promise<number[]>>();
  const checkinsOf = new Map<number, typeof src.checkins>();
  for (const c of src.checkins) (checkinsOf.get(c.event_id) ?? checkinsOf.set(c.event_id, []).get(c.event_id)!).push(c);

  const attendance: Row[] = [];
  const attend = (eventId: number, startsAt: string, lateMinutes: number, expected: Set<number>, checks: Array<{ member_id: number; checked_in_at: string; method: string }>, deleted: number) => {
    const byMember = new Map(checks.map((c) => [c.member_id, c]));
    for (const memberId of new Set([...expected, ...byMember.keys()])) {
      const c = byMember.get(memberId);
      const at = c ? vnIso(c.checked_in_at) : null;
      attendance.push({
        event_id: eventId, member_id: memberId, invited: expected.has(memberId) ? 1 : 0,
        status: attendanceStatus(at ? Date.parse(at) : null, startsAt, lateMinutes),
        checked_in_at: c?.checked_in_at ?? null, method: c?.method ?? null, deleted,
      });
    }
  };
  for (const e of src.events) {
    if (!started(e.starts_at)) continue;
    let expected = inviteesOf.get(e.event_id);
    if (!e.invitees_taken_at) {
      if (!audienceCache.has(e.audience)) audienceCache.set(e.audience, resolve(JSON.parse(e.audience) as Audience));
      expected = new Set(await audienceCache.get(e.audience)!);
    }
    attend(e.event_id, e.starts_at, e.late_minutes, expected ?? new Set(), checkinsOf.get(e.event_id) ?? [], 0);
  }
  for (const { e, d } of deletedEvents) {
    attend(
      Number(e.id), String(e.starts_at), Number(e.late_minutes ?? 0),
      new Set((d.invitees ?? []).map((i) => Number(i.member_id))),
      (d.checkins ?? []).map((c) => ({ member_id: Number(c.member_id), checked_in_at: String(c.checked_in_at), method: String(c.method) })),
      1,
    );
  }

  // Projects and tasks, the deleted ones from their copies.
  const dimProject: Row[] = [
    ...src.projects.map((p) => ({ ...p, partner_team_ids: ids(p.partner_team_ids), deleted: 0, deleted_at: null })),
    ...src.archived.filter((a) => a.kind === 'project').flatMap((a) => {
      const p = parse<{ project?: Row[] }>(a.data)?.project?.[0];
      return p ? [{ project_id: p.id, name: p.name, kind: p.kind, gen_id: p.gen_id ?? null, team_id: p.team_id ?? null, partner_team_ids: '', starts_on: p.starts_on ?? null, ends_on: p.ends_on ?? null, archived_at: p.archived_at ?? null, created_at: p.created_at, deleted: 1, deleted_at: a.archived_at }] : [];
    }),
  ];
  const factTask: Row[] = [
    ...src.tasks.map((t) => ({ ...t, deleted: 0, deleted_at: null })),
    ...src.archived.filter((a) => a.kind === 'task').flatMap((a) => {
      const d = parse<{ task?: Row[]; assignees?: Row[] }>(a.data);
      const t = d?.task?.[0];
      if (!t) return [];
      const base = { task_id: t.id, project_id: t.project_id, title: t.title, status: t.status, priority: t.priority, due_date: t.due_date ?? null, created_by: t.created_by, created_at: t.created_at, done_at: t.done_at ?? null, deleted: 1, deleted_at: a.archived_at };
      const people = d!.assignees ?? [];
      return people.length ? people.map((p) => ({ ...base, member_id: p.member_id, assigned_at: p.assigned_at ?? null })) : [{ ...base, member_id: null, assigned_at: null }];
    }),
  ];
  const taskStatus: Row[] = [
    ...src.taskStatus.map((s) => ({ ...s, deleted: 0 })),
    ...src.archived.filter((a) => a.kind === 'task').flatMap((a) => {
      const d = parse<{ task?: Row[]; activity?: Row[] }>(a.data);
      const taskId = d?.task?.[0]?.id;
      return (d?.activity ?? []).filter((x) => x.to_status).map((x) => ({ task_id: taskId, member_id: x.member_id, from_status: x.from_status ?? null, to_status: x.to_status, at: x.created_at, deleted: 1 }));
    }),
  ];

  // The calendar: from the club's first recorded day to the end of next year, and the periods over it.
  const first = src.firstDay[0]?.day?.slice(0, 10) || today;
  const lastDay = `${Number(today.slice(0, 4)) + 1}-12-31`;
  const periods = src.periods.map((p) => ({ id: p.period_id, startsOn: p.starts_on, endsOn: p.ends_on }));

  return {
    dim_member: src.members.map((m) => ({ ...m, gen_ids: ids(m.gen_ids) })),
    dim_team: src.teams,
    fact_team_membership: src.teamMembers,
    dim_event: dimEvent,
    fact_attendance: attendance,
    dim_project: dimProject,
    fact_task: factTask,
    fact_task_status: taskStatus,
    fact_money: src.money,
    fact_engagement: src.engagement,
    dim_date: dayRange(first, lastDay).map(dimDateRow),
    dim_period: src.periods,
    bridge_date_period: bridgeRows(periods),
  };
}

/** Builds every table and writes it to R2; the status (rows and size per table) goes to KV. */
export async function buildExport(env: Env, nowMs = Date.now()): Promise<ExportStatus> {
  const rows = await buildExportRows(env, nowMs);
  const tables: ExportStatus['tables'] = [];
  for (const table of EXPORT_TABLES) {
    const csv = toCsv(rows[table], COLUMNS[table]);
    const bytes = new TextEncoder().encode(`\uFEFF${csv}`);
    await env.MEDIA.put(exportObjectKey(table), bytes, { httpMetadata: { contentType: 'text/csv; charset=utf-8' } });
    tables.push({ table, rows: rows[table].length, bytes: bytes.byteLength });
  }
  const status: ExportStatus = { builtAt: new Date(nowMs).toISOString(), tables };
  await env.CACHE.put(EXPORT_STATUS_KEY, JSON.stringify(status));
  return status;
}

export async function exportStatus(env: Env): Promise<ExportStatus> {
  const raw = await env.CACHE.get(EXPORT_STATUS_KEY);
  return (raw ? parse<ExportStatus>(raw) : null) ?? { builtAt: null, tables: [] };
}

/**
 * The columns of each table, fixed, so an empty table still has its header and a report's fields never move. A test
 * holds that none of them names an email, a phone, a bank detail, a password or a token.
 */
export const COLUMNS: Record<ExportTable, string[]> = {
  dim_member: ['member_id', 'full_name', 'gen_id', 'gen_name', 'gen_ids', 'status', 'locked', 'team_id', 'created_at', 'left_at'],
  dim_team: ['team_id', 'name', 'sort_order', 'archived_at'],
  fact_team_membership: ['member_id', 'team_id', 'joined_at', 'left_at'],
  dim_event: ['event_id', 'title', 'kind', 'location', 'starts_at', 'ends_at', 'late_minutes', 'team_id', 'partner_team_ids', 'created_at', 'deleted', 'deleted_at'],
  fact_attendance: ['event_id', 'member_id', 'invited', 'status', 'checked_in_at', 'method', 'deleted'],
  dim_project: ['project_id', 'name', 'kind', 'gen_id', 'team_id', 'partner_team_ids', 'starts_on', 'ends_on', 'archived_at', 'created_at', 'deleted', 'deleted_at'],
  fact_task: ['task_id', 'project_id', 'title', 'status', 'priority', 'due_date', 'created_by', 'created_at', 'done_at', 'member_id', 'assigned_at', 'deleted', 'deleted_at'],
  fact_task_status: ['task_id', 'member_id', 'from_status', 'to_status', 'at', 'deleted'],
  fact_money: ['bill_id', 'kind', 'status', 'bill_date', 'opened_at', 'payer_id', 'event_id', 'project_id', 'member_id', 'amount', 'paid_status', 'paid_date', 'claimed_at'],
  fact_engagement: ['member_id', 'action', 'object_id', 'at'],
  dim_date: ['date', 'year', 'quarter', 'month', 'iso_week', 'weekday', 'weekday_name'],
  dim_period: ['period_id', 'name', 'kind', 'starts_on', 'ends_on'],
  bridge_date_period: ['date', 'period_id'],
};
