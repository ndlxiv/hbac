/**
 * A list of names read in a sentence (Plan CP 2): a few, then "và N người khác" (28/11/2026: forty names joined by
 * commas said nothing). Pure, so the history, the reason a khoản cannot be edited and any other place agree.
 */
export function nameListParts(names: readonly string[], max = 3): { shown: string[]; rest: number } {
  // Hiding a single name behind "và 1 người khác" takes as much room as the name itself.
  if (names.length <= max + 1) return { shown: [...names], rest: 0 };
  return { shown: names.slice(0, max), rest: names.length - max };
}

/** The names joined as Vietnamese writes them: "An", "An và Bình", "An, Bình và Cúc". */
export function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} và ${names[names.length - 1]}`;
}
