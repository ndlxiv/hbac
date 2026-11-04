/**
 * Pages for the member area's long lists (Plan BK, 18/10/2026): which slice is shown, how many rows
 * a page holds, and where both live in the address. Pure, so the rules are unit-tested.
 *
 * Rows per page is the number the member picked, or, until they pick one, a fixed number for the
 * size of the window (`defaultPageSize`). Nothing is measured while the page runs, so a list never
 * changes length because a row wrapped.
 */

export const PAGE_SIZES = [10, 20, 50, 100] as const;
export type PageSize = (typeof PAGE_SIZES)[number];

/**
 * Rows per page when the member has not picked one (Plan BL), by window size:
 * a phone, a tablet and a short laptop screen (under 800 px tall, 1366x657 included) hold 10;
 * a computer screen 20; a large display (2560 px wide and 1300 px tall) 50.
 */
export function defaultPageSize(width: number, height: number): PageSize {
  if (width >= 2560 && height >= 1300) return 50;
  if (width >= 1024 && height >= 800) return 20;
  return 10;
}

/** A phone, in the same place as Tailwind's `sm`: the bar under a list has no rows-per-page choice there. */
export const isPhoneWidth = (width: number) => width < 640;

/**
 * Rows per page (Plan BX). A phone always has the window's number, ignoring a size remembered or in the
 * address: it has no choice to go back with, so someone who once picked 100 would stay on 100.
 */
export function rowsPerPage(phone: boolean, picked: PageSize | null, byWindow: PageSize): PageSize {
  return phone ? byWindow : picked ?? byWindow;
}

/**
 * Whether the bar offers rows per page (Plan BX): never on a phone, and on a computer only when there is
 * a choice to make, so a list that fits one page has no bar. More rows than the window's number with one
 * page shown means the member picked a larger size: the choice stays, so they can go back.
 */
export function offersPageSize(a: { phone: boolean; pages: number; total: number; byWindow: PageSize }): boolean {
  return !a.phone && (a.pages > 1 || a.total > a.byWindow);
}

export function parseSize(raw: string | null | undefined): PageSize | null {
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
