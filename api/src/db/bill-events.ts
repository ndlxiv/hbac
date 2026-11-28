/**
 * The khoản's history (Plan BV, migration 0043): each step of a payment and each edit, with who did it,
 * whom it concerns and when. Writes never fail the action they record, like the audit log; reads are
 * for `getBillDetail`, so every member on the khoản sees the same story.
 */
export type BillEventKind = 'claimed' | 'confirmed' | 'refused' | 'recorded' | 'revoked' | 'edited';

export interface BillEventInput {
  billId: number;
  kind: BillEventKind;
  /** Whom it concerns; none for an edit of the khoản itself. */
  memberId?: number | null;
  actorId: number;
  note?: string | null;
}

export async function recordBillEvent(db: D1Database, e: BillEventInput): Promise<void> {
  try {
    await db
      .prepare('INSERT INTO bill_events (bill_id, kind, member_id, actor_id, note) VALUES (?, ?, ?, ?, ?)')
      .bind(e.billId, e.kind, e.memberId ?? null, e.actorId, e.note ?? null)
      .run();
  } catch (err) {
    console.error('bill event write failed:', err);
  }
}

export interface BillEventRow {
  kind: BillEventKind;
  at: string;
  note: string | null;
  member_id: number | null;
  member_name: string | null;
  actor_name: string;
}

/** The statement behind `listBillEvents`, for a caller batching it with its own reads. */
export const billEventsQuery = (db: D1Database, billId: number): D1PreparedStatement =>
  db
    .prepare(
      `SELECT e.kind, e.at, e.note, e.member_id, s.full_name AS member_name, a.full_name AS actor_name
       FROM bill_events e JOIN members a ON a.id = e.actor_id LEFT JOIN members s ON s.id = e.member_id
       WHERE e.bill_id = ? ORDER BY e.id`,
    )
    .bind(billId);

export async function listBillEvents(db: D1Database, billId: number): Promise<BillEventRow[]> {
  const { results } = await billEventsQuery(db, billId).all<BillEventRow>();
  return results;
}
