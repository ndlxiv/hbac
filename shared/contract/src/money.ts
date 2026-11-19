/**
 * Splits a total across members.
 *
 * The remainder from integer division is handed to the first members rather
 * than dropped, so the parts always sum to exactly the total. The Apps Script
 * version used Math.floor per member and let the difference vanish, which is
 * how a bill's splits could add up to less than the bill.
 *
 * Shared so the create-bill screen shows each share to the đồng before the
 * server stores the very same numbers.
 */
export function splitEqually(total: number, memberIds: string[]): Map<string, number> {
  const out = new Map<string, number>();
  if (memberIds.length === 0) return out;

  const base = Math.floor(total / memberIds.length);
  const remainder = total - base * memberIds.length;

  memberIds.forEach((id, i) => out.set(id, base + (i < remainder ? 1 : 0)));
  return out;
}

/**
 * Money as every screen, mail and notification writes it (Plan BE, decided 27/10/2026): dots between thousands,
 * then a space that never breaks and "đ": "100.000 đ". Rounded to the đồng; nothing given is 0.
 */
export const formatMoney = (n: number | null | undefined): string => `${Math.round(Number(n) || 0).toLocaleString('vi-VN')}\u00a0đ`;
