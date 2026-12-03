/**
 * Plan DV: the club's outside channels and what waits to go to them. SQL only; the rules are in domain/webhooks.ts.
 * Every instant is Vietnam time (`datetime('now', '+7 hours')`).
 */

export const WEBHOOK_NOW = "datetime('now', '+7 hours')";
/** A claim this old was cut off mid-send (the platform's limit, a crash): taken again. */
const STALE_CLAIM = '-3 minutes';

export interface ChannelRow {
  id: number;
  name: string;
  provider: string;
  target_json: string;
  secret_enc: string;
  kinds: string;
  enabled: number;
  failures: number;
  disabled_reason: string | null;
  last_sent_at: string | null;
  last_error: string | null;
  created_by: number | null;
  created_at: string;
  updated_at: string;
}

const COLUMNS = 'id, name, provider, target_json, secret_enc, kinds, enabled, failures, disabled_reason, last_sent_at, last_error, created_by, created_at, updated_at';

export async function listChannelRows(db: D1Database): Promise<ChannelRow[]> {
  return (await db.prepare(`SELECT ${COLUMNS} FROM webhook_channels ORDER BY id`).all<ChannelRow>()).results;
}

export const getChannelRow = (db: D1Database, id: number): Promise<ChannelRow | null> =>
  db.prepare(`SELECT ${COLUMNS} FROM webhook_channels WHERE id = ?`).bind(id).first<ChannelRow>();

/** Messages not yet sent, per channel. */
export async function pendingByChannel(db: D1Database): Promise<Map<number, number>> {
  const { results } = await db.prepare("SELECT channel_id, COUNT(*) AS n FROM webhook_outbox WHERE status = 'pending' GROUP BY channel_id").all<{ channel_id: number; n: number }>();
  return new Map(results.map((r) => [r.channel_id, r.n]));
}

export interface ChannelWrite {
  name: string;
  provider: string;
  targetJson: string;
  secretEnc: string;
  kinds: string;
  enabled: boolean;
}

export async function insertChannel(db: D1Database, w: ChannelWrite, createdBy: number): Promise<number> {
  const row = await db
    .prepare('INSERT INTO webhook_channels (name, provider, target_json, secret_enc, kinds, enabled, created_by) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id')
    .bind(w.name, w.provider, w.targetJson, w.secretEnc, w.kinds, w.enabled ? 1 : 0, createdBy)
    .first<{ id: number }>();
  return row!.id;
}

/** Saving always clears the system's own reason for switching a channel off and its count of refusals: a person looked at it. */
export async function updateChannel(db: D1Database, id: number, w: ChannelWrite, resetError: boolean): Promise<boolean> {
  const r = await db
    .prepare(
      `UPDATE webhook_channels SET name = ?, provider = ?, target_json = ?, secret_enc = ?, kinds = ?, enabled = ?,
         failures = 0, disabled_reason = NULL${resetError ? ', last_error = NULL, paused_until = NULL' : ''}, updated_at = ${WEBHOOK_NOW}
       WHERE id = ?`,
    )
    .bind(w.name, w.provider, w.targetJson, w.secretEnc, w.kinds, w.enabled ? 1 : 0, id)
    .run();
  return (r.meta?.changes ?? 0) > 0;
}

export const clearChannelError = (db: D1Database, id: number): Promise<D1Result> =>
  db.prepare('UPDATE webhook_channels SET last_error = NULL WHERE id = ?').bind(id).run();

export async function deleteChannelRow(db: D1Database, id: number): Promise<ChannelRow | null> {
  const row = await getChannelRow(db, id);
  if (!row) return null;
  await db.prepare('DELETE FROM webhook_channels WHERE id = ?').bind(id).run();
  return row;
}

/** Channels switched on, the ones a new message may be queued for. */
export async function listEnabledChannels(db: D1Database): Promise<Array<Pick<ChannelRow, 'id' | 'kinds'>>> {
  return (await db.prepare('SELECT id, kinds FROM webhook_channels WHERE enabled = 1 ORDER BY id').all<Pick<ChannelRow, 'id' | 'kinds'>>()).results;
}

export interface QueuedWebhook {
  channelId: number;
  eventKey: string;
  payloadJson: string;
}

/** One row per channel and event: a second delivery of the same event (a retry, two writes) is ignored by the key. */
export async function enqueueWebhooks(db: D1Database, items: readonly QueuedWebhook[]): Promise<void> {
  const statements = items.map((i) =>
    db.prepare('INSERT OR IGNORE INTO webhook_outbox (channel_id, event_key, payload_json) VALUES (?, ?, ?)').bind(i.channelId, i.eventKey, i.payloadJson),
  );
  for (let i = 0; i < statements.length; i += 50) await db.batch(statements.slice(i, i + 50));
}

export const deletePendingWebhooks = (db: D1Database, eventKey: string): Promise<D1Result> =>
  db.prepare("DELETE FROM webhook_outbox WHERE event_key = ? AND status = 'pending'").bind(eventKey).run();

export interface ClaimedWebhook {
  id: number;
  channel_id: number;
  event_key: string;
  payload_json: string;
  attempts: number;
  created_at: string;
}

/**
 * Takes rows to send with one UPDATE ... RETURNING, so a click and the minute job together never send one twice.
 * A claim left for more than 3 minutes is taken again. `minAgeSeconds` leaves the youngest to the run that queued them.
 */
export async function claimWebhooks(db: D1Database, limit: number, minAgeSeconds = 0): Promise<ClaimedWebhook[]> {
  const age = minAgeSeconds > 0 ? `AND o.created_at <= datetime('now', '+7 hours', '-${Math.floor(minAgeSeconds)} seconds')` : '';
  const { results } = await db
    .prepare(
      `UPDATE webhook_outbox SET claimed_at = ${WEBHOOK_NOW}, attempts = attempts + 1
       WHERE id IN (
         SELECT o.id FROM webhook_outbox o JOIN webhook_channels c ON c.id = o.channel_id
         WHERE o.status = 'pending' AND c.enabled = 1 AND o.next_at <= ${WEBHOOK_NOW}
           AND (c.paused_until IS NULL OR c.paused_until <= ${WEBHOOK_NOW})
           AND NOT EXISTS (
             SELECT 1 FROM webhook_outbox active
             WHERE active.channel_id = o.channel_id AND active.status = 'pending'
               AND active.claimed_at > datetime('now', '+7 hours', '${STALE_CLAIM}')
           )
           AND (o.claimed_at IS NULL OR o.claimed_at <= datetime('now', '+7 hours', '${STALE_CLAIM}')) ${age}
         ORDER BY o.id LIMIT ?)
       RETURNING id, channel_id, event_key, payload_json, attempts, created_at`,
    )
    .bind(Math.max(1, Math.floor(limit)))
    .all<ClaimedWebhook>();
  return [...results].sort((a, b) => a.id - b.id);
}

export const markWebhookSent = (db: D1Database, rowId: number, channelId: number): Promise<D1Result[]> =>
  db.batch([
    db.prepare(`UPDATE webhook_outbox SET status = 'sent', error = NULL, claimed_at = NULL, sent_at = ${WEBHOOK_NOW} WHERE id = ?`).bind(rowId),
    db.prepare(`UPDATE webhook_channels SET failures = 0, last_sent_at = ${WEBHOOK_NOW}, last_error = NULL WHERE id = ?`).bind(channelId),
  ]);

/** Back to the queue for another try after `seconds`; a rate limit does not count as a try. */
export function rescheduleWebhook(db: D1Database, rowId: number, channelId: number, seconds: number, error: string, countsAsTry: boolean): Promise<D1Result[]> {
  const delay = `+${Math.max(1, Math.floor(seconds))} seconds`;
  return db.batch([
    db
      .prepare(
        `UPDATE webhook_outbox SET claimed_at = NULL, error = ?, next_at = datetime('now', '+7 hours', ?)${countsAsTry ? '' : ', attempts = MAX(0, attempts - 1)'} WHERE id = ?`,
      )
      .bind(error, delay, rowId),
    countsAsTry
      ? db.prepare('UPDATE webhook_channels SET last_error = ?, failures = 0 WHERE id = ?').bind(error, channelId)
      : db.prepare("UPDATE webhook_channels SET last_error = ?, failures = 0, paused_until = datetime('now', '+7 hours', ?) WHERE id = ?").bind(error, delay, channelId),
  ]);
}

/** Rows a run claimed and did not reach go back as they were. */
export async function releaseWebhooks(db: D1Database, ids: readonly number[]): Promise<void> {
  if (ids.length === 0) return;
  await db.prepare(`UPDATE webhook_outbox SET claimed_at = NULL, attempts = MAX(0, attempts - 1) WHERE id IN (${ids.map(() => '?').join(',')})`).bind(...ids).run();
}

export const failWebhook = (db: D1Database, rowId: number, channelId: number, error: string, malformed = false): Promise<D1Result[]> =>
  db.batch([
    db.prepare("UPDATE webhook_outbox SET status = 'failed', claimed_at = NULL, error = ? WHERE id = ?").bind(error, rowId),
    db.prepare(`UPDATE webhook_channels SET last_error = ?${malformed ? '' : ', failures = 0'} WHERE id = ?`).bind(error, channelId),
  ]);

/** One more message the channel refused as malformed (a 400). Returns how many in a row. */
export async function countRefusal(db: D1Database, channelId: number): Promise<number> {
  const row = await db.prepare('UPDATE webhook_channels SET failures = failures + 1 WHERE id = ? RETURNING failures').bind(channelId).first<{ failures: number }>();
  return row?.failures ?? 0;
}

export const disableChannel = (db: D1Database, channelId: number, reason: string): Promise<D1Result> =>
  db.prepare(`UPDATE webhook_channels SET enabled = 0, disabled_reason = ?, last_error = ?, updated_at = ${WEBHOOK_NOW} WHERE id = ?`).bind(reason, reason, channelId).run();

/** What the hourly job clears: done rows after 14 days, and waiting ones nobody could send for a day. */
export async function purgeWebhookRows(db: D1Database): Promise<{ removed: number; expired: number }> {
  const expired = await db
    .prepare(`UPDATE webhook_outbox SET status = 'failed', claimed_at = NULL, error = 'Quá hạn, không gửi được trong một ngày.' WHERE status = 'pending' AND created_at <= datetime('now', '+7 hours', '-1 day')`)
    .run();
  const removed = await db
    .prepare(`DELETE FROM webhook_outbox WHERE status IN ('sent', 'failed') AND created_at <= datetime('now', '+7 hours', '-14 days')`)
    .run();
  return { removed: removed.meta?.changes ?? 0, expired: expired.meta?.changes ?? 0 };
}
