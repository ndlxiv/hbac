import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { fitRows, pageWindow, pagingKeys, parsePage, parseSize, writePaging, type PageSize } from '../lib/paging';

const STORE = 'hbac-page-size:';
const storedSize = (id: string): PageSize | null => {
  try {
    return parseSize(localStorage.getItem(STORE + id));
  } catch {
    return null;
  }
};

/** The bar under a list (PageBar) takes about this much, kept free when a page is fitted to the screen. */
const BAR = 56;

/**
 * One long list's pages (Plan BK): the page and, when picked, the rows per page live in the address
 * (`?page=3&size=50`, or `payPage` with a prefix), the member's own size is remembered per list, and
 * "Tự động" fits as many rows as the screen holds under the list's top. The list keeps a full page's
 * height while there is more than one page, so the bar under it never jumps; a new page brings the
 * list's top back into view. Put `listRef` on the element holding the rows, and change `resetKey`
 * with the filters to go back to page 1.
 */
export function usePaged<T>(items: T[], opts: { id: string; prefix?: string; rowEstimate: number; resetKey?: unknown }) {
  const { id, prefix = '', rowEstimate, resetKey } = opts;
  const [params, setParams] = useSearchParams();
  const keys = pagingKeys(prefix);
  const listRef = useRef<HTMLElement | null>(null);
  const [remembered, setRemembered] = useState<PageSize | null>(() => storedSize(id));
  const size: PageSize = parseSize(params.get(keys.size)) ?? remembered ?? 'auto';
  const [fit, setFit] = useState(() => ({ rows: fitRows(window.innerHeight - 320, rowEstimate), rowHeight: rowEstimate }));

  // "Tự động": the rows that fit between the list's top and the foot of the scrolling area.
  useLayoutEffect(() => {
    if (size !== 'auto') return;
    const measure = () => {
      const list = listRef.current;
      const main = document.getElementById('main');
      if (!list || !main) return;
      const m = main.getBoundingClientRect();
      const top = list.getBoundingClientRect().top - m.top + main.scrollTop;
      const pad = parseFloat(getComputedStyle(main).paddingBottom) || 0;
      const first = list.firstElementChild as HTMLElement | null;
      const rowHeight = first?.offsetHeight || rowEstimate;
      const rows = fitRows(main.clientHeight - top - BAR - pad, rowHeight);
      setFit((f) => (f.rows === rows && f.rowHeight === rowHeight ? f : { rows, rowHeight }));
    };
    measure();
    let raf = 0;
    const later = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(measure);
    };
    window.addEventListener('resize', later);
    const ro = new ResizeObserver(later);
    const main = document.getElementById('main');
    if (main) ro.observe(main);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', later);
      ro.disconnect();
    };
  }, [size, rowEstimate, items.length > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const per = size === 'auto' ? fit.rows : size;
  const win = pageWindow(items.length, parsePage(params.get(keys.page)), per);

  // The tallest page seen at this size, kept as the list's least height: rows that differ in height
  // (a badge that wraps, a longer note) must not pull the bar up on a shorter page. Starts again with
  // new rows per page, new filters or a new width, where the rows wrap differently.
  const [tallest, setTallest] = useState(0);
  const multi = win.pages > 1;
  useLayoutEffect(() => {
    setTallest(0);
    const el = listRef.current;
    if (!multi || !el) return;
    let width = window.innerWidth;
    const ro = new ResizeObserver(() => {
      if (window.innerWidth !== width) {
        width = window.innerWidth;
        const held = el.style.minHeight;
        el.style.minHeight = '';
        const natural = el.offsetHeight;
        el.style.minHeight = held;
        setTallest(natural);
        return;
      }
      setTallest((h) => Math.max(h, el.offsetHeight));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [multi, per, fit.rowHeight, String(resetKey)]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = useCallback(
    (page: number, nextSize: PageSize | null, push: boolean) => {
      setParams((prev) => new URLSearchParams(writePaging(`?${prev.toString()}`, prefix, page, nextSize)), { replace: !push });
    },
    [setParams, prefix],
  );

  const urlSize = parseSize(params.get(keys.size));
  const setPage = (page: number) => {
    go(page, urlSize, true);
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
    go(1, next === 'auto' ? null : next, false);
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
    auto: fit.rows,
    setPage,
    setSize,
    listRef: listRef as React.MutableRefObject<never>,
    /** A full page's height, or the tallest page seen, while there is more than one page: the bar under the list stays put. */
    minHeight: multi ? Math.max(per * fit.rowHeight, tallest) : undefined,
  };
}

export type Paged = Omit<ReturnType<typeof usePaged>, 'rows'>;
