import {
  EXPORT_KEY_DAYS, isExportTable, periodProblem, vnIso, vnStamp,
  type ExportKey, type ExportStatus, type Me, type NewExportKey, type Ok, type Period, type PeriodInput,
} from '@hbac/contract';
import {
  deletePeriodRow, getPeriodRow, insertExportKey, insertPeriod, listExportKeyRows, listPeriodRows, revokeExportKeyRow,
  touchExportKey, updatePeriodRow, usableExportKey, type ExportKeyRow, type PeriodRow,
} from '../db/analytics';
import { getAuthRowById } from '../db/members';
import { logEvent } from '../db/log';
import type { Env } from '../env';
import { badRequest, notFound } from '../lib/errors';
import { loadMe } from './auth';
import { buildExport, exportObjectKey, exportStatus } from './export';

/** Periods and export keys (Plan U, parts 2 and 3); analytics.manage, checked by the router. */

const toPeriod = (r: PeriodRow): Period => ({ id: r.id, name: r.name, kind: r.kind, startsOn: r.starts_on, endsOn: r.ends_on });

function sanitizePeriod(raw: unknown): PeriodInput {
  const d = (raw ?? {}) as Partial<Record<keyof PeriodInput, unknown>>;
  const p = {
    name: String(d.name ?? '').trim().replace(/\s+/g, ' '),
    kind: String(d.kind ?? '') as PeriodInput['kind'],
    startsOn: String(d.startsOn ?? '').trim(),
    endsOn: String(d.endsOn ?? '').trim(),
  };
  const problem = periodProblem(p);
  if (problem) throw badRequest(problem);
  return p;
}

export async function listPeriods(env: Env): Promise<Period[]> {
  return (await listPeriodRows(env.DB)).map(toPeriod);
}

export async function createPeriod(env: Env, me: Me, raw: unknown): Promise<Period> {
  const p = sanitizePeriod(raw);
  const id = await insertPeriod(env.DB, p, Number(me.memberId));
  await logEvent(env.DB, 'INFO', 'CREATE_PERIOD', `#${id} "${p.name}" ${p.startsOn} ${p.endsOn}`, me.fullName);
  return toPeriod((await getPeriodRow(env.DB, id))!);
}

export async function updatePeriod(env: Env, me: Me, id: number, raw: unknown): Promise<Period> {
  const p = sanitizePeriod(raw);
  if (!(await updatePeriodRow(env.DB, id, p))) throw notFound('Không tìm thấy kỳ.');
  await logEvent(env.DB, 'INFO', 'UPDATE_PERIOD', `#${id} "${p.name}" ${p.startsOn} ${p.endsOn}`, me.fullName);
  return toPeriod((await getPeriodRow(env.DB, id))!);
}

export async function deletePeriod(env: Env, me: Me, id: number): Promise<Ok> {
  const row = await getPeriodRow(env.DB, id);
  if (!row || !(await deletePeriodRow(env.DB, id))) throw notFound('Không tìm thấy kỳ.');
  await logEvent(env.DB, 'INFO', 'DELETE_PERIOD', `#${id} "${row.name}"`, me.fullName);
  return { success: true };
}

// --- Export keys ---------------------------------------------------------------

const toKey = (r: ExportKeyRow): ExportKey => ({
  id: r.id,
  name: r.name,
  memberName: r.member_name,
  createdAt: vnIso(r.created_at)!,
  expiresAt: vnIso(r.expires_at)!,
  revokedAt: r.revoked_at ? vnIso(r.revoked_at)! : null,
  lastUsedAt: r.last_used_at ? vnIso(r.last_used_at)! : null,
});

const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
export async function hashExportKey(secret: string): Promise<string> {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret))));
}

export const KEY_NAME_MAX = 60;

export async function listExportKeys(env: Env): Promise<ExportKey[]> {
  return (await listExportKeyRows(env.DB)).map(toKey);
}

/** A new key: 32 random bytes, shown once; only its SHA-256 is kept. It lives a year. */
export async function createExportKey(env: Env, me: Me, nameRaw: unknown, nowMs = Date.now()): Promise<NewExportKey> {
  const name = String(nameRaw ?? '').trim().replace(/\s+/g, ' ');
  if (!name) throw badRequest('Đặt tên cho khoá, ví dụ "Power BI của Ban Chủ nhiệm".');
  if (name.length > KEY_NAME_MAX) throw badRequest(`Tên khoá dài tối đa ${KEY_NAME_MAX} ký tự.`);
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const secret = `hbx_${hex(bytes)}`;
  const expires = vnStamp(nowMs + EXPORT_KEY_DAYS * 86_400_000);
  const id = await insertExportKey(env.DB, Number(me.memberId), name, await hashExportKey(secret), expires);
  await logEvent(env.DB, 'INFO', 'CREATE_EXPORT_KEY', `#${id} "${name}"`, me.fullName);
  const key = (await listExportKeyRows(env.DB)).find((k) => k.id === id)!;
  return { key: toKey(key), secret };
}

export async function revokeExportKey(env: Env, me: Me, id: number): Promise<Ok> {
  if (!(await revokeExportKeyRow(env.DB, id))) throw notFound('Không tìm thấy khoá, hoặc khoá đã thu hồi.');
  await logEvent(env.DB, 'INFO', 'REVOKE_EXPORT_KEY', `#${id}`, me.fullName);
  return { success: true };
}

export async function getExportStatus(env: Env): Promise<ExportStatus> {
  return exportStatus(env);
}

export async function buildExportNow(env: Env, me: Me): Promise<ExportStatus> {
  const status = await buildExport(env);
  await logEvent(env.DB, 'INFO', 'BUILD_EXPORT', `${status.tables.reduce((n, t) => n + t.rows, 0)} dòng`, me.fullName);
  return status;
}

// --- Reading a table with a key ------------------------------------------------

const TEXT_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
  'Content-Type': 'text/plain; charset=utf-8',
};
const refuse = (status: number, text: string) => new Response(text, { status, headers: TEXT_HEADERS });

/**
 * GET /api/export/<table>.csv?key=… (or Authorization: Bearer <key>): hand-registered, since it answers CSV, and NOT
 * public: it needs a key made in Cài đặt, not revoked, within its year, whose holder can still sign in and still holds
 * analytics.manage. Every use is logged. A table not built yet is built first.
 */
export async function serveExport(env: Env, request: Request, tableRaw: string): Promise<Response> {
  const url = new URL(request.url);
  const bearer = request.headers.get('Authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
  const secret = url.searchParams.get('key') ?? bearer ?? '';
  if (!/^hbx_[0-9a-f]{64}$/.test(secret)) return refuse(401, 'Thiếu khoá xuất dữ liệu, hoặc khoá không đúng.');
  const table = tableRaw.replace(/\.csv$/, '');
  if (!isExportTable(table)) return refuse(404, 'Không có bảng này.');
  const key = await usableExportKey(env.DB, await hashExportKey(secret), vnStamp());
  const holder = key ? await getAuthRowById(env.DB, key.member_id) : null;
  const me = holder ? await loadMe(env.DB, holder) : null;
  if (!key || !me || !me.permissions.includes('analytics.manage')) return refuse(401, 'Khoá đã thu hồi, hết hạn, hoặc người giữ khoá không còn quyền.');

  let object = await env.MEDIA.get(exportObjectKey(table));
  if (!object) {
    await buildExport(env);
    object = await env.MEDIA.get(exportObjectKey(table));
  }
  if (!object) return refuse(503, 'Chưa dựng được dữ liệu. Thử lại sau ít phút.');
  await touchExportKey(env.DB, key.id);
  await logEvent(env.DB, 'INFO', 'EXPORT_READ', `${table} khoá #${key.id}`, me.fullName);
  return new Response(object.body, {
    headers: {
      ...TEXT_HEADERS,
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `inline; filename="${table}.csv"`,
    },
  });
}
