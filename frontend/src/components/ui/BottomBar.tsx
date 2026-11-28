import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * The one bar at the foot of a screen worked through in steps (Tạo khoản, Gen & bàn giao), Plan CP 4 (28/11/2026: it
 * floated over the page on a computer as a card with a heavy shadow). On a phone it stays on the bottom edge, clear of
 * the iPhone's home bar; from md it is a flat strip that sticks to the foot of the content while there is more below,
 * and settles in place at the end. A shadow shows only while something scrolls under it, told by a one-pixel mark
 * after it (an IntersectionObserver, never a scroll handler).
 */
export function BottomBar({ children, testId, className = '' }: { children: ReactNode; testId?: string; className?: string }) {
  const mark = useRef<HTMLDivElement>(null);
  const [under, setUnder] = useState(false);
  useEffect(() => {
    const el = mark.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      ([e]) => setUnder(Boolean(e) && !e!.isIntersecting && e!.boundingClientRect.top >= (e!.rootBounds?.bottom ?? window.innerHeight) - 1),
      { root: document.getElementById('main'), threshold: 0 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <>
      <div
        data-testid={testId}
        data-under={under || undefined}
        className={`fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur transition-shadow md:sticky md:z-20 md:-mx-4 md:px-4 md:pb-3 dark:border-navy-700 dark:bg-navy-900/95 ${
          under ? 'shadow-[0_-10px_20px_-16px_rgba(15,23,42,0.4)]' : ''
        } ${className}`}
      >
        {children}
      </div>
      <div ref={mark} aria-hidden className="-mt-px h-px" />
    </>
  );
}
