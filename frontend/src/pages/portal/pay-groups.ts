import type { DebtItem } from '@hbac/contract';

/**
 * What a member owes, as they pay it (Plan CE A1, A2): one transfer per person who fronted money, not one per
 * khoản, and what was already reported as transferred kept apart from what is still to pay. Pure, tested.
 */

export interface DebtSummary {
  /** Still to transfer: shares not reported yet. */
  toPay: number;
  toPayCount: number;
  /** Reported as transferred, waiting for the payer to confirm. Not owed any more from the member's side. */
  reported: number;
  reportedCount: number;
  /** People the member still has to transfer to. */
  people: number;
  /** Shares past their due date, and the latest of them. */
  late: number;
  mostDaysLate: number;
}

export function debtSummary(debts: readonly DebtItem[]): DebtSummary {
  const open = debts.filter((d) => !d.pending);
  const reported = debts.filter((d) => d.pending);
  const late = open.filter((d) => d.daysPastDue > 0);
  return {
    toPay: open.reduce((s, d) => s + d.amount, 0),
    toPayCount: open.length,
    reported: reported.reduce((s, d) => s + d.amount, 0),
    reportedCount: reported.length,
    people: new Set(open.map((d) => d.payerId)).size,
    late: late.length,
    mostDaysLate: late.reduce((m, d) => Math.max(m, d.daysPastDue), 0),
  };
}

export interface PayGroup {
  payerId: string;
  payerName: string;
  payerBank?: DebtItem['payerBank'];
  /** Every unsettled share to this person, oldest due first. */
  items: DebtItem[];
  /** The shares still to transfer, and their sum. */
  open: DebtItem[];
  toPay: number;
  /** Already reported, waiting for them. */
  reported: number;
  /** The most days any open share is late (0 when none is). */
  daysLate: number;
}

/** One group per payer: those with something to pay first, the latest first, then the ones only waiting. */
export function payGroups(debts: readonly DebtItem[]): PayGroup[] {
  const byPayer = new Map<string, DebtItem[]>();
  for (const d of debts) byPayer.set(d.payerId, [...(byPayer.get(d.payerId) ?? []), d]);
  const groups = [...byPayer.entries()].map(([payerId, all]): PayGroup => {
    const items = [...all].sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.billId - b.billId);
    const open = items.filter((d) => !d.pending);
    return {
      payerId,
      payerName: items[0]!.payerName,
      payerBank: items.find((d) => d.payerBank)?.payerBank,
      items,
      open,
      toPay: open.reduce((s, d) => s + d.amount, 0),
      reported: items.filter((d) => d.pending).reduce((s, d) => s + d.amount, 0),
      daysLate: open.reduce((m, d) => Math.max(m, d.daysPastDue), 0),
    };
  });
  return groups.sort(
    (a, b) => Number(b.toPay > 0) - Number(a.toPay > 0) || b.daysLate - a.daysLate || b.toPay - a.toPay || a.payerName.localeCompare(b.payerName, 'vi'),
  );
}

/** The bank's limit we keep to, as the server does for one share (`transferContent`, 40 characters). */
export const TRANSFER_CONTENT_MAX = 40;

/**
 * What to write in one transfer covering several shares, so the payer can tell them apart: the club, every khoản
 * number, the member's name, as each share's own line reads ("HBAC 12 AN" and "HBAC 14 AN" give "HBAC 12 14 AN").
 * When the numbers do not fit, it says how many ("HBAC 9 KHOAN AN"): the payer still confirms each share.
 */
export function groupTransferContent(items: readonly DebtItem[]): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0]!.transferContent;
  const first = items[0]!;
  const parts = first.transferContent.split(' ');
  const at = parts.indexOf(String(first.billId));
  const club = at > 0 ? parts.slice(0, at).join(' ') : parts[0] ?? '';
  const name = at >= 0 ? parts.slice(at + 1).join(' ') : '';
  const ids = items.map((d) => d.billId).sort((a, b) => a - b);
  const all = [club, ...ids, name].filter((x) => x !== '').join(' ');
  if (all.length <= TRANSFER_CONTENT_MAX) return all;
  return [club, `${ids.length} KHOAN`, name].filter((x) => x !== '').join(' ').slice(0, TRANSFER_CONTENT_MAX);
}

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');

/** The VietQR picture for one transfer, the same address the server builds for one share (`vietQrUrl`). */
export function groupQrUrl(bank: DebtItem['payerBank'], amount: number, content: string): string {
  if (!bank?.bankCode || !bank.bankNumber) return '';
  const params = new URLSearchParams({ amount: String(Math.max(0, Math.round(amount))), addInfo: content, accountName: fold(bank.bankOwner || '') });
  return `https://img.vietqr.io/image/${encodeURIComponent(bank.bankCode)}-${encodeURIComponent(bank.bankNumber)}-compact2.png?${params}`;
}

/** "20/11" from 'YYYY-MM-DD'. */
export const dayMonth = (iso: string): string => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : iso);

/** How a share's due date reads: "Hạn 13/11, quá 7 ngày", "Hạn hôm nay", "Hạn 23/11". */
export function dueText(d: Pick<DebtItem, 'dueDate' | 'daysPastDue'>, today: string): string {
  if (d.daysPastDue > 0) return `Hạn ${dayMonth(d.dueDate)}, quá ${d.daysPastDue} ngày`;
  if (d.dueDate === today) return 'Hạn hôm nay';
  return `Hạn ${dayMonth(d.dueDate)}`;
}
