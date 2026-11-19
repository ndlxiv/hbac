/**
 * What a screen deletes stays for the reports (Plan U, part 1): before a row goes, a copy of it and of what goes with
 * it is kept in `archived_records`. Screens keep deleting as they always did; only the export reads the copies.
 */
export type ArchiveKind = 'event' | 'checkin' | 'task' | 'project' | 'announcement' | 'bill_splits';

/**
 * Reads what is about to go (each part a SELECT taking the record's ids) and returns the statement keeping it, for the
 * caller to put first in the batch that deletes. Nothing to keep (the record is already gone): null.
 */
export async function archiveStatement(
  db: D1Database,
  kind: ArchiveKind,
  recordId: number,
  parts: Record<string, { sql: string; bind: unknown[] }>,
  actorId: number | null,
): Promise<D1PreparedStatement | null> {
  const names = Object.keys(parts);
  const results = await db.batch(names.map((n) => db.prepare(parts[n]!.sql).bind(...parts[n]!.bind)));
  const data: Record<string, unknown[]> = {};
  names.forEach((n, i) => { data[n] = results[i]?.results ?? []; });
  if (names.every((n) => data[n]!.length === 0)) return null;
  return db
    .prepare('INSERT INTO archived_records (kind, record_id, data, archived_by) VALUES (?, ?, ?, ?)')
    .bind(kind, recordId, JSON.stringify(data), actorId);
}

/** Runs `statements` with the copy first, so the copy exists exactly when the delete happened. */
export async function batchKeepingCopy(db: D1Database, copy: D1PreparedStatement | null, statements: D1PreparedStatement[]): Promise<D1Result[]> {
  return db.batch([...(copy ? [copy] : []), ...statements]);
}

/** Records it after the answer when the Worker can (`env.defer`), at once otherwise (tests, the cron). */
export async function noteActivity(env: { DB: D1Database; defer?: (p: Promise<unknown>) => void }, memberId: number, action: 'login' | 'open_doc' | 'open_notification', objectId: number | null = null): Promise<void> {
  const work = recordActivity(env.DB, memberId, action, objectId);
  if (env.defer) env.defer(work);
  else await work;
}

/** One thing a member did that the analysis counts (Plan U, part 1): ids only. Never throws: it must not fail the read. */
export async function recordActivity(db: D1Database, memberId: number, action: 'login' | 'open_doc' | 'open_notification', objectId: number | null = null): Promise<void> {
  try {
    await db.prepare('INSERT INTO activity_events (member_id, action, object_id) VALUES (?, ?, ?)').bind(memberId, action, objectId).run();
  } catch {
    // An activity line that fails is a lost data point, never a failed sign-in or read.
  }
}
