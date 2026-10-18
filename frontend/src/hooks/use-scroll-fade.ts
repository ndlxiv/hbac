import { useEffect, useState, type RefObject } from 'react';

/**
 * A row that scrolls sideways (tabs, pills, choices on a phone) fades at the side that has more,
 * so it reads as one that scrolls instead of a row cut off (18/10/2026: a cut "Cựu thà…" said
 * nothing). Returns the mask class to put on the row; empty while everything fits.
 */
export function useScrollFade(ref: RefObject<HTMLElement>, deps: unknown[] = []): string {
  const [more, setMore] = useState({ left: false, right: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setMore({ left: el.scrollLeft > 2, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 2 });
    measure();
    el.addEventListener('scroll', measure, { passive: true });
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => {
      el.removeEventListener('scroll', measure);
      ro.disconnect();
    };
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return more.left && more.right
    ? '[mask-image:linear-gradient(to_right,transparent,#000_28px,#000_calc(100%-28px),transparent)]'
    : more.right
      ? '[mask-image:linear-gradient(to_right,#000_calc(100%-28px),transparent)]'
      : more.left
        ? '[mask-image:linear-gradient(to_right,transparent,#000_28px)]'
        : '';
}
