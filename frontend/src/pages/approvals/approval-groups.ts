import { foldText, vnDate } from '@hbac/contract';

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

/** One share of a bill, with its whole bill and where it stands in it: what a Duyệt tab pages over. */
export interface PagedShare<T extends ShareRow> {
  group: BillGroup<T>;
  row: T;
  index: number;
}

/** Every share of the bills, in their order, so a tab pages by share (Plan BK: each page as tall). */
export function sharesOf<T extends ShareRow>(groups: Array<BillGroup<T>>): Array<PagedShare<T>> {
  return groups.flatMap((group) => group.rows.map((row, index) => ({ group, row, index })));
}

/**
 * One page's shares under their bills again. `group` stays the whole bill (its count, total and
 * "Duyệt cả" act on all of it); `rows` are the ones on this page; `cont` marks a bill begun on the
 * page before.
 */
export function pageGroups<T extends ShareRow>(page: Array<PagedShare<T>>): Array<{ group: BillGroup<T>; rows: T[]; cont: boolean }> {
  const out: Array<{ group: BillGroup<T>; rows: T[]; cont: boolean }> = [];
  for (const s of page) {
    const last = out[out.length - 1];
    if (last && last.group === s.group) last.rows.push(s.row);
    else out.push({ group: s.group, rows: [s.row], cont: s.index > 0 });
  }
  return out;
}

/** The most bills any page of `per` shares holds: each brings its card's head, so the tallest page has the most. */
export function mostBillsOnAPage<T extends ShareRow>(shares: Array<PagedShare<T>>, per: number): number {
  const step = Math.max(1, Math.floor(per));
  let most = 0;
  for (let start = 0; start < shares.length; start += step) {
    const bills = new Set(shares.slice(start, start + step).map((s) => s.group.billId)).size;
    if (bills > most) most = bills;
  }
  return most;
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

/**
 * When a member said they had transferred, as Duyệt reads it (canvas): "09:12 hôm nay",
 * "hôm qua 21:05", "15/10, 10:02"; a phone's shorter "09:12", "hôm qua", "15/10". The time is
 * the stored Vietnam wall clock (`vnIso`), read from the text. Empty for a claim with no time.
 */
export function claimedWhen(iso: string | null | undefined, nowMs: number, short = false): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso ?? '');
  if (!m) return '';
  const day = `${m[1]}-${m[2]}-${m[3]}`;
  const hm = `${m[4]}:${m[5]}`;
  if (day === vnDate(nowMs)) return short ? hm : `${hm} hôm nay`;
  if (day === vnDate(nowMs - 86_400_000)) return short ? 'hôm qua' : `hôm qua ${hm}`;
  return short ? `${m[3]}/${m[2]}` : `${m[3]}/${m[2]}, ${hm}`;
}
