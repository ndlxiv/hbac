import { splitEqually } from '@hbac/contract';

/** The create-bill screen's arithmetic, kept pure so it is tested without rendering. */

/** 1250000 → "1.250.000" (no currency sign: the field shows "đ" beside it). */
export const formatVnd = (n: number) => (Number.isFinite(n) && n > 0 ? Math.round(n).toLocaleString('vi-VN') : '');

/**
 * What was typed → a whole number of đồng. Only digits count, so "1.250.000",
 * "1250000" and "1 250 000" are the same; capped well below anything a club spends.
 */
export function toAmount(text: string): number {
  const digits = text.replace(/\D/g, '').slice(0, 11);
  return digits ? Number(digits) : 0;
}

export type SplitMode = 1 | 2;

/**
 * Each selected person's share, in the order they were picked (the order the
 * server splits in, so the preview matches it to the đồng).
 */
export function shares(total: number, selected: string[], mode: SplitMode, custom: Record<string, number>): Map<string, number> {
  if (mode === 1) return splitEqually(total, selected);
  return new Map(selected.map((id) => [id, custom[id] ?? 0]));
}

/** The line in the summary bar: who pays what, or how far a custom split is off. */
export function summary(total: number, selected: string[], mode: SplitMode, custom: Record<string, number>): { text: string; off: boolean } {
  const n = selected.length;
  if (mode === 1) {
    const parts = [...splitEqually(total, selected).values()];
    const low = Math.min(...parts);
    const high = Math.max(...parts);
    const each = low === high ? `${formatVnd(low)} đ` : `${formatVnd(low)} đến ${formatVnd(high)} đ`;
    return { text: `${n} người · mỗi người ${each}`, off: false };
  }
  const allocated = selected.reduce((s, id) => s + (custom[id] ?? 0), 0);
  const diff = total - allocated;
  if (diff === 0) return { text: `${n} người · đã chia đủ ${formatVnd(total)} đ`, off: false };
  return { text: diff > 0 ? `Còn thiếu ${formatVnd(diff)} đ` : `Chia thừa ${formatVnd(-diff)} đ`, off: true };
}
