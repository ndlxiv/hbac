import { foldText, type BillKind, type BillStatus, type MyCreatedBill, BILL_STATUS_LABEL, REIMBURSE_STATUS_LABEL } from '@hbac/contract';

/**
 * Where a khoản stands, in words that say whose move it is (Plan BT, table "Nhãn"). One place, so the
 * list on Thu/Chi, Duyệt and the khoản's own dialog never call the same state by two names.
 *
 *   khoản chia (thu từ thành viên):  Chờ duyệt, Đang thu, Đã thu đủ, Bị từ chối, Đã huỷ
 *   chi từ quỹ (hoàn cho người ứng): Chờ duyệt, Chờ hoàn ứng, Đã hoàn ứng, Bị từ chối, Đã huỷ
 */
export interface StageBadge {
  label: string;
  cls: string;
}

const AMBER = 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300';
const GREEN = 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300';
const BLUE = 'bg-brand-100 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300';
const RED = 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300';
const GREY = 'bg-slate-200 text-slate-600 dark:bg-navy-700 dark:text-slate-300';

const SPLIT: Record<BillStatus, StageBadge> = {
  // The words are the contract's (labels.ts, Plan BE); the colours are this screen's.
  PENDING_APPROVAL: { label: BILL_STATUS_LABEL.PENDING_APPROVAL, cls: AMBER },
  OPEN: { label: BILL_STATUS_LABEL.OPEN, cls: BLUE },
  DONE: { label: BILL_STATUS_LABEL.DONE, cls: GREEN },
  REJECTED: { label: BILL_STATUS_LABEL.REJECTED, cls: RED },
  CANCELLED: { label: BILL_STATUS_LABEL.CANCELLED, cls: GREY },
};

const FUND: Record<BillStatus, StageBadge> = {
  ...SPLIT,
  OPEN: { label: REIMBURSE_STATUS_LABEL.OPEN, cls: AMBER },
  DONE: { label: REIMBURSE_STATUS_LABEL.DONE, cls: GREEN },
};

export const stageBadge = (kind: BillKind, status: BillStatus): StageBadge => (kind === 'reimburse' ? FUND : SPLIT)[status] ?? SPLIT.OPEN;

/** The words for the two kinds: money out of the fund, or money in from members. */
export const KIND_LABEL: Record<BillKind, string> = { reimburse: 'Chi từ quỹ', split: 'Thu từ thành viên' };

/** The chips of the list: a kind of state, not the five raw statuses (an open fund khoản is also "still being settled"). */
export type StageFilter = 'all' | 'pending' | 'open' | 'unpaid' | 'reported' | 'done' | 'rejected' | 'cancelled';

/** A row of the list: a member's own khoản, or the club's (Plan DK), which also counts the shares reported and waiting. */
export type ListBill = MyCreatedBill & { reported?: number };

/** The chips that are a status; "unpaid" is a question about the people on a khoản, not a state of it. */
type StatusStage = Exclude<StageFilter, 'all' | 'unpaid' | 'reported'>;

export const STAGE_FILTERS: Array<{ key: StageFilter; label: string; short?: string; clubOnly?: true }> = [
  { key: 'all', label: 'Tất cả' },
  { key: 'pending', label: 'Chờ duyệt' },
  { key: 'open', label: 'Đang thu hoặc chờ hoàn', short: 'Đang xử lý' },
  { key: 'unpaid', label: 'Còn người chưa thanh toán', short: 'Chưa thanh toán' },
  { key: 'reported', label: 'Chờ xác nhận', clubOnly: true },
  { key: 'done', label: 'Đã xong' },
  { key: 'rejected', label: 'Bị từ chối', short: 'Từ chối' },
  { key: 'cancelled', label: 'Đã huỷ' },
];

/** The chips a view offers: "Chờ xác nhận" (Plan DK) only on Toàn CLB, where the viewer is not the one to confirm. */
export const stageFiltersFor = (club: boolean) => STAGE_FILTERS.filter((f) => club || !f.clubOnly);

/** A khoản still open with shares reported paid and not yet confirmed by their payer. */
export const isReported = (b: ListBill): boolean => b.status === 'OPEN' && (b.reported ?? 0) > 0;

const STAGE_OF: Record<BillStatus, StatusStage> = {
  PENDING_APPROVAL: 'pending',
  OPEN: 'open',
  DONE: 'done',
  REJECTED: 'rejected',
  CANCELLED: 'cancelled',
};

export const stageOf = (status: BillStatus): StatusStage => STAGE_OF[status] ?? 'open';

/** How many khoản fall under each chip, over the whole list (a search does not change them). */
export function stageCounts(list: ListBill[]): Record<StageFilter, number> {
  const out: Record<StageFilter, number> = { all: list.length, pending: 0, open: 0, unpaid: 0, reported: 0, done: 0, rejected: 0, cancelled: 0 };
  for (const b of list) {
    out[stageOf(b.status)] += 1;
    if (b.unpaid > 0) out.unpaid += 1;
    if (isReported(b)) out.reported += 1;
  }
  return out;
}

/** Newest day first, then the later number; the server's order is by creation, which is not a month's order. */
export function sortForList<T extends MyCreatedBill>(list: T[]): T[] {
  return [...list].sort((a, b) => (a.date === b.date ? Number(b.billId) - Number(a.billId) : a.date < b.date ? 1 : -1));
}

/** The chip and the search applied, without accents ("hoan ung" finds "Hoàn ứng"; "#12" and "12" find khoản 12). */
export function filterList<T extends ListBill>(list: T[], stage: StageFilter, query: string): T[] {
  const q = foldText(query.trim().replace(/^#/, ''));
  return sortForList(list).filter((b) => {
    if (stage === 'unpaid' ? b.unpaid <= 0 : stage === 'reported' ? !isReported(b) : stage !== 'all' && stageOf(b.status) !== stage) return false;
    if (!q) return true;
    const kind = KIND_LABEL[b.kind];
    return foldText(`${b.billId} ${b.description} ${b.payerName} ${b.createdByName} ${kind} ${stageBadge(b.kind, b.status).label} ${b.total}`).includes(q);
  });
}

/** Tier 1 mutually-exclusive primary tabs (Plan DM): active + done + closed always equals all. */
export type BillViewTab = 'all' | 'active' | 'done' | 'closed';

export const BILL_VIEW_TABS: ReadonlyArray<{ key: BillViewTab; label: string }> = [
  { key: 'all', label: 'Tất cả' },
  { key: 'active', label: 'Đang xử lý' },
  { key: 'done', label: 'Đã xong' },
  { key: 'closed', label: 'Đã đóng' },
];

export type BillDetailStatus = 'all' | 'pending' | 'open' | 'rejected' | 'cancelled';

export const BILL_DETAIL_STATUS_LABEL: Record<Exclude<BillDetailStatus, 'all'>, string> = {
  pending: 'Chờ duyệt',
  open: 'Đang thu hoặc chờ hoàn',
  rejected: 'Bị từ chối',
  cancelled: 'Đã huỷ',
};

/** Tier 2 secondary filters inside the FilterPopover (Plan DM). */
export interface BillRefinement {
  kind: 'all' | BillKind;
  status: BillDetailStatus;
  unpaid: boolean;
  reported: boolean;
}

export const NO_BILL_REFINEMENT: BillRefinement = { kind: 'all', status: 'all', unpaid: false, reported: false };

export function billViewOf(status: BillStatus): Exclude<BillViewTab, 'all'> {
  if (status === 'DONE') return 'done';
  if (status === 'REJECTED' || status === 'CANCELLED') return 'closed';
  return 'active';
}

/** Mutually-exclusive counts for Tier 1 tabs: active + done + closed === all. */
export function billViewCounts(list: ListBill[]): Record<BillViewTab, number> {
  const out: Record<BillViewTab, number> = { all: list.length, active: 0, done: 0, closed: 0 };
  for (const b of list) out[billViewOf(b.status)] += 1;
  return out;
}

export function billRefinementCount(r: BillRefinement): number {
  return (r.kind !== 'all' ? 1 : 0) + (r.status !== 'all' ? 1 : 0) + (r.unpaid ? 1 : 0) + (r.reported ? 1 : 0);
}

/** Maps legacy ?stage= URLs (Plan DE/DK) into the 3-tier model so old links keep working. */
export function legacyStageToFilters(stage: StageFilter | null, club: boolean): { view: BillViewTab; refinement: BillRefinement } | null {
  if (!stage || stage === 'all') return null;
  if (stage === 'done') return { view: 'done', refinement: NO_BILL_REFINEMENT };
  if (stage === 'pending') return { view: 'active', refinement: { ...NO_BILL_REFINEMENT, status: 'pending' } };
  if (stage === 'open') return { view: 'active', refinement: { ...NO_BILL_REFINEMENT, status: 'open' } };
  if (stage === 'rejected') return { view: 'closed', refinement: { ...NO_BILL_REFINEMENT, status: 'rejected' } };
  if (stage === 'cancelled') return { view: 'closed', refinement: { ...NO_BILL_REFINEMENT, status: 'cancelled' } };
  if (stage === 'unpaid') return { view: 'all', refinement: { ...NO_BILL_REFINEMENT, unpaid: true } };
  if (stage === 'reported' && club) return { view: 'all', refinement: { ...NO_BILL_REFINEMENT, reported: true } };
  return null;
}

export function filterBills<T extends ListBill>(list: T[], view: BillViewTab, ref: BillRefinement, query: string): T[] {
  const q = foldText(query.trim().replace(/^#/, ''));
  return sortForList(list).filter((b) => {
    if (view !== 'all' && billViewOf(b.status) !== view) return false;
    if (ref.kind !== 'all' && b.kind !== ref.kind) return false;
    if (ref.status !== 'all' && stageOf(b.status) !== ref.status) return false;
    if (ref.unpaid && b.unpaid <= 0) return false;
    if (ref.reported && !isReported(b)) return false;
    if (!q) return true;
    const kind = KIND_LABEL[b.kind];
    return foldText(`${b.billId} ${b.description} ${b.payerName} ${b.createdByName} ${kind} ${stageBadge(b.kind, b.status).label} ${b.total}`).includes(q);
  });
}

/** "Tháng 10/2026" for a khoản's day; the header over its run of rows. */
export function monthLabel(day: string): string {
  const m = /^(\d{4})-(\d{2})/.exec(day);
  return m ? `Tháng ${Number(m[2])}/${m[1]}` : 'Không rõ ngày';
}

/**
 * Rows of one page with a month header before each run, so a page that starts mid-month still names
 * its month. Pure: the screen only draws the result.
 */
export function withMonthHeaders<T extends MyCreatedBill>(rows: T[]): Array<{ header: string } | { bill: T }> {
  const out: Array<{ header: string } | { bill: T }> = [];
  let last = '';
  for (const bill of rows) {
    const label = monthLabel(bill.date);
    if (label !== last) {
      out.push({ header: label });
      last = label;
    }
    out.push({ bill });
  }
  return out;
}
