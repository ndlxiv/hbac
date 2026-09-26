import { useEffect, useRef, useState, type CSSProperties } from 'react';

/**
 * Small, quiet motion for the public site. Everything here does nothing when
 * the visitor has asked the system to reduce motion, and nothing here moves
 * layout: only opacity and `translate`, so there is no layout shift.
 */

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Stagger for the n-th item of a list that reveals together. */
export const revealDelay = (i: number): CSSProperties => ({ '--reveal-delay': `${Math.min(i, 3) * 60}ms` }) as CSSProperties;

/**
 * Fades `[data-reveal]` elements up the first time they scroll into view.
 * Mounted once by the public layout; it also picks up elements that render
 * later (content arrives after the first paint). The hidden starting state is
 * scoped to `html.js-reveal`, so if this never runs nothing stays invisible.
 */
export function useRevealOnScroll(root: React.RefObject<HTMLElement>, key: string): void {
  useEffect(() => {
    const el = root.current;
    if (!el || prefersReducedMotion() || !('IntersectionObserver' in window)) return;
    document.documentElement.classList.add('js-reveal');

    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.classList.add('is-revealed');
          io.unobserve(e.target);
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.05 },
    );
    const watch = (scope: ParentNode) =>
      scope.querySelectorAll<HTMLElement>('[data-reveal]:not(.is-revealed)').forEach((n) => io.observe(n));
    watch(el);
    const mo = new MutationObserver((records) => {
      for (const r of records) r.addedNodes.forEach((n) => n instanceof HTMLElement && (n.matches('[data-reveal]') ? io.observe(n) : watch(n)));
    });
    mo.observe(el, { childList: true, subtree: true });
    return () => {
      io.disconnect();
      mo.disconnect();
    };
  }, [root, key]);
}

/**
 * Types `text` out one letter at a time, with a caret that blinks and then
 * fades. Every letter is in the DOM from the start (hidden until typed), so
 * the heading has its final size on the first frame and its text content is
 * the plain word, for search engines, screen readers and copy-paste.
 */
export function Typewriter({ text, speed = 110, delay = 300 }: { text: string; speed?: number; delay?: number }) {
  const [shown, setShown] = useState(() => (prefersReducedMotion() ? text.length : 0));
  const done = shown >= text.length;

  useEffect(() => {
    if (prefersReducedMotion()) return setShown(text.length);
    setShown(0);
    let i = 0;
    let timer = window.setTimeout(function tick() {
      i += 1;
      setShown(i);
      if (i < text.length) timer = window.setTimeout(tick, speed);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [text, speed, delay]);

  // The caret hangs off the edge of the last typed letter, outside the text
  // flow: nothing is inserted between letters, so kerning and the centred
  // word stay exactly as they will be when typing ends.
  const caretCls = `typewriter-caret ${done ? 'is-done' : ''}`;
  return (
    <span className="inline-block whitespace-nowrap">
      {[...text].map((ch, i) => (
        <span key={i} className={`relative ${i < shown ? '' : 'text-transparent'}`}>
          {ch}
          {i === shown - 1 && <span aria-hidden className={caretCls} />}
        </span>
      ))}
    </span>
  );
}

/**
 * Counts a figure like "150+" up from zero when it first comes into view.
 * Years ("2019") and anything that is not a leading number are shown as is.
 */
export function CountUp({ value, duration = 1200 }: { value: string; duration?: number }) {
  const match = value.match(/^(\d{1,6})(.*)$/);
  const target = match ? Number(match[1]) : NaN;
  const isYear = match?.[1]?.length === 4 && target >= 1900 && target <= 2100;
  const animate = Boolean(match) && !isYear && target > 0;

  const ref = useRef<HTMLSpanElement>(null);
  const [n, setN] = useState<number | null>(animate && !prefersReducedMotion() ? 0 : null);

  useEffect(() => {
    if (n === null || !ref.current || !('IntersectionObserver' in window)) return setN(null);
    let raf = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e?.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const step = (t: number) => {
        const k = Math.min(1, (t - start) / duration);
        const eased = 1 - Math.pow(1 - k, 3);
        setN(Math.round(target * eased));
        if (k < 1) raf = requestAnimationFrame(step);
        else setN(null);
      };
      raf = requestAnimationFrame(step);
    }, { threshold: 0.6 });
    io.observe(ref.current);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
    // Runs once per value; n only matters for the initial decision.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, duration]);

  if (!animate) return <>{value}</>;
  // One text node, reserved to the final width, so nothing jumps and the
  // text content is always a real figure.
  return (
    <span ref={ref} className="inline-block tabular-nums" style={{ minWidth: `${value.length}ch` }}>
      {n === null ? value : `${n}${match![2]}`}
    </span>
  );
}
