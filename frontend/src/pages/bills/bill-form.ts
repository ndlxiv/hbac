import { splitEqually, formatMoney } from '@hbac/contract';
import { fold } from '../members/directory-filter';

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
    const each = low === high ? `${formatMoney(low)}` : `${formatVnd(low)} đến ${formatMoney(high)}`;
    return { text: `${n} người, mỗi người ${each}`, off: false };
  }
  const allocated = selected.reduce((s, id) => s + (custom[id] ?? 0), 0);
  const diff = total - allocated;
  if (diff === 0) return { text: `${n} người, đã chia đủ ${formatMoney(total)}`, off: false };
  return { text: diff > 0 ? `Còn thiếu ${formatMoney(diff)}` : `Chia thừa ${formatMoney(-diff)}`, off: true };
}

/**
 * An equal split as the summary says it (Plan BF, as drawn): each one's share ("100.000đ", or
 * "33.333 đến 33.334đ"), and whether it came out even. The server gives the odd đồng to the first
 * ones on the bill, one each.
 */
export function equalNote(total: number, n: number): { each: string; text: string } | null {
  if (total <= 0 || n <= 0) return null;
  const low = Math.floor(total / n);
  const extra = total - low * n;
  return extra === 0
    ? { each: `${formatMoney(low)}`, text: 'Chia đều, không lệch đồng nào.' }
    : { each: `${formatVnd(low)} đến ${formatMoney(low + 1)}`, text: `Chia đều, ${extra} người đầu danh sách trả thêm 1\u00a0đ.` };
}

const byGivenName = (a: string, b: string) => {
  const given = (s: string) => s.trim().split(/\s+/).pop() ?? '';
  return given(a).localeCompare(given(b), 'vi') || a.localeCompare(b, 'vi');
};

/**
 * The picker's two lists: those on the bill in the order they were ticked
 * (the order the server splits in), then everyone else by given name, as
 * Vietnamese lists are read, narrowed by the search.
 */
export function pickerLists<M extends { memberId: string; fullName: string }>(
  people: readonly M[],
  selected: readonly string[],
  query: string,
): { picked: M[]; rest: M[] } {
  const byId = new Map(people.map((m) => [m.memberId, m]));
  const picked = selected.map((id) => byId.get(id)).filter((m): m is M => Boolean(m));
  const needle = fold(query.trim());
  const on = new Set(selected);
  const rest = people
    .filter((m) => !on.has(m.memberId) && (!needle || fold(m.fullName).includes(needle)))
    .sort((a, b) => byGivenName(a.fullName, b.fullName));
  return { picked, rest };
}

export interface TeamPick {
  id: number;
  name: string;
  /** The Ban's current members who can go on the bill, in the list's order. */
  ids: string[];
  /** Every one of them is already on the bill. */
  all: boolean;
}

/**
 * "Cả ban …" (Plan AX): each Ban in use with the people on the picker list in it.
 * A Ban only groups people to pick them faster; it decides nothing else.
 */
export function teamPicks<M extends { memberId: string; fullName: string; teamId?: number | null }>(
  people: readonly M[],
  teams: readonly { id: number; name: string; archivedAt: string | null; sortOrder: number }[],
  selected: readonly string[],
): TeamPick[] {
  const on = new Set(selected);
  return [...teams]
    .filter((t) => !t.archivedAt)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'vi'))
    .map((t) => {
      const ids = people
        .filter((m) => m.teamId === t.id)
        .sort((a, b) => byGivenName(a.fullName, b.fullName))
        .map((m) => m.memberId);
      return { id: t.id, name: t.name, ids, all: ids.length > 0 && ids.every((id) => on.has(id)) };
    })
    .filter((t) => t.ids.length > 0);
}

/** A Ban pressed: added after those already on the bill (none twice), or taken off when all were on. */
export function toggleTeam(selected: readonly string[], team: TeamPick): string[] {
  if (team.all) {
    const off = new Set(team.ids);
    return selected.filter((id) => !off.has(id));
  }
  const on = new Set(selected);
  return [...selected, ...team.ids.filter((id) => !on.has(id))];
}

/**
 * "Chia nốt" in a custom split: what is still unallocated goes, equally and to
 * the đồng, to those who have no amount yet. Nothing changes when nothing is left
 * or everyone already has one.
 */
export function fillRemainder(total: number, selected: readonly string[], custom: Record<string, number>): Record<string, number> {
  const allocated = selected.reduce((s, id) => s + (custom[id] ?? 0), 0);
  const empty = selected.filter((id) => !((custom[id] ?? 0) > 0));
  const left = total - allocated;
  if (left <= 0 || empty.length === 0) return custom;
  return { ...custom, ...Object.fromEntries(splitEqually(left, empty)) };
}
