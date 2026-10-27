/**
 * The tabs of Duyệt after Plan BT: two. "Chờ tôi" is what waits on the viewer (confirm money that
 * arrived, approve a new khoản, pay a member back from the fund); "Đang thu" is what waits on other
 * people (those who have not paid a khoản the viewer fronted, and for holders of `bills.viewAll`
 * the club's other khoản, to watch).
 */
export type ApprovalTab = 'todo' | 'track';

/** Inside "Đang thu": the viewer's own khoản, or (bills.viewAll only) everyone else's. */
export type TrackWho = 'mine' | 'others';

export const APPROVAL_TABS: ApprovalTab[] = ['todo', 'track'];

/**
 * Where an address's `?tab=` leads now. Mail and notifications sent before Plan BT carry the six old
 * names, so each one still opens the right place (renaming a tab again means adding a row here,
 * never dropping one). `bills` means the list of the viewer's own khoản, which left this screen.
 */
export type TabTarget = { tab: ApprovalTab; who?: TrackWho } | { bills: true };

const LEGACY: Record<string, TabTarget> = {
  payments: { tab: 'todo' },
  bills: { tab: 'todo' },
  refunds: { tab: 'todo' },
  unsettled: { tab: 'track', who: 'mine' },
  others: { tab: 'track', who: 'others' },
  mine: { bills: true },
};

/** The target for a `tab` value of the address; null when it is a current tab, empty or unknown. */
export function legacyTabTarget(tab: string | null): TabTarget | null {
  if (!tab || !Object.prototype.hasOwnProperty.call(LEGACY, tab)) return null;
  return LEGACY[tab]!;
}

export const isApprovalTab = (v: string | null): v is ApprovalTab => v === 'todo' || v === 'track';
