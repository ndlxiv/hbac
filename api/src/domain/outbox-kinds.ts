import type { NotificationKind } from '@hbac/contract';
import { getConfigValue } from '../db/config';
import type { Env } from '../env';
import { templates } from '../mail/templates';

/**
 * What each kind of outbox mail says and does (Plan CL 3). A kind writes its rows' mail from what is true when it is
 * sent, in one read for all its rows, and may skip one ("no longer true"); it may add writes to the batch that marks a
 * mail sent, and act once a run is over (tell a screen, tell someone a mail failed for good).
 */
export type OutboxKind = 'notification' | 'bill_notice' | 'bill_remind';

export interface OutboxRow {
  id: number;
  kind: OutboxKind;
  ref_id: number;
  member_id: number;
  attempts: number;
}

export type Composed = { to: string; subject: string; html: string; text?: string } | { skip: string };

export interface KindHandler {
  compose(env: Env, rows: OutboxRow[]): Promise<Map<number, Composed>>;
  afterSent?(db: D1Database, row: OutboxRow): D1PreparedStatement[];
  afterRun?(env: Env, run: { sent: OutboxRow[]; failed: OutboxRow[]; finalFailures: OutboxRow[] }): Promise<void>;
}

/** Why a member gets no mail: no address, locked, or gone from the club. Null when they do. */
export function memberSkip(m: { email: string | null; active: number; status: string } | undefined, allowAlumni = false): string | null {
  if (!m) return 'Không còn thành viên này.';
  if (!m.email) return 'Chưa có email.';
  if (!m.active) return 'Tài khoản đã khoá.';
  if (m.status !== 'active' && !allowAlumni) return 'Đã rời CLB.';
  return null;
}

/**
 * The notifications that also go by mail (Plan CL 3, chosen 27/11/2026). A khoản waiting for approval mails its
 * approvers at once ("cần gửi ngay khi bill được tạo"); announcements go when their sender ticks "Gửi kèm email".
 */
export const MAILED_KINDS: ReadonlySet<NotificationKind> = new Set<NotificationKind>(['BILL_PENDING_APPROVAL']);

/** The button of each kind's mail: what the reader goes to do. */
const ACTION: Partial<Record<NotificationKind, string>> = { BILL_PENDING_APPROVAL: 'Xem và duyệt khoản' };

const notification: KindHandler = {
  async compose(env, rows) {
    const out = new Map<number, Composed>();
    const ids = rows.map((r) => r.ref_id);
    const { results } = await env.DB.prepare(
      `SELECT n.id, n.kind, n.title, n.body, n.link, n.announcement_id, m.email, m.full_name, m.active, m.status
       FROM notifications n JOIN members m ON m.id = n.member_id WHERE n.id IN (${ids.map(() => '?').join(',')})`,
    )
      .bind(...ids)
      .all<{ id: number; kind: NotificationKind; title: string; body: string; link: string | null; announcement_id: number | null; email: string | null; full_name: string; active: number; status: string }>();
    const byId = new Map(results.map((r) => [r.id, r]));
    const [club, appUrl] = await Promise.all([getConfigValue(env.DB, 'CLUB_NAME', 'HBAC'), getConfigValue(env.DB, 'PUBLIC_APP_URL', '')]);
    for (const row of rows) {
      const n = byId.get(row.ref_id);
      if (!n) {
        out.set(row.id, { skip: 'Thông báo đã bị thu hồi.' });
        continue;
      }
      // Money that concerns a former member still reaches them; club news does not.
      const skip = memberSkip(n, n.announcement_id === null);
      if (skip) {
        out.set(row.id, { skip });
        continue;
      }
      const mail =
        n.announcement_id !== null
          ? templates.announcement({ fullName: n.full_name, title: n.title, body: n.body, appUrl }, club)
          : templates.notification({ fullName: n.full_name, title: n.title, body: n.body, link: n.link ?? '', action: ACTION[n.kind], appUrl }, club);
      out.set(row.id, { to: n.email!, ...mail });
    }
    return out;
  },
  // An announcement's own counts (Gửi kèm email's progress, its receipts) follow the outbox.
  afterSent(db, row) {
    return [db.prepare("UPDATE notifications SET email_status = 'sent' WHERE id = ? AND email_status IS NOT NULL").bind(row.ref_id)];
  },
  async afterRun(env, run) {
    if (run.finalFailures.length === 0) return;
    const ids = run.finalFailures.map((r) => r.ref_id);
    await env.DB.prepare(`UPDATE notifications SET email_status = 'failed' WHERE id IN (${ids.map(() => '?').join(',')}) AND email_status IS NOT NULL`)
      .bind(...ids)
      .run();
  },
};

export const KIND_HANDLERS: Record<OutboxKind, KindHandler> = {
  notification,
  // Moved here from bill_mails in the next step (Plan CL 3, part 2).
  bill_notice: { compose: async (_env, rows) => new Map(rows.map((r) => [r.id, { skip: 'Chưa chuyển sang hộp thư đi.' }])) },
  bill_remind: { compose: async (_env, rows) => new Map(rows.map((r) => [r.id, { skip: 'Chưa chuyển sang hộp thư đi.' }])) },
};
