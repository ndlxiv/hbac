import type { Prize } from '@hbac/contract';

/**
 * The total prize money, worked out from what the editor typed, so the
 * headline figure can never disagree with the prize cards.
 *
 * "10.000.000đ" counts once; "1.000.000đ/đội" counts once per team, the team
 * count read from the place ("Giải Khuyến khích (2 đội)"). Anything that is not
 * a plain amount ("Học bổng", "Chứng nhận") makes the total unknown: null, and
 * the page then shows no total rather than a wrong one.
 */
export function prizeTotal(prizes: readonly Prize[]): number | null {
  if (prizes.length === 0) return null;
  let total = 0;
  for (const p of prizes) {
    const m = /^([\d.,\s]+)\s*(đ|₫|vnđ|vnd|đồng)?\s*(\/\s*đội)?$/i.exec(p.value.trim());
    if (!m) return null;
    const amount = Number(m[1]!.replace(/[.,\s]/g, ''));
    if (!Number.isFinite(amount) || amount <= 0) return null;
    const teams = m[3] ? Number(/\((\d+)\s*đội\)/i.exec(p.place)?.[1] ?? 1) : 1;
    total += amount * teams;
  }
  return total;
}

/** 21000000 → "21.000.000đ". */
export function formatVnd(amount: number): string {
  return `${amount.toLocaleString('vi-VN')}đ`;
}

/** 21000000 → "21 triệu"; amounts that are not whole millions stay exact. */
export function shortVnd(amount: number): string {
  return amount >= 1_000_000 && amount % 1_000_000 === 0 ? `${amount / 1_000_000} triệu` : formatVnd(amount);
}
