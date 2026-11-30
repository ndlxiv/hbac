import { dueOf, mailOff, memberWantsMail, type NotificationKind } from '@hbac/contract';
import { getConfigValue } from '../db/config';
import { OWED_FROM } from '../db/owed';
import type { Env } from '../env';
import { payTo, transferContent } from '../lib/qr';
import { calendarLinks, type CalendarLinks } from '../mail/calendar-links';
import { templates, type PayTo } from '../mail/templates';

/** 2026-12-05 as 05/12/2026, as every date in a mail reads. */
const vnDay = (iso: string): string => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : iso);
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
  EVENT_REMINDER: 'Xem sự kiện',
  PROJECT_ADDED: 'Mở dự án',
  ROLE_GRANTED: 'Xem hồ sơ',
  ROLE_REVOKED: 'Xem hồ sơ',
};

/**
 * For each event reminder (Plan DI F), the "Thêm vào lịch" links: the event is the one its link names (`?event=`).
 * One small read for the run; an event deleted since gets no links.
 */
async function calendarsFor(env: Env, list: Array<{ id: number; kind: NotificationKind; link: string | null }>): Promise<Map<number, CalendarLinks>> {
  const out = new Map<number, CalendarLinks>();
  const asks = list
    .filter((n) => n.kind === 'EVENT_REMINDER')
    .map((n) => ({ n, eventId: Number(/[?&]event=(\d+)/.exec(n.link ?? '')?.[1] ?? 0) }))
    .filter((a) => a.eventId > 0);
  if (asks.length === 0) return out;
  const ids = [...new Set(asks.map((a) => a.eventId))].slice(0, 90);
  const { results } = await env.DB.prepare(`SELECT id, title, starts_at, ends_at, location FROM events WHERE id IN (${ids.map(() => '?').join(',')})`)
    .bind(...ids)
    .all<{ id: number; title: string; starts_at: string; ends_at: string | null; location: string | null }>();
  const appUrl = await getConfigValue(env.DB, 'PUBLIC_APP_URL', '');
  const byEvent = new Map(results.map((e) => [e.id, calendarLinks({ title: e.title, startsAt: e.starts_at, endsAt: e.ends_at, location: e.location || null, details: appUrl ? `${appUrl.replace(/\/$/, '')}/portal` : '' })]));
  for (const a of asks) {
    const links = byEvent.get(a.eventId);
    if (links) out.set(a.n.id, links);
  }
  return out;
}

/** The notifications that ask their reader to transfer money (Plan CS): they carry the transfer's QR. */
const OWES: ReadonlySet<NotificationKind> = new Set(['PAYMENT_REJECTED', 'PAYMENT_UNSETTLED']);

/**
 * For each notification asking for a transfer, where to: a share still owed by its reader (the payer said it did not
 * arrive, or took a confirmation back) goes to the khoản's payer; a club reimbursement goes to the one who spent.
 * The khoản is the one its link names (`?bill=`). Rare, so one small batch for the run.
 */
async function paymentsFor(env: Env, list: Array<{ id: number; kind: NotificationKind; link: string | null; member_id: number }>, club: string): Promise<Map<number, { pay: PayTo | null; whose: string }>> {
  const out = new Map<number, { pay: PayTo | null; whose: string }>();
  const asks = list
    .map((n) => ({ n, ref: /[?&]bill=([^&#]+)/.exec(n.link ?? '')?.[1] ?? '' }))
    .filter(({ n, ref }) => ref && (OWES.has(n.kind) || n.kind === 'REIMBURSE_TO_PAY'));
  if (!asks.length) return out;
  const stmts = asks.map(({ n, ref }) =>
    n.kind === 'REIMBURSE_TO_PAY'
      ? env.DB.prepare(
          `SELECT b.id AS bill_id, b.total_amount AS amount, NULL AS transfer_content, NULL AS paid_status, p.full_name AS payer_name, p.bank_code, p.bank_number, p.bank_owner
           FROM bills b JOIN members p ON p.id = b.paid_by_member_id WHERE b.public_id = ? OR CAST(b.id AS TEXT) = ?`,
        ).bind(ref, ref)
      : env.DB.prepare(
          `SELECT b.id AS bill_id, s.amount, s.transfer_content, s.paid_status, p.full_name AS payer_name, p.bank_code, p.bank_number, p.bank_owner
           FROM bills b JOIN splits s ON s.bill_id = b.id AND s.member_id = ? JOIN members p ON p.id = b.paid_by_member_id
           WHERE b.public_id = ? OR CAST(b.id AS TEXT) = ?`,
        ).bind(n.member_id, ref, ref),
  );
  type Fact = { bill_id: number; amount: number; transfer_content: string | null; paid_status: string | null; payer_name: string; bank_code: string | null; bank_number: string | null; bank_owner: string | null };
  const results = await env.DB.batch<Fact>(stmts);
  asks.forEach(({ n }, i) => {
    const f = results[i]?.results[0];
    if (!f || f.paid_status === 'PAID') return;
    const content = f.transfer_content ?? transferContent(club, f.bill_id, f.payer_name);
    out.set(n.id, { pay: payTo({ bankCode: f.bank_code, bankNumber: f.bank_number, bankOwner: f.bank_owner }, Number(f.amount), content), whose: f.payer_name });
  });
  return out;
}

const notification: KindHandler = {
  async compose(env, rows) {
    const out = new Map<number, Composed>();
    type Row = { id: number; member_id: number; kind: NotificationKind; title: string; body: string; link: string | null; announcement_id: number | null; email: string | null; full_name: string; active: number; status: string; mail_off: string };
    // 90 ids a statement: D1 binds at most 100 parameters, and the minute job takes up to 200 rows.
    const ids = rows.map((r) => r.ref_id);
    const byId = new Map<number, Row>();
    for (let i = 0; i < ids.length; i += 90) {
      const part = ids.slice(i, i + 90);
      const { results } = await env.DB.prepare(
        `SELECT n.id, n.member_id, n.kind, n.title, n.body, n.link, n.announcement_id, m.email, m.full_name, m.active, m.status, m.mail_off
         FROM notifications n JOIN members m ON m.id = n.member_id WHERE n.id IN (${part.map(() => '?').join(',')})`,
      )
        .bind(...part)
        .all<Row>();
      for (const r of results) byId.set(r.id, r);
    }
    const [club, appUrl] = await Promise.all([getConfigValue(env.DB, 'CLUB_NAME', 'HBAC'), getConfigValue(env.DB, 'PUBLIC_APP_URL', '')]);
    const payments = await paymentsFor(env, [...byId.values()], club);
    const calendars = await calendarsFor(env, [...byId.values()]);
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
      const owed = payments.get(n.id);
      const mail =
        n.announcement_id !== null
          ? templates.announcement({ fullName: n.full_name, title: n.title, body: n.body, appUrl }, club)
          : templates.notification({ fullName: n.full_name, title: n.title, body: n.body, link: n.link ?? '', action: ACTION[n.kind], appUrl, ...(owed ? { pay: owed.pay, payWhose: owed.whose } : {}), calendar: calendars.get(n.id) ?? null }, club);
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
          pay: payTo({ bankCode: f.payer_bank_code, bankNumber: f.payer_bank_number, bankOwner: f.payer_bank_owner }, Number(f.amount), f.transfer_content ?? ''),
          dueDate: vnDay(dueOf(f.bill_date, threshold).dueDate),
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
