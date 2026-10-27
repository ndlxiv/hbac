import type { BillTimelineEntry } from '@hbac/contract';
import { vnIso } from '@hbac/contract';

/** What the history of a khoản is built from (Plan BV): rows the detail already reads, in plain shapes. */
export interface TimelineInput {
  createdAt: string;
  createdByName: string;
  approvedAt?: string | null;
  approvedByName?: string | null;
  rejections: Array<{ at: string; byName: string; reason: string }>;
  payerId: number;
  payerName: string;
  splits: Array<{ memberId: number; memberName: string; status: 'PAID' | 'UNPAID' | 'PENDING'; claimedAt?: string | null; paidDate?: string | null }>;
  reimbursedAt?: string | null;
  reimbursedByName?: string | null;
  cancelledAt?: string | null;
  cancelledByName?: string | null;
  cancelReason?: string | null;
}

/** A sort key that puts a time known only as a day at the end of that day. */
const key = (e: BillTimelineEntry) => (e.day ? `${e.at.slice(0, 10)}T23:59:59` : e.at.slice(0, 19));

/**
 * The khoản's history, oldest first: made, approved or refused, each report of a payment and its
 * confirmation, paid back, cancelled. A report is shown while it stands (waiting or confirmed): one
 * that was refused is back to unpaid and is not part of the story any more. The payer's own share
 * is paid by definition and tells nothing.
 */
export function buildTimeline(i: TimelineInput): BillTimelineEntry[] {
  const out: BillTimelineEntry[] = [{ kind: 'created', at: vnIso(i.createdAt), byName: i.createdByName }];
  if (i.approvedAt) out.push({ kind: 'approved', at: vnIso(i.approvedAt), ...(i.approvedByName ? { byName: i.approvedByName } : {}) });
  for (const r of i.rejections) out.push({ kind: 'rejected', at: vnIso(r.at), byName: r.byName, note: r.reason });

  for (const s of i.splits) {
    if (s.memberId === i.payerId) continue;
    if (s.claimedAt && s.status !== 'UNPAID') out.push({ kind: 'claimed', at: vnIso(s.claimedAt), subjectName: s.memberName });
    if (s.status === 'PAID' && s.paidDate) {
      out.push({ kind: 'confirmed', at: s.paidDate, day: true, subjectName: s.memberName, byName: i.payerName });
    }
  }

  if (i.reimbursedAt) out.push({ kind: 'reimbursed', at: vnIso(i.reimbursedAt), ...(i.reimbursedByName ? { byName: i.reimbursedByName } : {}) });
  if (i.cancelledAt) {
    out.push({
      kind: 'cancelled', at: vnIso(i.cancelledAt),
      ...(i.cancelledByName ? { byName: i.cancelledByName } : {}),
      ...(i.cancelReason ? { note: i.cancelReason } : {}),
    });
  }
  // Array.prototype.sort is stable: lines at the same moment keep the order above.
  return out.sort((a, b) => key(a).localeCompare(key(b)));
}
