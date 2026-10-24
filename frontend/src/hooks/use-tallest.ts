import { useLayoutEffect, useRef, useState } from 'react';
import { naturalHeight } from './use-paged';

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
    // The rows' own height, never the height being held (24/10/2026: measured with it on, an estimate
    // laid over it stayed for good and left a gap under the last row).
    setHeight(naturalHeight(el));
    let width = window.innerWidth;
    const ro = new ResizeObserver(() => {
      if (window.innerWidth !== width) {
        width = window.innerWidth;
        setHeight(naturalHeight(el));
        return;
      }
      setHeight((h) => Math.max(h, naturalHeight(el)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [active, key]);

  return { ref, minHeight: active && height > 0 ? height : undefined };
}
