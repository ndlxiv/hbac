import type { DashboardFilter } from '@hbac/contract';
import { VN_OFFSET_MS, dueOf, vnIso } from '@hbac/contract';
import type { AgingBucket, DashboardData, DebtItem, Me, MemberDebts, MonthlyPoint, PendingCounts, PendingPayment, UnpaidDebtSummaryRow, UnsettledShare } from '@hbac/contract';
import { tasksForMeStatement } from '../db/tasks';
import { getConfigValue } from '../db/config';
import { can } from './rbac';
import type { Env } from '../env';
import { TAG_COLUMNS, TAG_JOINS, toTag } from './reimburse';
import { count, firstRow, rows } from '../db/rows';
import { vietQrUrl } from '../lib/qr';
import { vnDate } from './task-rules';
import { OWED_FROM } from '../db/owed';

/**
 * Read models.
 *
 * Every one of these was previously a full-sheet read followed by a linear
 * scan in JavaScript (`getDataRange().getValues()` then a for-loop). They are
 * now indexed queries, which is the single largest behavioural difference of
 * the migration: cost stops growing with the size of the whole history.
 */

/** Whole days between a date string and now. */
function daysSince(dateStr: string, now = new Date()): number {
  const then = new Date(dateStr);
  if (Number.isNaN(then.getTime())) return 0;
  return Math.floor((now.getTime() - then.getTime()) / 86_400_000);
}

interface DebtJoinRow {
  bill_id: number;
  description: string;
  amount: number;
  transfer_content: string;
  paid_status: 'PAID' | 'UNPAID' | 'PENDING';
  paid_date: string | null;
  bill_date: string;
  /** The day it began to be owed (Plan AR, OWED_FROM). */
  owed_from: string;
  payer_id: number;
  payer_name: string;
  payer_bank_code: string;
  payer_bank_number: string;
  payer_bank_owner: string;
}

function toDebtItem(r: DebtJoinRow, threshold: number): DebtItem {
  const item: DebtItem = {
    billId: r.bill_id,
    description: r.description,
    amount: r.amount,
    // Derived, never stored: see the note in domain/bills.ts.
    qrUrl: vietQrUrl(
      { bankCode: r.payer_bank_code, bankNumber: r.payer_bank_number, bankOwner: r.payer_bank_owner },
      r.amount,
      r.transfer_content,
    ),
    transferContent: r.transfer_content,
    payerName: r.payer_name,
    payerId: String(r.payer_id),
    date: r.bill_date,
    daysOverdue: daysSince(r.owed_from),
    ...dueOf(r.owed_from, threshold),
    pending: r.paid_status === 'PENDING',
  };
  if (r.paid_date) item.paidDate = r.paid_date;
  else if (r.payer_bank_code && r.payer_bank_number) item.payerBank = { bankCode: r.payer_bank_code, bankNumber: r.payer_bank_number, bankOwner: r.payer_bank_owner };
  return item;
}

const DEBT_SELECT = `
  SELECT s.bill_id, b.description, s.amount, s.transfer_content, s.paid_status, s.paid_date,
         b.bill_date, ${OWED_FROM} AS owed_from,
         b.paid_by_member_id AS payer_id,
         p.full_name  AS payer_name,
         p.bank_code  AS payer_bank_code,
         p.bank_number AS payer_bank_number,
         p.bank_owner AS payer_bank_owner
  FROM splits s
  JOIN bills   b ON b.id = s.bill_id
  JOIN members p ON p.id = b.paid_by_member_id
  WHERE s.member_id = ?
    AND b.status IN ('OPEN', 'DONE')`;

export async function getMyDebts(env: Env, member: Me): Promise<MemberDebts> {
  const id = Number(member.memberId);

  // Settled shares: the 200 most recent (Plan BK: Cá nhân pages them on the screen; it was 20).
  // The reminder threshold rides the same round trip: it decides each share's due date (Plan CE A4).
  const [unpaid, paid, config] = await env.DB.batch<DebtJoinRow>([
    env.DB.prepare(`${DEBT_SELECT} AND s.paid_status != 'PAID' ORDER BY s.bill_id DESC`).bind(id),
    env.DB.prepare(`${DEBT_SELECT} AND s.paid_status = 'PAID' ORDER BY s.bill_id DESC LIMIT 200`).bind(id),
    env.DB.prepare("SELECT value FROM system_config WHERE key = 'REMINDER_DAYS_THRESHOLD'"),
  ]);
  const stored = Number(rows(config as unknown as D1Result<{ value: string }>)[0]?.value);
  const threshold = Number.isFinite(stored) ? stored : 2;

  const debts = rows(unpaid).map((r) => toDebtItem(r, threshold));
  return {
    totalDebt: debts.reduce((sum, d) => sum + d.amount, 0),
    debts,
    paidHistory: rows(paid).map((r) => toDebtItem(r, threshold)),
  };
}

/** The last `count` months as 'YYYY-MM', oldest first, including the current one. */
export function recentMonths(count: number, now = new Date()): string[] {
  const out: string[] = [];
  // Months of the Vietnam calendar: on the 1st before 07:00 the UTC month is still the previous one.
  const vn = new Date(now.getTime() + VN_OFFSET_MS);
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(vn.getUTCFullYear(), vn.getUTCMonth() - i, 1));
    out.push(d.toISOString().slice(0, 7));
  }
  return out;
}

const AGING_LABELS: Record<AgingBucket['key'], string> = {
  current: 'Trong hạn',
  d1_7: 'Quá 1–7 ngày',
  d8_30: 'Quá 8–30 ngày',
  // Kept short so it fits the category axis on one line at 11px; the longer
  // wording wrapped to two lines and left that tick taller than its siblings.
  d30_plus: 'Quá > 30 ngày',
};

export async function getDashboardData(env: Env, raw?: unknown): Promise<DashboardData> {
  const input = raw as Partial<DashboardFilter> | null | undefined;
  const date = /^\d{4}-\d{2}-\d{2}$/;
  const filter = typeof input?.from === 'string' && typeof input.to === 'string'
    && date.test(input.from) && date.test(input.to) && input.from <= input.to
    ? { from: input.from, to: input.to, group: input.group === 'day' || input.group === 'week' ? input.group : 'month' as const }
    : undefined;
  const threshold = Number(await getConfigValue(env.DB, 'REMINDER_DAYS_THRESHOLD', '2'));
  // The first of this month in Vietnam, not in UTC (which lags 7 hours).
  const monthStartStr = `${vnDate(Date.now()).slice(0, 8)}01`;

  // A share is overdue past the threshold: its bill is older than this day (daysSince > threshold).
  const overdueBefore = vnDate(Date.now(), -threshold);
  const [owedRows, paidRow, overdueRows, overdueSum, memberCount] = await env.DB.batch<any>([
    // Outstanding per member, biggest first.
    env.DB.prepare(`
      SELECT s.member_id, m.full_name, SUM(s.amount) AS total, COUNT(*) AS n
      FROM splits s
      JOIN bills   b ON b.id = s.bill_id
      JOIN members m ON m.id = s.member_id
      WHERE s.paid_status != 'PAID' AND b.status IN ('OPEN', 'DONE')
      GROUP BY s.member_id, m.full_name
      ORDER BY total DESC`),
    // Collected this month.
    env.DB.prepare(`
      SELECT COALESCE(SUM(amount), 0) AS paid, COUNT(*) AS n
      FROM splits
      WHERE paid_status = 'PAID' AND paid_date >= ? AND paid_date < date(?, '+1 day')`).bind(filter?.from ?? monthStartStr, filter?.to ?? vnDate(Date.now())),
    // Overdue lines for the "needs chasing" panel.
    env.DB.prepare(`
      SELECT s.bill_id, m.full_name, s.amount, b.description, ${OWED_FROM} AS bill_date
      FROM splits s
      JOIN bills   b ON b.id = s.bill_id
      JOIN members m ON m.id = s.member_id
      WHERE s.paid_status != 'PAID' AND b.status IN ('OPEN', 'DONE')
      ORDER BY ${OWED_FROM} ASC
      LIMIT 100`),
    // Every overdue share, counted and summed (the list above stops at 20).
    env.DB.prepare(`
      SELECT COUNT(*) AS n, COALESCE(SUM(s.amount), 0) AS total
      FROM splits s JOIN bills b ON b.id = s.bill_id
      WHERE s.paid_status != 'PAID' AND b.status IN ('OPEN', 'DONE') AND ${OWED_FROM} < ?`).bind(overdueBefore),
    env.DB.prepare("SELECT COUNT(*) AS n FROM members WHERE active = 1 AND status = 'active'"),
  ]);

  const debtCount = rows<any>(owedRows).reduce((s: number, r: any) => s + Number(r.n ?? 0), 0);
  const byMember = rows<any>(owedRows).map((r: any) => ({
    memberId: String(r.member_id),
    memberName: r.full_name as string,
    totalDebt: Number(r.total),
  }));

  const overdueDebts = rows<any>(overdueRows)
    .map((r: any) => ({
      billId: Number(r.bill_id),
      memberName: r.full_name as string,
      amount: Number(r.amount),
      description: r.description as string,
      // Days past the due date, as the reminder and Cá nhân say it (Plan CE A4), not days since the khoản.
      daysOverdue: dueOf(r.bill_date, threshold).daysPastDue,
    }))
    .filter((d) => d.daysOverdue > 0)
    .slice(0, 20);

  const [monthly, aging, [owedR, paidR, tagRows]] = await Promise.all([
    getMonthlyTrend(env, filter),
    getAging(env, threshold),
    env.DB.batch<any>([
      env.DB.prepare("SELECT COALESCE(SUM(total_amount), 0) AS total, COUNT(*) AS n FROM bills WHERE kind = 'reimburse' AND status = 'OPEN'"),
      env.DB.prepare(
        "SELECT COALESCE(SUM(total_amount), 0) AS total FROM bills WHERE kind = 'reimburse' AND status = 'DONE' AND reimbursed_at >= ?",
      ).bind(monthStartStr),
      // Money per event or project: bills and reimbursements that went live.
      env.DB.prepare(
        `SELECT ${TAG_COLUMNS}, SUM(b.total_amount) AS total, COUNT(*) AS n
         FROM bills b ${TAG_JOINS}
         WHERE b.status IN ('OPEN', 'DONE') AND (b.event_id IS NOT NULL OR b.project_id IS NOT NULL)
         GROUP BY b.event_id, b.project_id ORDER BY total DESC LIMIT 20`,
      ),
    ]),
  ]);

  return {
    stats: {
      totalDebt: byMember.reduce((s, m) => s + m.totalDebt, 0),
      debtCount,
      overdueCount: Number(firstRow<any>(overdueSum)?.n ?? 0),
      overdueAmount: Number(firstRow<any>(overdueSum)?.total ?? 0),
      paidAmount: Number(firstRow<any>(paidRow)?.paid ?? 0),
      paidCount: Number(firstRow<any>(paidRow)?.n ?? 0),
      members: Number(firstRow<any>(memberCount)?.n ?? 0),
    },
    overdueDebts,
    byMember,
    monthly,
    aging,
    reimburse: {
      owed: Number(firstRow<any>(owedR)?.total ?? 0),
      owedCount: Number(firstRow<any>(owedR)?.n ?? 0),
      paidThisMonth: Number(firstRow<any>(paidR)?.total ?? 0),
    },
    byTag: rows<any>(tagRows)
      .map((r: any) => {
        const tag = toTag(r);
        return tag ? { ...tag, total: Number(r.total), bills: Number(r.n) } : null;
      })
      .filter((t): t is NonNullable<typeof t> => t !== null),
  };
}

/**
 * Billed vs collected, by month.
 *
 * Two separate aggregates rather than one join: a bill raised in June and paid
 * in August belongs to June's "billed" and August's "collected". Joining them
 * would force one date to stand for both and quietly misattribute the money.
 *
 * Months with no activity are filled with zeroes so the axis stays continuous —
 * a gap in the series would read as missing data rather than a quiet month.
 */
async function getMonthlyTrend(env: Env, filter?: DashboardFilter): Promise<MonthlyPoint[]> {
  const months = recentMonths(6);
  const from = filter?.from ?? `${months[0]}-01`;
  const to = filter?.to ?? vnDate(Date.now());
  const bucket = (column: string) => filter?.group === 'day' ? `date(${column})`
    : filter?.group === 'week' ? `date(${column}, '-6 days', 'weekday 1')`
    : `substr(${column}, 1, 7)`;

  const [billedRows, collectedRows] = await env.DB.batch<any>([
    env.DB.prepare(`
      SELECT ${bucket('b.bill_date')} AS month, SUM(s.amount) AS total
      FROM splits s
      JOIN bills b ON b.id = s.bill_id
      WHERE b.status IN ('OPEN', 'DONE') AND b.bill_date >= ? AND b.bill_date < date(?, '+1 day')
      GROUP BY month`).bind(from, to),
    env.DB.prepare(`
      SELECT ${bucket('s.paid_date')} AS month, SUM(s.amount) AS total
      FROM splits s
      JOIN bills b ON b.id = s.bill_id
      WHERE s.paid_status = 'PAID' AND s.paid_date IS NOT NULL
        AND b.status IN ('OPEN', 'DONE') AND s.paid_date >= ? AND s.paid_date < date(?, '+1 day')
      GROUP BY month`).bind(from, to),
  ]);

  const billed = new Map(rows<any>(billedRows).map((r) => [r.month as string, Number(r.total)]));
  const collected = new Map(rows<any>(collectedRows).map((r) => [r.month as string, Number(r.total)]));

  const periods = filter ? [...new Set([...billed.keys(), ...collected.keys()])].sort() : months;
  return periods.map((month) => ({
    month,
    billed: billed.get(month) ?? 0,
    collected: collected.get(month) ?? 0,
  }));
}

/**
 * Outstanding money bucketed by how far past the reminder threshold it is.
 *
 * Buckets are counted in SQL so the whole split table never has to be read
 * into the Worker.
 */
async function getAging(env: Env, threshold: number): Promise<AgingBucket[]> {
  const { results } = await env.DB.prepare(`
    SELECT
      CASE
        WHEN julianday('now', '+7 hours') - julianday(${OWED_FROM}) <= ?      THEN 'current'
        WHEN julianday('now', '+7 hours') - julianday(${OWED_FROM}) <= ? + 7  THEN 'd1_7'
        WHEN julianday('now', '+7 hours') - julianday(${OWED_FROM}) <= ? + 30 THEN 'd8_30'
        ELSE 'd30_plus'
      END AS bucket,
      SUM(s.amount) AS amount,
      COUNT(*)      AS n
    FROM splits s
    JOIN bills b ON b.id = s.bill_id
    WHERE s.paid_status != 'PAID' AND b.status IN ('OPEN', 'DONE')
    GROUP BY bucket`).bind(threshold, threshold, threshold).all<{ bucket: AgingBucket['key']; amount: number; n: number }>();

  const found = new Map(results.map((r) => [r.bucket, r]));
  // Always emit all four, in order: a missing bucket means zero, and dropping
  // it would silently change which bar sits where between refreshes.
  return (['current', 'd1_7', 'd8_30', 'd30_plus'] as const).map((key) => ({
    key,
    label: AGING_LABELS[key],
    amount: Number(found.get(key)?.amount ?? 0),
    count: Number(found.get(key)?.n ?? 0),
  }));
}

export async function getUnpaidDebtSummary(env: Env): Promise<UnpaidDebtSummaryRow[]> {
  const { results } = await env.DB.prepare(`
    SELECT s.member_id, m.full_name, SUM(s.amount) AS total
    FROM splits s
    JOIN bills   b ON b.id = s.bill_id
    JOIN members m ON m.id = s.member_id
    WHERE s.paid_status != 'PAID' AND b.status IN ('OPEN', 'DONE')
    GROUP BY s.member_id, m.full_name
    HAVING total > 0
    ORDER BY total DESC`).all<{ member_id: number; full_name: string; total: number }>();

  return results.map((r) => ({
    memberId: String(r.member_id),
    fullName: r.full_name,
    totalDebt: Number(r.total),
  }));
}

const PENDING_PAYMENT_SELECT = `
  SELECT s.bill_id, s.member_id, m.full_name AS member_name, b.description, s.amount,
         p.full_name AS payer_name, b.paid_by_member_id AS payer_id, b.bill_date, s.claimed_at
  FROM splits s
  JOIN bills   b ON b.id = s.bill_id
  JOIN members m ON m.id = s.member_id
  JOIN members p ON p.id = b.paid_by_member_id
  WHERE s.paid_status = 'PENDING' AND b.status IN ('OPEN', 'DONE')`;

function toPendingPayment(r: any): PendingPayment {
  return {
    billId: Number(r.bill_id),
    memberId: String(r.member_id),
    memberName: r.member_name,
    description: r.description,
    amount: Number(r.amount),
    payerName: r.payer_name,
    payerId: String(r.payer_id),
    billDate: r.bill_date,
    claimedAt: vnIso(r.claimed_at),
  };
}

export async function getAllPendingPayments(env: Env): Promise<PendingPayment[]> {
  const { results } = await env.DB.prepare(`${PENDING_PAYMENT_SELECT} ORDER BY s.bill_id DESC`).all<any>();
  return results.map(toPendingPayment);
}

/** JSON with every object's keys in order, so the same profile always gives the same text. */
function stableJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableJson).join(',')}]`;
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${stableJson(o[k])}`).join(',')}}`;
  }
  return JSON.stringify(v) ?? 'null';
}

/**
 * A fingerprint of a profile as the signed-in page holds it: roles, access,
 * status, Ban, name, bank, picture. Order-proof (roles and permissions sorted)
 * so it changes only when something did. FNV-1a, 32 bits: telling "changed"
 * from "same", nothing secret.
 */
export function profileStamp(member: Me): string {
  const shape = {
    ...member,
    roles: [...(member.roles ?? [])].sort((a, b) => a.id - b.id),
    permissions: [...(member.permissions ?? [])].sort(),
  };
  const text = stableJson(shape);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

export async function getPendingCounts(env: Env, member: Me): Promise<PendingCounts> {
  const approver = can(member, 'bills.approve');
  // Reimbursements to pay back are fund.pay's to-do (Plan AR), apart from approving.
  const funder = can(member, 'fund.pay');
  const me = Number(member.memberId);

  // Every member's 60 s poll (Plan AE 3.2): the three club-wide counts only for approvers, who see
  // them; everyone else's batch is three statements instead of six. Alumni have no board.
  const mine = [
    env.DB.prepare(
      `SELECT
        (SELECT COUNT(*) FROM splits s JOIN bills b ON b.id = s.bill_id
         WHERE s.paid_status = 'PENDING' AND b.status IN ('OPEN','DONE') AND b.paid_by_member_id = ?1) AS n,
        (SELECT COUNT(*) FROM splits s JOIN bills b ON b.id = s.bill_id
         WHERE s.member_id = ?1 AND s.paid_status = 'UNPAID' AND b.status = 'OPEN' AND b.paid_by_member_id != ?1) AS unpaid`,
    ).bind(me),
    env.DB.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(requires_ack), 0) AS acknowledgements FROM notifications WHERE member_id = ? AND read_at IS NULL').bind(me),
    ...(member.status === 'active' ? [tasksForMeStatement(env.DB, me)] : []),
  ];
  // Their own reimbursement waits for somebody else (ownReimbursementProblem), so it is not their to-do.
  const own = (approver || funder) && !(member.roles ?? []).some((r) => r.isSystem) ? " AND NOT (kind = 'reimburse' AND (created_by = ? OR paid_by_member_id = ?))" : '';
  const ownBinds = own ? [me, me] : [];
  const club = approver
    ? [
        env.DB.prepare(`SELECT COUNT(*) AS n FROM bills WHERE status = 'PENDING_APPROVAL'${own}`).bind(...ownBinds),
        env.DB.prepare(
          `SELECT COUNT(*) AS n FROM splits s JOIN bills b ON b.id = s.bill_id
           WHERE s.paid_status = 'PENDING' AND b.status IN ('OPEN','DONE')`,
        ),
      ]
    : [];
  const fund = funder ? [env.DB.prepare(`SELECT COUNT(*) AS n FROM bills WHERE kind = 'reimburse' AND status = 'OPEN'${own}`).bind(...ownBinds)] : [];
  const mail = member.status === 'active' && can(member, 'mail.campaigns') && can(member, 'mail.approve')
    ? [env.DB.prepare("SELECT COUNT(*) AS n FROM mail_campaigns WHERE approval_state = 'requested'")]
    : [];
  const results = await env.DB.batch<{ n: number; unpaid?: number; acknowledgements?: number }>([...mine, ...club, ...fund, ...mail]);
  const [owner, unread] = results;
  const tasks = member.status === 'active' ? results[2] : undefined;
  const [bills, all] = approver ? results.slice(mine.length, mine.length + club.length) : [];
  const reimburse = funder ? results[mine.length + club.length] : undefined;

  return {
    ownerPending: count(owner),
    unpaidForMe: Number(owner?.results[0]?.unpaid ?? 0),
    acknowledgements: Number(unread?.results[0]?.acknowledgements ?? 0),
    campaignsToApprove: mail.length ? count(results[mine.length + club.length + fund.length]) : 0,
    // A member must not learn the club-wide queue depth.
    pendingBills: approver ? count(bills) : 0,
    adminPending: approver ? count(all) : 0,
    unreadNotifications: count(unread),
    tasksForMe: tasks ? count(tasks) : 0,
    reimbursePending: funder ? count(reimburse) : 0,
    profileStamp: profileStamp(member),
  };
}

/**
 * Everything still owed on bills the caller paid for.
 *
 * Includes PENDING as well as UNPAID so the payer has one list to work
 * through rather than two screens for the same job.
 */
export async function getUnsettledShares(env: Env, member: Me): Promise<UnsettledShare[]> {
  const { results } = await env.DB.prepare(`
    SELECT s.bill_id, s.member_id, m.full_name, b.description, s.amount, s.paid_status, b.bill_date
    FROM splits s
    JOIN bills   b ON b.id = s.bill_id
    JOIN members m ON m.id = s.member_id
    WHERE b.paid_by_member_id = ?
      AND s.paid_status != 'PAID'
      AND b.status IN ('OPEN', 'DONE')
    ORDER BY b.bill_date ASC, s.bill_id DESC`)
    .bind(Number(member.memberId))
    .all<any>();

  return results.map((r: any) => ({
    billId: Number(r.bill_id),
    memberId: String(r.member_id),
    memberName: r.full_name,
    description: r.description,
    amount: Number(r.amount),
    paidStatus: r.paid_status,
    daysOverdue: daysSince(r.bill_date),
  }));
}
