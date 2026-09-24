import type { AppData } from '@hbac/contract';

/**
 * Stale-while-revalidate cache for the initial payload (members/banks/settings).
 *
 * The slow part of signing in is two serial Apps Script round-trips: login, then
 * getData. We cannot make the network faster, but on repeat visits within a
 * session we can stop *waiting* for it: show the last-known payload immediately
 * and refresh behind it.
 *
 * sessionStorage, not localStorage, on purpose — member emails and bank numbers
 * are dropped when the tab closes, and cleared on logout, so they never linger
 * on disk on a shared device.
 */

const KEY = 'hbac-appdata';

function parse(raw: string | null): AppData | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as AppData;
    if (d && typeof d === 'object' && Array.isArray(d.members) && Array.isArray(d.banks)) return d;
  } catch {
    // Corrupt entry — treat as a cache miss.
  }
  return null;
}

export function readCachedAppData(): AppData | null {
  try {
    return parse(sessionStorage.getItem(KEY));
  } catch {
    return null;
  }
}

export function writeCachedAppData(data: AppData | null | undefined): void {
  try {
    if (data) sessionStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // Quota or blocked storage: the cache is an optimisation, never required.
  }
}

export function clearCachedAppData(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing to do — worst case a stale entry expires with the tab.
  }
}
