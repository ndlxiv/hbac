import { useLayoutEffect, useRef, useState } from 'react';

/**
 * The tallest a paged list has been at this size (Plan BK), kept as its least height, so the bar
 * under it stays put when the reader moves to a shorter page. For lists whose rows differ in
 * height (a bill's card with thirty shares beside one with one), where a full page is not N times
 * the first row. Starts again when `key` changes (rows per page, filters) or the window's width
 * does (the rows wrap differently); off while `active` is false (one page only).
 */
export function useTallest(active: boolean, key: string) {
  const ref = useRef<HTMLElement | null>(null);
  const [height, setHeight] = useState(0);

  useLayoutEffect(() => {
    setHeight(0);
    const el = ref.current;
    if (!active || !el) return;
    let width = window.innerWidth;
    const ro = new ResizeObserver(() => {
      if (window.innerWidth !== width) {
        width = window.innerWidth;
        // The rows' own height at the new width, without the height held for the old one.
        const held = el.style.minHeight;
        el.style.minHeight = '';
        const natural = el.offsetHeight;
        el.style.minHeight = held;
        setHeight(natural);
        return;
      }
      setHeight((h) => Math.max(h, el.offsetHeight));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [active, key]);

  return { ref, minHeight: active && height > 0 ? height : undefined };
}
