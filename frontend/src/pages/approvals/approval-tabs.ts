/**
 * The tabs of Duyệt after Plan BV: two. "Cần xử lý" is what waits on the viewer (approve a new khoản,
 * confirm shares reported as paid, pay a club reimbursement back); "Đã xử lý" is what the viewer has
 * dealt with. What waits on other people (the unpaid, the club's other khoản) is on Thu/Chi.
 */
export type ApprovalTab = 'todo' | 'done';

export const APPROVAL_TABS: ApprovalTab[] = ['todo', 'done'];

/**
 * Where an address's `?tab=` leads now. Mail and notifications sent before carry the six names of
 * before Plan BT and the two of Plan BT (`track`), so each one still opens the right place (renaming
 * a tab again means adding a row here, never dropping one). `bills` sends the viewer to Thu/Chi,
 * where the khoản they follow now live, with the filter that matches what the link was about.
 */
export type TabTarget = { tab: ApprovalTab } | { bills: true; query?: Record<string, string> };

const LEGACY: Record<string, TabTarget> = {
  payments: { tab: 'todo' },
  bills: { tab: 'todo' },
  refunds: { tab: 'todo' },
  unsettled: { bills: true, query: { stage: 'unpaid' } },
  track: { bills: true, query: { stage: 'unpaid' } },
  others: { bills: true, query: { scope: 'club' } },
  mine: { bills: true },
};

/** The target for a `tab` value of the address; null when it is a current tab, empty or unknown. */
export function legacyTabTarget(tab: string | null): TabTarget | null {
  if (!tab || !Object.prototype.hasOwnProperty.call(LEGACY, tab)) return null;
  return LEGACY[tab]!;
}

export const isApprovalTab = (v: string | null): v is ApprovalTab => v === 'todo' || v === 'done';
