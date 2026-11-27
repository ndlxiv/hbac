import { dueOf, mailOff, memberWantsMail, type NotificationKind } from '@hbac/contract';
import { getConfigValue } from '../db/config';
import { OWED_FROM } from '../db/owed';
import type { Env } from '../env';
import { vietQrUrl } from '../lib/qr';
import { templates } from '../mail/templates';
import { billMailFailed } from './events';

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
  afterRun?(env: Env, run: { sent: OutboxRow[]; skipped: OutboxRow[]; failed: OutboxRow[]; finalFailures: OutboxRow[] }): Promise<void>;
}

/** Why a member gets no mail: no address, locked, or gone from the club. Null when they do. */
export function memberSkip(m: { email: string | null; active: number; status: string } | undefined, allowAlumni = false): string | null {
  if (!m) return 'Không còn thành viên này.';
  if (!m.email) return 'Chưa có email.';
  if (!m.active) return 'Tài khoản đã khoá.';
  if (m.status !== 'active' && !allowAlumni) return 'Đã rời CLB.';
  return null;
}

/** The button of each kind's mail: what the reader goes to do. */
const ACTION: Partial<Record<NotificationKind, string>> = {
  BILL_PENDING_APPROVAL: 'Xem và duyệt khoản',
  PAYMENT_CLAIMED: 'Xác nhận đã nhận tiền',
  PAYMENT_APPROVED: 'Xem khoản',
  PAYMENT_REJECTED: 'Xem khoản',
  PAYMENT_SETTLED: 'Xem khoản',
  PAYMENT_UNSETTLED: 'Xem khoản',
  REIMBURSE_TO_PAY: 'Xem và hoàn tiền',
  REIMBURSED: 'Xem khoản',
  TASK_ASSIGNED: 'Mở việc',
  TASK_DUE: 'Mở việc',
  TASK_RETURNED: 'Xem việc bị trả lại',
  TASK_SUBMITTED: 'Xem và duyệt việc',
  PROJECT_ADDED: 'Mở dự án',
  ROLE_GRANTED: 'Xem hồ sơ',
  ROLE_REVOKED: 'Xem hồ sơ',
};

const notification: KindHandler = {
  async compose(env, rows) {
    const out = new Map<number, Composed>();
    type Row = { id: number; kind: NotificationKind; title: string; body: string; link: string | null; announcement_id: number | null; email: string | null; full_name: string; active: number; status: string; mail_off: string };
    // 90 ids a statement: D1 binds at most 100 parameters, and the minute job takes up to 200 rows.
    const ids = rows.map((r) => r.ref_id);
    const byId = new Map<number, Row>();
    for (let i = 0; i < ids.length; i += 90) {
      const part = ids.slice(i, i + 90);
      const { results } = await env.DB.prepare(
        `SELECT n.id, n.kind, n.title, n.body, n.link, n.announcement_id, m.email, m.full_name, m.active, m.status, m.mail_off
         FROM notifications n JOIN members m ON m.id = n.member_id WHERE n.id IN (${part.map(() => '?').join(',')})`,
      )
        .bind(...part)
        .all<Row>();
      for (const r of results) byId.set(r.id, r);
    }
    const [club, appUrl] = await Promise.all([getConfigValue(env.DB, 'CLUB_NAME', 'HBAC'), getConfigValue(env.DB, 'PUBLIC_APP_URL', '')]);
    for (const row of rows) {
      const n = byId.get(row.ref_id);
      if (!n) {
        out.set(row.id, { skip: 'Thông báo đã bị thu hồi.' });
        continue;
      }
      // Money that concerns a former member still reaches them; club news does not.
      const skip = memberSkip(n, n.announcement_id === null) ?? (memberWantsMail(n.kind, mailOff(n.mail_off)) ? null : 'Người nhận đã tắt mail loại này.');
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
  // A mail that will not go (failed for good, or nobody to send it to: no address, locked) counts as failed in the
  // announcement's progress, as it did before, so "đang chờ" reaches zero.
  async afterRun(env, run) {
    const ids = [...run.finalFailures, ...run.skipped].map((r) => r.ref_id);
    for (let i = 0; i < ids.length; i += 90) {
      const part = ids.slice(i, i + 90);
      await env.DB.prepare(`UPDATE notifications SET email_status = 'failed' WHERE id IN (${part.map(() => '?').join(',')}) AND email_status IS NOT NULL`)
        .bind(...part)
        .run();
    }
  },
};

/** Why a khoản's mail has nothing to say any more, or null when it is still owed (Plan BM). */
export function billMailSkip(f: { bill_status: string; paid_status: string | null; active: number; email: string | null }): string | null {
  if (f.bill_status !== 'OPEN') return 'Khoản không còn mở.';
  if (f.paid_status === null) return 'Không còn trên khoản.';
  if (f.paid_status !== 'UNPAID') return 'Đã trả hoặc đã báo chuyển khoản.';
  if (!f.active) return 'Tài khoản đang bị khoá.';
  if (!f.email) return 'Chưa có email.';
  return null;
}

interface BillMailFacts {
  member_id: number;
  bill_id: number;
  public_id: string;
  email: string | null;
  full_name: string;
  active: number;
  amount: number | null;
  transfer_content: string | null;
  paid_status: string | null;
  bill_status: string;
  description: string;
  bill_date: string;
  payer_name: string;
  payer_bank_code: string;
  payer_bank_number: string;
  payer_bank_owner: string;
}

/** A khoản's notice or reminder to one person: what they owe, to whom, with the transfer QR (moved from bill_mails). */
function billKind(remind: boolean): KindHandler {
  return {
    async compose(env, rows) {
      const out = new Map<number, Composed>();
      // Exactly the (bill, person) pairs of the run, 40 to a statement (2 parameters each, D1 binds at most 100).
      const facts = new Map<string, BillMailFacts>();
      for (let i = 0; i < rows.length; i += 40) {
        const part = rows.slice(i, i + 40);
        const { results } = await env.DB.prepare(
          `WITH q(bill_id, member_id) AS (VALUES ${part.map(() => '(?, ?)').join(', ')})
           SELECT m.id AS member_id, b.id AS bill_id, b.public_id, m.email, m.full_name, m.active, s.amount, s.transfer_content, s.paid_status,
                  b.status AS bill_status, b.description, ${OWED_FROM} AS bill_date,
                  p.full_name AS payer_name, p.bank_code AS payer_bank_code, p.bank_number AS payer_bank_number, p.bank_owner AS payer_bank_owner
           FROM q JOIN bills b ON b.id = q.bill_id JOIN members m ON m.id = q.member_id JOIN members p ON p.id = b.paid_by_member_id
           LEFT JOIN splits s ON s.bill_id = b.id AND s.member_id = m.id`,
        )
          .bind(...part.flatMap((r) => [r.ref_id, r.member_id]))
          .all<BillMailFacts>();
        for (const f of results) facts.set(`${f.bill_id}:${f.member_id}`, f);
      }
      const [club, appUrl, threshold] = await Promise.all([
        getConfigValue(env.DB, 'CLUB_NAME', 'HBAC'),
        getConfigValue(env.DB, 'PUBLIC_APP_URL', ''),
        getConfigValue(env.DB, 'REMINDER_DAYS_THRESHOLD', '2').then(Number),
      ]);
      for (const row of rows) {
        const f = facts.get(`${row.ref_id}:${row.member_id}`);
        const skip = f ? billMailSkip(f) : 'Khoản không còn.';
        if (skip !== null || !f) {
          out.set(row.id, { skip: skip ?? 'Khoản không còn.' });
          continue;
        }
        const vars = {
          memberName: f.full_name,
          billId: f.bill_id,
          publicId: f.public_id,
          description: f.description,
          amount: Number(f.amount),
          payerName: f.payer_name,
          transferContent: f.transfer_content ?? '',
          qrUrl: vietQrUrl({ bankCode: f.payer_bank_code, bankNumber: f.payer_bank_number, bankOwner: f.payer_bank_owner }, Number(f.amount), f.transfer_content ?? ''),
          appUrl,
        };
        const mail = remind ? templates.reminder({ ...vars, daysOverdue: dueOf(f.bill_date, threshold).daysPastDue }, club) : templates.billNotice(vars, club);
        out.set(row.id, { to: f.email!, ...mail });
      }
      return out;
    },
    afterSent: remind
      ? (db, row) => [db.prepare('UPDATE splits SET reminder_count = reminder_count + 1 WHERE bill_id = ? AND member_id = ?').bind(row.ref_id, row.member_id)]
      : undefined,
    // A mail that failed for the last time: the bill's creator is told in the app (it also shows on the bill).
    async afterRun(env, run) {
      const perBill = new Map<number, number>();
      for (const r of run.finalFailures) perBill.set(r.ref_id, (perBill.get(r.ref_id) ?? 0) + 1);
      for (const [billId, n] of perBill) await billMailFailed(env, billId, n);
    },
  };
}

export const KIND_HANDLERS: Record<OutboxKind, KindHandler> = {
  notification,
  bill_notice: billKind(false),
  bill_remind: billKind(true),
};
