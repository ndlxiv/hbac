import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { prune, toggleAll, toggleKey, type Key } from '../lib/selection';

/**
 * The state of "Chọn" on a list (Plan BN): off until the person presses Chọn; then every row can be
 * ticked and the bar of actions appears while at least one is. Esc leaves the mode.
 *
 * `within` is the dialog the list sits in (its `useModal` ref), or nothing for a list on a page. Esc
 * answers only when that is the top dialog, so a confirmation opened over the list is closed by its
 * own Esc and never takes the choice away, and a dialog is closed by the Esc after leaving the mode.
 */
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
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      // An Esc inside an open ⋯ menu closes the menu alone; leaving the mode is the next one.
      if ((e.target as Element | null)?.closest?.('[role="menu"]')) return;
      const dialogs = document.querySelectorAll('[aria-modal="true"]');
      const top = dialogs.length > 0 ? dialogs[dialogs.length - 1] : null;
      if ((holder.current?.current ?? null) !== top) return;
      e.preventDefault();
      exit();
    };
    // In the capture phase, so it comes before a dialog's own Esc, which closes it.
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [active, exit]);

  return { active, selected, count: selected.size, has: (key: K) => selected.has(key), enter, exit, clear, toggle, toggleEvery, replace, keepOnly };
}

export type Selection<K extends Key> = ReturnType<typeof useSelection<K>>;
