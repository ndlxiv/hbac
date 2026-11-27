import type { GenRef } from '@hbac/contract';

/**
 * A member's gens as labels (Plan CD): "Gen" once, then one small label per gen in order, `Gen [5] [6]`. A gen
 * named with a number ("Gen 5", "Khoá 5", "K5") shows only the number; one without ("Gen hiện tại") shows its whole
 * name. The current gen stands out. Pure, tested.
 */
export interface GenChip {
  id: string;
  /** What the label says: "5", or the whole name. */
  label: string;
  /** The gen's name, for screen readers and titles. */
  name: string;
  current: boolean;
}

/** The number a gen's name carries, or null: "Gen 5" 5, "K12" 12, "Khoá 2026" 2026, "Gen hiện tại" none. */
export function genNumber(name: string): string | null {
  const m = name.match(/(\d+)\s*$/) ?? name.match(/(\d+)/);
  return m ? m[1]! : null;
}

export function genChips(genIds: readonly string[], gens: readonly GenRef[]): GenChip[] {
  const byId = new Map(gens.map((g, i) => [g.id, { g, i }]));
  return genIds
    .map((id) => byId.get(id))
    .filter((x): x is { g: GenRef; i: number } => Boolean(x))
    .sort((a, b) => a.i - b.i)
    .map(({ g }) => ({ id: g.id, label: genNumber(g.name) ?? g.name, name: g.name, current: g.current }));
}

/**
 * The words of the one label a screen shows (Plan CN 7): "Gen 5", "Gen 5, 6". Gens named with a number share one
 * "Gen"; one named without ("Gen hiện tại") keeps its whole name. One label, never broken across lines: drawn as
 * separate "Gen" and number pieces, it wrapped between them on a phone and looked like two things.
 */
export function genLabelText(chips: readonly GenChip[]): string {
  const numbered = chips.filter((c) => c.label !== c.name).map((c) => c.label);
  const named = chips.filter((c) => c.label === c.name).map((c) => c.name);
  return [...(numbered.length ? [`Gen ${numbered.join(', ')}`] : []), ...named].join(', ');
}

/** What a screen reader hears and a CSV cell holds: "Gen 5, Gen 6". */
export const gensText = (chips: readonly GenChip[]): string => chips.map((c) => c.name).join(', ');

/** Whether a member was in a gen: what "Gen 6" in the filter means (joined in 5 and stayed counts). */
export const wasInGen = (genIds: readonly string[], genId: string): boolean => genIds.includes(genId);
