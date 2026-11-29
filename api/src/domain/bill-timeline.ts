import type { BillTimelineEntry } from '@hbac/contract';
import { vnIso } from '@hbac/contract';

/** What the history of a khoản is built from (Plan BV): rows the detail already reads, in plain shapes. */
export interface TimelineInput {
  createdAt: string;
  createdByName: string;
  createdById?: number | null;
  approvedAt?: string | null;
  approvedByName?: string | null;
  approvedById?: number | null;
  rejections: Array<{ at: string; byName: string; byId?: number | null; reason: string }>;
  /** The steps of each payment and the edits, as they were recorded (bill_events); older khoản have fewer, and the state fills in. */
  events?: Array<{ kind: 'claimed' | 'confirmed' | 'refused' | 'recorded' | 'revoked' | 'edited'; at: string; memberId: number | null; memberName: string | null; actorName: string; actorId?: number | null; note: string | null }>;
  payerId: number;
  payerName: string;
  splits: Array<{ memberId: number; memberName: string; status: 'PAID' | 'UNPAID' | 'PENDING'; claimedAt?: string | null; paidDate?: string | null }>;
  reimbursedAt?: string | null;
  reimbursedByName?: string | null;
  reimbursedById?: number | null;
  cancelledAt?: string | null;
  cancelledByName?: string | null;
  cancelledById?: number | null;
  cancelReason?: string | null;
}

/** A member id as the API sends it, left out when unknown. */
const by = (id: number | null | undefined) => (id == null ? {} : { byId: String(id) });
const subject = (id: number | null | undefined) => (id == null ? {} : { subjectId: String(id) });

/** A sort key that puts a time known only as a day at the end of that day. */
const key = (e: BillTimelineEntry) => (e.day ? `${e.at.slice(0, 10)}T23:59:59` : e.at.slice(0, 19));

/**
 * The khoản's history, oldest first, complete: made, approved or refused, every step of every payment
 * (reported, confirmed, refused, recorded by the payer, taken back with its reason), edits, paid back,
 * cancelled. A step stays in the story even when a later one undid it. The payer's own share is paid by
 * definition and tells nothing. Every member on the khoản reads the same lines.
 */
export function buildTimeline(i: TimelineInput): BillTimelineEntry[] {
  const out: BillTimelineEntry[] = [{ kind: 'created', at: vnIso(i.createdAt), byName: i.createdByName, ...by(i.createdById) }];
  if (i.approvedAt) out.push({ kind: 'approved', at: vnIso(i.approvedAt), ...(i.approvedByName ? { byName: i.approvedByName, ...by(i.approvedById) } : {}) });
  for (const r of i.rejections) out.push({ kind: 'rejected', at: vnIso(r.at), byName: r.byName, ...by(r.byId), note: r.reason });

  // What the state alone says, for a payment whose steps were not recorded (a khoản from before the log).
  const events = i.events ?? [];
  const recorded = (memberId: number, kinds: string[]) => events.some((e) => e.memberId === memberId && kinds.includes(e.kind));
  for (const s of i.splits) {
    if (s.memberId === i.payerId) continue;
    if (s.claimedAt && s.status !== 'UNPAID' && !recorded(s.memberId, ['claimed'])) out.push({ kind: 'claimed', at: vnIso(s.claimedAt), subjectName: s.memberName, ...subject(s.memberId) });
    if (s.status === 'PAID' && s.paidDate && !recorded(s.memberId, ['confirmed', 'recorded'])) {
      out.push({ kind: 'confirmed', at: s.paidDate, day: true, subjectName: s.memberName, ...subject(s.memberId), byName: i.payerName, ...by(i.payerId) });
    }
  }
  // Every recorded step, kept even when a later one undid it: a report refused, a confirmation taken back.
  for (const e of events) {
    out.push({
      kind: e.kind, at: vnIso(e.at), byName: e.actorName, ...by(e.actorId),
      ...(e.memberName ? { subjectName: e.memberName, ...subject(e.memberId) } : {}),
      ...(e.note ? { note: e.note } : {}),
    });
  }

  if (i.reimbursedAt) out.push({ kind: 'reimbursed', at: vnIso(i.reimbursedAt), ...(i.reimbursedByName ? { byName: i.reimbursedByName, ...by(i.reimbursedById) } : {}) });
  if (i.cancelledAt) {
    out.push({
      kind: 'cancelled', at: vnIso(i.cancelledAt),
      ...(i.cancelledByName ? { byName: i.cancelledByName, ...by(i.cancelledById) } : {}),
      ...(i.cancelReason ? { note: i.cancelReason } : {}),
    });
  }
  // Array.prototype.sort is stable: lines at the same moment keep the order above.
  return out.sort((a, b) => key(a).localeCompare(key(b)));
}
