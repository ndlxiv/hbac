import type {
  DashboardData, DebtItem, Member, MemberDebts, PendingBill, PendingCounts,
  PendingPayment, UnpaidDebtSummaryRow,
} from '@hbac/contract';
import { getConfigValue } from '../db/config';
import type { Env } from '../env';
import { count, firstRow, rows } from '../db/rows';
import { vietQrUrl } from '../lib/qr';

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
  payer_name: string;
  payer_bank_code: string;
  payer_bank_number: string;
  payer_bank_owner: string;
}

function toDebtItem(r: DebtJoinRow): DebtItem {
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
    date: r.bill_date,
    daysOverdue: daysSince(r.bill_date),
    pending: r.paid_status === 'PENDING',
  };
  if (r.paid_date) item.paidDate = r.paid_date;
  return item;
}

const DEBT_SELECT = `
  SELECT s.bill_id, b.description, s.amount, s.transfer_content, s.paid_status, s.paid_date,
         b.bill_date,
         p.full_name  AS payer_name,
         p.bank_code  AS payer_bank_code,
         p.bank_number AS payer_bank_number,
         p.bank_owner AS payer_bank_owner
  FROM splits s
  JOIN bills   b ON b.id = s.bill_id
  JOIN members p ON p.id = b.paid_by_member_id
  WHERE s.member_id = ?
    AND b.status IN ('OPEN', 'DONE')`;

export async function getMyDebts(env: Env, member: Member): Promise<MemberDebts> {
  const id = Number(member.memberId);

  const [unpaid, paid] = await env.DB.batch<DebtJoinRow>([
    env.DB.prepare(`${DEBT_SELECT} AND s.paid_status != 'PAID' ORDER BY s.bill_id DESC`).bind(id),
    env.DB.prepare(`${DEBT_SELECT} AND s.paid_status = 'PAID' ORDER BY s.bill_id DESC LIMIT 20`).bind(id),
  ]);

  const debts = rows(unpaid).map(toDebtItem);
  return {
    totalDebt: debts.reduce((sum, d) => sum + d.amount, 0),
    debts,
    paidHistory: rows(paid).map(toDebtItem),
  };
}

export async function getDashboardData(env: Env): Promise<DashboardData> {
  const threshold = Number(await getConfigValue(env.DB, 'REMINDER_DAYS_THRESHOLD', '2'));
  const monthStart = new Date();
  monthStart.setDate(1);
  const monthStartStr = monthStart.toISOString().slice(0, 10);

  const [owedRows, paidRow, overdueRows] = await env.DB.batch<any>([
    // Outstanding per member, biggest first.
    env.DB.prepare(`
      SELECT s.member_id, m.full_name, SUM(s.amount) AS total
      FROM splits s
      JOIN bills   b ON b.id = s.bill_id
      JOIN members m ON m.id = s.member_id
      WHERE s.paid_status != 'PAID' AND b.status IN ('OPEN', 'DONE')
      GROUP BY s.member_id, m.full_name
      ORDER BY total DESC`),
    // Collected this month.
    env.DB.prepare(`
      SELECT COALESCE(SUM(amount), 0) AS paid
      FROM splits
      WHERE paid_status = 'PAID' AND paid_date >= ?`).bind(monthStartStr),
    // Overdue lines for the "needs chasing" panel.
    env.DB.prepare(`
      SELECT s.bill_id, m.full_name, s.amount, b.description, b.bill_date
      FROM splits s
      JOIN bills   b ON b.id = s.bill_id
      JOIN members m ON m.id = s.member_id
      WHERE s.paid_status != 'PAID' AND b.status IN ('OPEN', 'DONE')
      ORDER BY b.bill_date ASC
      LIMIT 100`),
  ]);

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
      daysOverdue: daysSince(r.bill_date),
    }))
    .filter((d) => d.daysOverdue > threshold)
    .slice(0, 20);

  return {
    stats: {
      totalDebt: byMember.reduce((s, m) => s + m.totalDebt, 0),
      overdueCount: overdueDebts.length,
      paidAmount: Number(firstRow<any>(paidRow)?.paid ?? 0),
    },
    overdueDebts,
    byMember,
  };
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

export async function getPendingBills(env: Env): Promise<PendingBill[]> {
  const { results: bills } = await env.DB.prepare(`
    SELECT b.id, b.description, b.total_amount, b.bill_date,
           p.full_name AS payer_name, c.full_name AS created_by_name
    FROM bills b
    JOIN members p ON p.id = b.paid_by_member_id
    JOIN members c ON c.id = b.created_by
    WHERE b.status = 'PENDING_APPROVAL'
    ORDER BY b.id DESC`).all<any>();

  if (bills.length === 0) return [];

  // One query for every split, indexed by bill — not one query per bill.
  const ids = bills.map((b: any) => b.id);
  const { results: splits } = await env.DB.prepare(`
    SELECT s.bill_id, m.full_name, s.amount
    FROM splits s
    JOIN members m ON m.id = s.member_id
    WHERE s.bill_id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all<any>();

  const byBill = new Map<number, Array<{ name: string; amount: number }>>();
  for (const s of splits) {
    const list = byBill.get(s.bill_id) ?? [];
    list.push({ name: s.full_name, amount: Number(s.amount) });
    byBill.set(s.bill_id, list);
  }

  return bills.map((b: any) => ({
    billId: String(b.id),
    description: b.description,
    total: Number(b.total_amount),
    payerName: b.payer_name,
    date: b.bill_date,
    createdByName: b.created_by_name,
    members: byBill.get(b.id) ?? [],
  }));
}

const PENDING_PAYMENT_SELECT = `
  SELECT s.bill_id, s.member_id, m.full_name AS member_name, b.description, s.amount,
         p.full_name AS payer_name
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
  };
}

/** Payments on bills this member owns — the only ones they may confirm. */
export async function getPendingPaymentsForOwner(env: Env, member: Member): Promise<PendingPayment[]> {
  const { results } = await env.DB.prepare(
    `${PENDING_PAYMENT_SELECT} AND b.paid_by_member_id = ? ORDER BY s.bill_id DESC`,
  )
    .bind(Number(member.memberId))
    .all<any>();
  return results.map(toPendingPayment);
}

export async function getAllPendingPayments(env: Env): Promise<PendingPayment[]> {
  const { results } = await env.DB.prepare(`${PENDING_PAYMENT_SELECT} ORDER BY s.bill_id DESC`).all<any>();
  return results.map(toPendingPayment);
}

export async function getPendingCounts(env: Env, member: Member): Promise<PendingCounts> {
  const isAdmin = member.role === 'admin';

  const [owner, bills, all] = await env.DB.batch<{ n: number }>([
    env.DB.prepare(
      `SELECT COUNT(*) AS n FROM splits s JOIN bills b ON b.id = s.bill_id
       WHERE s.paid_status = 'PENDING' AND b.status IN ('OPEN','DONE') AND b.paid_by_member_id = ?`,
    ).bind(Number(member.memberId)),
    env.DB.prepare("SELECT COUNT(*) AS n FROM bills WHERE status = 'PENDING_APPROVAL'"),
    env.DB.prepare(
      `SELECT COUNT(*) AS n FROM splits s JOIN bills b ON b.id = s.bill_id
       WHERE s.paid_status = 'PENDING' AND b.status IN ('OPEN','DONE')`,
    ),
  ]);

  return {
    ownerPending: count(owner),
    // A member must not learn the club-wide queue depth.
    pendingBills: isAdmin ? count(bills) : 0,
    adminPending: isAdmin ? count(all) : 0,
  };
}
