/**
 * The pure rules of choosing several rows of a list (Plan BN). The hook and the screens use these;
 * nothing here touches React, so every rule is tested on its own.
 */
export type Key = string | number;

/** The set with `key` put in, or taken out when it was in. */
export function toggleKey<K extends Key>(selected: ReadonlySet<K>, key: K): Set<K> {
  const next = new Set(selected);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  return next;
}

/** Every key chosen? An empty list is never "all". */
export const allIn = <K extends Key>(selected: ReadonlySet<K>, keys: readonly K[]): boolean => keys.length > 0 && keys.every((k) => selected.has(k));

/** At least one of the keys chosen (for the box that shows "some"). */
export const someIn = <K extends Key>(selected: ReadonlySet<K>, keys: readonly K[]): boolean => keys.some((k) => selected.has(k));

/** "Choose all": takes all of `keys` in, or, when they were all in already, takes them out. Others stay as they were. */
export function toggleAll<K extends Key>(selected: ReadonlySet<K>, keys: readonly K[]): Set<K> {
  const next = new Set(selected);
  if (allIn(selected, keys)) keys.forEach((k) => next.delete(k));
  else keys.forEach((k) => next.add(k));
  return next;
}

/** What stays chosen once only `keys` exist any more (a row that went away is no longer chosen). */
export function prune<K extends Key>(selected: ReadonlySet<K>, keys: readonly K[]): Set<K> {
  const here = new Set(keys);
  return new Set([...selected].filter((k) => here.has(k)));
}

/**
 * Rows that call for different actions are never mixed in one choice: the kind of the first row chosen
 * locks the rest. `null` while nothing is chosen.
 */
export function lockedKind<T, K extends Key, Kind extends string>(selected: ReadonlySet<K>, rows: readonly T[], keyOf: (row: T) => K, kindOf: (row: T) => Kind | null): Kind | null {
  for (const row of rows) {
    if (!selected.has(keyOf(row))) continue;
    const kind = kindOf(row);
    if (kind !== null) return kind;
  }
  return null;
}

/**
 * Does this Esc leave the mode of choosing? Not when something else already took it (`defaultPrevented`), not
 * when it belongs to an open ⋯ menu, and only when the list's own dialog is the top one (`own` is null for a
 * list on a page, which answers when no dialog is open), so a confirmation over the list closes by its own Esc.
 */
export function escLeavesChoosing(e: { key: string; defaultPrevented: boolean; inMenu: boolean }, dialogs: readonly unknown[], own: unknown | null): boolean {
  if (e.key !== 'Escape' || e.defaultPrevented || e.inMenu) return false;
  const top = dialogs.length > 0 ? dialogs[dialogs.length - 1] : null;
  return own === top;
}

/** Can this row be chosen now? With nothing locked, any row that has a kind; once locked, only its kind. */
export const pickable = <Kind extends string>(lock: Kind | null, kind: Kind | null): boolean => kind !== null && (lock === null || lock === kind);
