import { useCallback, useEffect, useState } from 'react';

/**
 * When the desktop sidebar is narrow (icons only) or full (28/09/2026):
 *
 * - by width: icons only below 1280px, full from 1280px;
 * - the task board wants the room: icons only there below 1920px (Plan AQ 1b:
 *   1536 and 1680 are common 16:9 and 16:10 laptops, where the full menu took
 *   a seventh of the board);
 * - Cài đặt has its own column of sections: icons only there at every width
 *   (Plan BJ, asked 18/10/2026), so two menus never stand side by side;
 * - a click on the toggle wins, but only in the situation it was made in
 *   (same width band, board or not): move to another and it is automatic again.
 */

export type Band = 'narrow' | 'mid' | 'wide' | 'huge';

export const bandOf = (width: number): Band => (width < 1280 ? 'narrow' : width < 1536 ? 'mid' : width < 1920 ? 'wide' : 'huge');

const under = (path: string, root: string) => path === root || path.startsWith(`${root}/`);
const kindOf = (path: string) => (under(path, '/tasks') ? 'board' : under(path, '/settings') ? 'settings' : 'page');

/** Where a choice applies: the width band, and the kind of page (the board, Cài đặt, any other). */
export const situationOf = (width: number, path: string) => `${bandOf(width)}:${kindOf(path)}`;

export function autoCollapsed(width: number, path: string): boolean {
  const band = bandOf(width);
  const kind = kindOf(path);
  return band === 'narrow' || kind === 'settings' || (band !== 'huge' && kind === 'board');
}

export type Overrides = Record<string, boolean>;

export function collapsedFor(width: number, path: string, overrides: Overrides): boolean {
  return overrides[situationOf(width, path)] ?? autoCollapsed(width, path);
}

const KEY = 'hbac-sidebar-v2';
const read = (): Overrides => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as unknown;
    return v && typeof v === 'object' ? (v as Overrides) : {};
  } catch {
    return {};
  }
};

export function useSidebarState(path: string): { collapsed: boolean; toggle: () => void } {
  const [width, setWidth] = useState(() => window.innerWidth);
  const [overrides, setOverrides] = useState<Overrides>(read);

  useEffect(() => {
    // Only the band matters, so re-render when a band edge is crossed, not on every pixel.
    const queries = ['1280px', '1536px', '1920px'].map((w) => window.matchMedia(`(min-width: ${w})`));
    const update = () => setWidth(window.innerWidth);
    queries.forEach((q) => q.addEventListener('change', update));
    return () => queries.forEach((q) => q.removeEventListener('change', update));
  }, []);

  const collapsed = collapsedFor(width, path, overrides);
  const toggle = useCallback(() => {
    setOverrides((o) => {
      const next = { ...o, [situationOf(width, path)]: !collapsed };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        // Blocked storage: the choice lasts until the page is reloaded.
      }
      return next;
    });
  }, [width, path, collapsed]);

  return { collapsed, toggle };
}
