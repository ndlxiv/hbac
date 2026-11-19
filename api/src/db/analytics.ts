import type { PeriodInput } from '@hbac/contract';

/** Periods and export keys (Plan U, parts 2 and 3): the only place their SQL lives. */

export interface PeriodRow {
  id: number;
  name: string;
  kind: PeriodInput['kind'];
  starts_on: string;
  ends_on: string;
}

export async function listPeriodRows(db: D1Database): Promise<PeriodRow[]> {
  const { results } = await db.prepare('SELECT id, name, kind, starts_on, ends_on FROM periods ORDER BY starts_on DESC, id DESC').all<PeriodRow>();
  return results;
}

export async function getPeriodRow(db: D1Database, id: number): Promise<PeriodRow | null> {
  return db.prepare('SELECT id, name, kind, starts_on, ends_on FROM periods WHERE id = ?').bind(id).first<PeriodRow>();
}

export async function insertPeriod(db: D1Database, p: PeriodInput, by: number): Promise<number> {
  const res = await db.prepare('INSERT INTO periods (name, kind, starts_on, ends_on, created_by) VALUES (?, ?, ?, ?, ?)').bind(p.name, p.kind, p.startsOn, p.endsOn, by).run();
  return Number(res.meta.last_row_id);
}

export async function updatePeriodRow(db: D1Database, id: number, p: PeriodInput): Promise<boolean> {
  const res = await db.prepare('UPDATE periods SET name = ?, kind = ?, starts_on = ?, ends_on = ? WHERE id = ?').bind(p.name, p.kind, p.startsOn, p.endsOn, id).run();
  return res.meta.changes > 0;
}

export async function deletePeriodRow(db: D1Database, id: number): Promise<boolean> {
  const res = await db.prepare('DELETE FROM periods WHERE id = ?').bind(id).run();
  return res.meta.changes > 0;
}

export interface ExportKeyRow {
  id: number;
  name: string;
  member_name: string;
  created_at: string;
  expires_at: string;
  revoked_at: string | null;
  last_used_at: string | null;
}

export async function listExportKeyRows(db: D1Database): Promise<ExportKeyRow[]> {
  const { results } = await db
    .prepare(
      `SELECT k.id, k.name, m.full_name AS member_name, k.created_at, k.expires_at, k.revoked_at, k.last_used_at
       FROM export_keys k JOIN members m ON m.id = k.member_id ORDER BY k.revoked_at IS NOT NULL, k.created_at DESC`,
    )
    .all<ExportKeyRow>();
  return results;
}

export async function insertExportKey(db: D1Database, memberId: number, name: string, hash: string, expiresAt: string): Promise<number> {
  const res = await db.prepare('INSERT INTO export_keys (member_id, name, key_hash, expires_at) VALUES (?, ?, ?, ?)').bind(memberId, name, hash, expiresAt).run();
  return Number(res.meta.last_row_id);
}

export async function revokeExportKeyRow(db: D1Database, id: number): Promise<boolean> {
  const res = await db.prepare("UPDATE export_keys SET revoked_at = datetime('now', '+7 hours') WHERE id = ? AND revoked_at IS NULL").bind(id).run();
  return res.meta.changes > 0;
}

/**
 * The key a hash belongs to, if it may still read: not revoked, not past its end, and held by someone who can still
 * sign in and still holds analytics.manage (a key outlives no one's access).
 */
export async function usableExportKey(db: D1Database, hash: string, nowStamp: string): Promise<{ id: number; member_id: number } | null> {
  return db
    .prepare(
      `SELECT k.id, k.member_id FROM export_keys k JOIN members m ON m.id = k.member_id
       WHERE k.key_hash = ? AND k.revoked_at IS NULL AND k.expires_at > ? AND m.active = 1 AND m.status = 'active'`,
    )
    .bind(hash, nowStamp)
    .first<{ id: number; member_id: number }>();
}

export async function touchExportKey(db: D1Database, id: number): Promise<void> {
  await db.prepare("UPDATE export_keys SET last_used_at = datetime('now', '+7 hours') WHERE id = ?").bind(id).run();
}
