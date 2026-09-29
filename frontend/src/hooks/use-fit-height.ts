import { useLayoutEffect, useRef, useState } from 'react';

const typing = () => {
  const a = document.activeElement;
  return a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement || a instanceof HTMLSelectElement;
};

/**
 * The height that makes a screen fill what the app shell leaves of the
 * window, so only its own lists scroll. Null when that is under `min` (a
 * phone on its side): the screen then scrolls as a page. A phone keyboard
 * shrinking the window while someone types does not count.
 */
export function useFitHeight<T extends HTMLElement>(min: number) {
  const ref = useRef<T>(null);
  const [height, setHeight] = useState<number | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    const wrap = el?.parentElement;
    const main = el?.closest('main');
    if (!el || !wrap || !main) return;
    let width = main.clientWidth;
    const measure = () => {
      const pad = getComputedStyle(wrap);
      const room = main.clientHeight - parseFloat(pad.paddingTop) - parseFloat(pad.paddingBottom);
      setHeight(room >= min ? Math.floor(room) : null);
    };
    measure();
    const observer = new ResizeObserver(() => {
      if (main.clientWidth === width && typing()) return;
      width = main.clientWidth;
      measure();
    });
    observer.observe(main);
    return () => observer.disconnect();
  }, [min]);

  return [ref, height] as const;
}
