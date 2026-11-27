import { foldText, vnIso, type ApprovalDone, type ApprovalTodo, type BillKind, type BillStatus, type Me, type MyApprovalRow, type MyApprovals, type MyApprovalsQuery } from '@hbac/contract';
import type { Env } from '../env';
import { can } from './rbac';
import { ownReimbursementProblem } from './reimburse';

/**
 * Duyệt, one row per khoản (Plan BV). Every row is something the caller can act on, or something they
 * did, decided by the record: only the payer confirms a share, only a holder of bills.approve sees the
 * approval and the reimbursement, and the done list is each person's own work.
 */

/** The most each source reads. Newest first, so a long-serving approver sees their recent history. */
const SOURCE_LIMIT = 500;
const PAGE_MAX = 100;

interface BillLine {
  id: number; kind: BillKind; status: BillStatus; description: string; bill_date: string;
  total_amount: number; created_by: number; paid_by_member_id: number; payer: string; creator: string;
}
const BILL = `b.id, b.kind, b.status, b.description, b.bill_date, b.total_amount, b.created_by, b.paid_by_member_id,
  p.full_name AS payer, c.full_name AS creator`;
const FROM = `FROM bills b JOIN members p ON p.id = b.paid_by_member_id JOIN members c ON c.id = b.created_by`;

function line(b: BillLine, what: ApprovalTodo | ApprovalDone, amount: number, extra: Partial<MyApprovalRow> = {}): MyApprovalRow {
  return {
    billId: b.id, kind: b.kind, status: b.status, description: b.description, date: b.bill_date,
    payerName: b.payer, createdByName: b.creator, what, amount, ...extra,
  };
}

async function todoRows(env: Env, me: Me): Promise<MyApprovalRow[]> {
  const id = Number(me.memberId);
  const approver = can(me, 'bills.approve');
  // Paying a reimbursement back is fund.pay (Plan AR), apart from approving: each sees their own part of the queue.
  const funder = can(me, 'fund.pay');
  const rows: MyApprovalRow[] = [];

  if (approver || funder) {
    const where = [approver ? "b.status = 'PENDING_APPROVAL'" : '', funder ? "(b.kind = 'reimburse' AND b.status = 'OPEN')" : ''].filter(Boolean).join(' OR ');
    const { results } = await env.DB.prepare(
      `SELECT ${BILL}, CASE b.status WHEN 'PENDING_APPROVAL' THEN 'approve' ELSE 'refund' END AS what
       ${FROM}
       WHERE ${where}
       ORDER BY b.bill_date, b.id LIMIT ${SOURCE_LIMIT}`,
    ).all<BillLine & { what: ApprovalTodo }>();
    for (const b of results) {
      // Their own reimbursement waits for somebody else (unless they hold the system role).
      if (ownReimbursementProblem(me, b)) continue;
      rows.push(line(b, b.what, b.total_amount));
    }
  }

  const { results: confirm } = await env.DB.prepare(
    `SELECT ${BILL}, COUNT(*) AS shares, SUM(s.amount) AS amount, MIN(s.claimed_at) AS since
     ${FROM} JOIN splits s ON s.bill_id = b.id
     WHERE b.paid_by_member_id = ? AND b.status IN ('OPEN', 'DONE') AND s.paid_status = 'PENDING'
     GROUP BY b.id ORDER BY b.bill_date, b.id LIMIT ${SOURCE_LIMIT}`,
  ).bind(id).all<BillLine & { shares: number; amount: number; since: string | null }>();
  for (const b of confirm) rows.push(line(b, 'confirm', Number(b.amount), { shares: Number(b.shares), ...(b.since ? { at: vnIso(b.since) } : {}) }));

  return rows;
}

async function doneRows(env: Env, me: Me): Promise<MyApprovalRow[]> {
  const id = Number(me.memberId);
  const [approved, rejected, confirmed, reimbursed] = await env.DB.batch<BillLine & { at: string; shares?: number; amount?: number }>([
    env.DB.prepare(`SELECT ${BILL}, b.approved_at AS at ${FROM} WHERE b.approved_by = ? AND b.approved_at IS NOT NULL ORDER BY b.approved_at DESC LIMIT ${SOURCE_LIMIT}`).bind(id),
    env.DB.prepare(
      `SELECT ${BILL}, MAX(h.rejected_at) AS at ${FROM} JOIN rejection_history h ON h.bill_id = b.id
       WHERE h.rejected_by = ? GROUP BY b.id ORDER BY at DESC LIMIT ${SOURCE_LIMIT}`,
    ).bind(id),
    env.DB.prepare(
      `SELECT ${BILL}, MAX(s.paid_date) AS at, COUNT(*) AS shares, SUM(s.amount) AS amount
       ${FROM} JOIN splits s ON s.bill_id = b.id
       WHERE b.paid_by_member_id = ? AND b.status IN ('OPEN', 'DONE') AND s.paid_status = 'PAID' AND s.member_id != b.paid_by_member_id
       GROUP BY b.id ORDER BY at DESC LIMIT ${SOURCE_LIMIT}`,
    ).bind(id),
    env.DB.prepare(`SELECT ${BILL}, b.reimbursed_at AS at ${FROM} WHERE b.reimbursed_by = ? AND b.reimbursed_at IS NOT NULL ORDER BY b.reimbursed_at DESC LIMIT ${SOURCE_LIMIT}`).bind(id),
  ]);
  const rows: MyApprovalRow[] = [];
  for (const b of approved!.results) rows.push(line(b, 'approved', b.total_amount, { at: vnIso(b.at) }));
  for (const b of rejected!.results) rows.push(line(b, 'rejected', b.total_amount, { at: vnIso(b.at) }));
  // A share is confirmed on a calendar day; keep it as the day.
  for (const b of confirmed!.results) rows.push(line(b, 'confirmed', Number(b.amount), { shares: Number(b.shares), at: b.at }));
  for (const b of reimbursed!.results) rows.push(line(b, 'reimbursed', b.total_amount, { at: vnIso(b.at) }));
  return rows;
}

/** When a done row happened, comparable across ISO times and bare days (a day counts as its end). */
const doneKey = (r: MyApprovalRow) => (r.at && r.at.length === 10 ? `${r.at}T23:59:59` : (r.at ?? '').slice(0, 19));

/** Filter, search, order and page: the part with no database in it. */
export function shapeApprovals(view: 'todo' | 'done', rows: MyApprovalRow[], q: Pick<MyApprovalsQuery, 'chip' | 'search' | 'page' | 'pageSize'>): MyApprovals {
  const words = foldText(q.search ?? '').split(/\s+/).filter(Boolean);
  const hay = (r: MyApprovalRow) => foldText(`#${r.billId} khoan ${r.billId} ${r.description} ${r.payerName} ${r.createdByName}`);
  const searched = words.length === 0 ? rows : rows.filter((r) => { const h = hay(r); return words.every((w) => h.includes(w)); });

  const counts: MyApprovals['counts'] = {};
  for (const r of searched) counts[r.what] = (counts[r.what] ?? 0) + 1;

  const chosen = q.chip ? searched.filter((r) => r.what === q.chip) : searched;
  const ordered = [...chosen].sort(view === 'done'
    ? (a, b) => doneKey(b).localeCompare(doneKey(a)) || b.billId - a.billId
    : (a, b) => a.date.localeCompare(b.date) || a.billId - b.billId);

  const size = Math.min(Math.max(Math.floor(Number(q.pageSize)) || 20, 1), PAGE_MAX);
  const page = Math.max(Math.floor(Number(q.page)) || 1, 1);
  return { rows: ordered.slice((page - 1) * size, page * size), total: ordered.length, counts, all: rows.length };
}

export async function getMyApprovals(env: Env, me: Me, query: MyApprovalsQuery | undefined): Promise<MyApprovals> {
  // No query, or not an object, reads as no filter: a call without it was a 500 (found probing staging, 28/11/2026).
  const q: MyApprovalsQuery = query && typeof query === 'object' ? query : { view: 'todo' };
  const view = q.view === 'done' ? 'done' : 'todo';
  const rows = view === 'done' ? await doneRows(env, me) : await todoRows(env, me);
  return shapeApprovals(view, rows, q);
}
