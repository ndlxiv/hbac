import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';import { useLocation, useSearchParams } from 'react-router-dom';
import { defaultPageSize, isPhoneWidth, offersPageSize, pageWindow, pagingKeys, parsePage, parseSize, rowsPerPage, writePaging, type PageSize } from '../lib/paging';

const STORE = 'hbac-page-size:';
const storedSize = (id: string): PageSize | null => {
  try {
    return parseSize(localStorage.getItem(STORE + id));
  } catch {
    return null;
  }
};

/**
 * One long list's pages (Plan BK): the page and, when picked, the rows per page live in the address
 * (`?page=3&size=50`, or `payPage` with a prefix), and the member's own size is remembered per list.
 * Until one is picked the rows per page are a fixed number for the window's size (`defaultPageSize`,
 * Plan BL), followed live as the window changes; nothing is measured. A phone always has that number
 * (Plan BX: its bar offers no choice). The list keeps a full page's
 * height while there is more than one page, so the bar under it never jumps; a new page brings the
 * list's top back into view. Put `listRef` on the element holding the rows, and change `resetKey`
 * with the filters to go back to page 1.
 */
export function usePaged<T>(items: T[], opts: { id: string; prefix?: string; rowEstimate: number; fixedSize?: PageSize; resetKey?: unknown; /** False inside a dialog: a new page is no step of Back, which closes it. */ push?: boolean }) {
  const { id, prefix = '', rowEstimate, fixedSize, resetKey, push: pushPages = true } = opts;
  const [params, setParams] = useSearchParams();
  const { state: locationState } = useLocation();
  const keys = pagingKeys(prefix);
  const listRef = useRef<HTMLElement | null>(null);
  const [remembered, setRemembered] = useState<PageSize | null>(() => storedSize(id));
  const [byWindow, setByWindow] = useState<PageSize>(() => defaultPageSize(window.innerWidth, window.innerHeight));
  // Two plain values, so Safari's toolbar changing the height on a scroll redraws nothing.
  const [phone, setPhone] = useState(() => isPhoneWidth(window.innerWidth));
  useEffect(() => {
    const follow = () => {
      setByWindow(defaultPageSize(window.innerWidth, window.innerHeight));
      setPhone(isPhoneWidth(window.innerWidth));
    };
    window.addEventListener('resize', follow);
    return () => window.removeEventListener('resize', follow);
  }, []);
  const urlSize = parseSize(params.get(keys.size));
  const size: PageSize = fixedSize ?? rowsPerPage(phone, urlSize ?? remembered, byWindow);

  const per = size;
  const win = pageWindow(items.length, parsePage(params.get(keys.page)), per);

  // The tallest page seen at this size, kept as the list's least height: rows that differ in height
  // (a badge that wraps, a longer note) must not pull the bar up on a shorter page. Always the rows'
  // own height, measured without the height held (24/10/2026: measuring the list with its least height
  // on kept a full page's estimate for good, and a gap under the last row). Measured before the first
  // paint; starts again with new rows per page, new filters or a new width, where the rows wrap differently.
  const [tallest, setTallest] = useState(0);
  const multi = win.pages > 1;
  useLayoutEffect(() => {
    setTallest(0);
    const el = listRef.current;
    if (!multi || !el) return;
    setTallest(naturalHeight(el));
    let width = window.innerWidth;
    const ro = new ResizeObserver(() => {
      if (window.innerWidth !== width) {
        width = window.innerWidth;
        setTallest(naturalHeight(el));
        return;
      }
      setTallest((h) => Math.max(h, naturalHeight(el)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [multi, per, rowEstimate, String(resetKey)]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = useCallback(
    (page: number, nextSize: PageSize | null, push: boolean) => {
      setParams((prev) => new URLSearchParams(writePaging(`?${prev.toString()}`, prefix, page, nextSize)), { replace: !push, state: locationState });
    },
    [setParams, prefix, locationState],
  );

  const setPage = (page: number) => {
    go(page, urlSize, pushPages);
    // The new page starts at the list's top: bring it back into view if the reader scrolled past it.
    requestAnimationFrame(() => {
      const list = listRef.current;
      const main = document.getElementById('main');
      if (!list || !main) return;
      const above = list.getBoundingClientRect().top - main.getBoundingClientRect().top;
      if (above < 0) main.scrollTop += above - 96;
    });
  };
  const setSize = (next: PageSize) => {
    try {
      localStorage.setItem(STORE + id, String(next));
    } catch {
      // Blocked storage: the size holds for this address only.
    }
    setRemembered(next);
    go(1, next, false);
  };

  // New filters, new list: back to its first page.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (parsePage(params.get(keys.page)) !== 1) go(1, urlSize, false);
  }, [resetKey]); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    rows: items.slice(win.start, win.end),
    ...win,
    total: items.length,
    size,
    per,
    /** Whether the bar offers rows per page. */
    picker: !fixedSize && offersPageSize({ phone, pages: win.pages, total: items.length, byWindow }),
    setPage,
    setSize,
    listRef: listRef as React.MutableRefObject<never>,
    /** The tallest page seen (a full page's estimate until the first is measured), while there is more than one page: the bar under the list stays put. */
    minHeight: multi && !isPartialLast(win, per) ? tallest || per * rowEstimate : undefined,
  };
}

/**
 * The last page when it holds fewer rows than a page. It is left at its own height: holding it at a full
 * page's height would leave a blank under its rows (staging, Duyệt, page 2 of 20 rows with 3 rows to show).
 */
export function isPartialLast(win: { page: number; pages: number; start: number; end: number }, per: number): boolean {
  return win.page === win.pages && win.end - win.start < per;
}

/** A list's own height, without the least height it is being held at. */
export function naturalHeight(el: HTMLElement): number {
  const held = el.style.minHeight;
  el.style.minHeight = '';
  const h = el.offsetHeight;
  el.style.minHeight = held;
  return h;
}

export type Paged = Omit<ReturnType<typeof usePaged>, 'rows'>;
