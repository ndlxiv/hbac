import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { escLeavesChoosing, prune, toggleAll, toggleKey, type Key } from '../lib/selection';

/**
 * The state of "Chọn" on a list (Plan BN): off until the person presses Chọn; then every row can be
 * ticked and the bar of actions appears while at least one is. Esc leaves the mode.
 *
 * `within` is the dialog the list sits in (the `dialogRef` of its `Modal`), or nothing for a list on a page. Esc
 * answers only when that is the top dialog, so a confirmation opened over the list is closed by its
 * own Esc and never takes the choice away, and a dialog is closed by the Esc after leaving the mode.
 */
/** Every dialog open, in the order of the page: native ones (`Modal`, `BottomSheet`) and the rest. */
export const OPEN_DIALOGS = 'dialog[open], [aria-modal="true"]';

export function useSelection<K extends Key>(within?: RefObject<HTMLElement | null>) {
  const [active, setActive] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<K>>(() => new Set());

  const enter = useCallback(() => setActive(true), []);
  const exit = useCallback(() => {
    setActive(false);
    setSelected(new Set());
  }, []);
  const clear = useCallback(() => setSelected(new Set()), []);
  const toggle = useCallback((key: K) => setSelected((s) => toggleKey(s, key)), []);
  const toggleEvery = useCallback((keys: readonly K[]) => setSelected((s) => toggleAll(s, keys)), []);
  const replace = useCallback((keys: readonly K[]) => {
    setActive(true);
    setSelected(new Set(keys));
  }, []);
  /** Keep only rows that still exist (a row acted on, or removed by someone else). */
  const keepOnly = useCallback((keys: readonly K[]) => setSelected((s) => (s.size === 0 ? s : prune(s, keys))), []);

  const holder = useRef(within);
  holder.current = within;
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      // An Esc inside an open ⋯ menu closes the menu alone; leaving the mode is the next one.
      const inMenu = !!(e.target as Element | null)?.closest?.('[role="menu"]');
      const dialogs = [...document.querySelectorAll(OPEN_DIALOGS)];
      if (!escLeavesChoosing({ key: e.key, defaultPrevented: e.defaultPrevented, inMenu }, dialogs, holder.current?.current ?? null)) return;
      e.preventDefault();
      exit();
    };
    // In the capture phase, so it comes before a dialog's own Esc, which closes it.
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [active, exit]);

  return { active, selected, count: selected.size, has: (key: K) => selected.has(key), enter, exit, clear, toggle, toggleEvery, replace, keepOnly };
}
