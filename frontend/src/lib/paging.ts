/**
 * Pages for the member area's long lists (Plan BK, 18/10/2026): which slice is shown, how many rows
 * a page holds, and where both live in the address. Pure, so the rules are unit-tested.
 *
 * Rows per page is "auto" unless the member picked a number: as many rows as fit the height left on
 * the screen under the list's top, so one page fills one screen at any size and the screen stands
 * still between pages.
 */

export const PAGE_SIZES = [10, 20, 50, 100] as const;
export type PageSize = 'auto' | (typeof PAGE_SIZES)[number];

/** Fewest and most rows an automatic page holds: a short window still shows a useful page. */
export const AUTO_MIN = 5;
export const AUTO_MAX = 100;

/** How many rows of `rowHeight` fit in `available` pixels, within [AUTO_MIN, AUTO_MAX]. */
export function fitRows(available: number, rowHeight: number): number {
  if (!(rowHeight > 0) || !Number.isFinite(available)) return AUTO_MIN;
  return Math.min(AUTO_MAX, Math.max(AUTO_MIN, Math.floor(available / rowHeight)));
}

export function parseSize(raw: string | null | undefined): PageSize | null {
  if (raw === 'auto') return 'auto';
  const n = Number(raw);
  return (PAGE_SIZES as readonly number[]).includes(n) ? (n as PageSize) : null;
}

/** A 1-based page from the address; anything else is page 1. */
export function parsePage(raw: string | null | undefined): number {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 10_000 ? n : 1;
}

export interface PageWindow {
  /** The page shown, clamped to the pages there are. */
  page: number;
  pages: number;
  /** 0-based index of the first row shown, and one past the last. */
  start: number;
  end: number;
}

/** The slice of `total` rows on `page` of `size` rows; a page past the end shows the last one. */
export function pageWindow(total: number, page: number, size: number): PageWindow {
  const per = Math.max(1, Math.floor(size));
  const pages = Math.max(1, Math.ceil(total / per));
  const p = Math.min(Math.max(1, Math.floor(page)), pages);
  const start = (p - 1) * per;
  return { page: p, pages, start, end: Math.min(total, start + per) };
}

/** Address keys for one list; a screen with several lists gives each its own prefix ("pay" → payPage). */
export function pagingKeys(prefix = ''): { page: string; size: string } {
  return prefix ? { page: `${prefix}Page`, size: `${prefix}Size` } : { page: 'page', size: 'size' };
}

/**
 * The query with this list's page and size set; page 1 and the remembered size are left out, so a
 * list's first page keeps a clean address.
 */
export function writePaging(search: string, prefix: string, page: number, size: PageSize | null): string {
  const q = new URLSearchParams(search);
  const k = pagingKeys(prefix);
  if (page > 1) q.set(k.page, String(page));
  else q.delete(k.page);
  if (size === null) q.delete(k.size);
  else q.set(k.size, String(size));
  const s = q.toString();
  return s ? `?${s}` : '';
}
