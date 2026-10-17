import { foldText } from '@hbac/contract';

/** What every per-person row on Duyệt carries: a bill and one member's share of it. */
export interface ShareRow {
  billId: number;
  memberId: string;
  memberName: string;
  description: string;
  amount: number;
}

export interface BillGroup<T extends ShareRow> {
  billId: number;
  description: string;
  rows: T[];
  total: number;
}

/**
 * Rows gathered under their bill (Plan BD, as on the canvas): one card per bill, its people
 * under it. Bills keep the order the server gave their first row; rows keep theirs.
 */
export function groupByBill<T extends ShareRow>(rows: T[]): Array<BillGroup<T>> {
  const groups = new Map<number, BillGroup<T>>();
  for (const r of rows) {
    const g = groups.get(r.billId);
    if (g) {
      g.rows.push(r);
      g.total += r.amount;
    } else {
      groups.set(r.billId, { billId: r.billId, description: r.description, rows: [r], total: r.amount });
    }
  }
  return [...groups.values()];
}

/**
 * Rows matching a search, without accents ("binh" finds "Bình"): the member's name, the bill's
 * description, or its number ("48" or "#48"). An empty search keeps everything.
 */
export function matchShares<T extends ShareRow>(rows: T[], q: string): T[] {
  const needle = foldText(q.trim().replace(/^#/, ''));
  if (!needle) return rows;
  return rows.filter((r) => foldText(`${r.memberName} ${r.description}`).includes(needle) || String(r.billId) === needle);
}
