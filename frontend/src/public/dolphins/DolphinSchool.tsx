import { useEffect, useRef, useState } from 'react';
import { burst, CALM, createSchool, resize, schoolSize, step, TUNING, type School } from './school';
import { DOLPHIN_LENGTH, DOLPHIN_PATH, DOLPHIN_TILT } from './shape';

/** The drawn dolphin's length on its sprite, px (CSS); every swimmer is scaled from it. */
const SPRITE = 64;

/** The dolphin drawn once, facing +x, in the club's light blues. */
function makeSprite(dpr: number): HTMLCanvasElement {
  const box = Math.ceil(SPRITE * 1.25);
  const c = document.createElement('canvas');
  c.width = c.height = Math.ceil(box * dpr);
  const g = c.getContext('2d')!;
  g.scale(dpr, dpr);
  g.translate(box / 2, box / 2);
  const fill = g.createLinearGradient(0, -box / 2, 0, box / 2);
  fill.addColorStop(0, '#e0f2fe'); // brand-100: the back catches the light
  fill.addColorStop(1, '#38bdf8'); // brand-400
  g.rotate(DOLPHIN_TILT);
  const k = SPRITE / DOLPHIN_LENGTH;
  g.scale(k, k);
  g.fillStyle = fill;
  g.fill(new Path2D(DOLPHIN_PATH));
  return c;
}

function draw(ctx: CanvasRenderingContext2D, s: School, sprite: HTMLCanvasElement, dpr: number) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, s.w, s.h);
  const box = sprite.width / dpr;
  for (const d of s.dolphins) {
    // A small beat of the body as it swims; a phone's school glides without it (02/10/2026).
    const beat = s.tuning.curl ? 0 : Math.sin(s.time * 7 + d.phase) * 0.06;
    const k = d.size / SPRITE;
    ctx.save();
    ctx.globalAlpha = d.alpha;
    ctx.translate(d.x, d.y);
    ctx.rotate(d.angle + beat);
    // Heading left, it rolls over (flip eases from 1 to −1) so its back stays up.
    ctx.scale(k, k * d.flip);
    ctx.drawImage(sprite, -box / 2, -box / 2, box, box);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  ctx.lineWidth = 1.2;
  for (const b of s.bubbles) {
    ctx.strokeStyle = `rgba(224, 242, 254, ${Math.min(1, b.life / b.max) * 0.7})`;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.stroke();
  }
}

/**
 * A school of HBAC dolphins behind the home page's first screen (Plan AP), in
 * the spirit of chimai.io's flock. Decoration only: it takes no pointer events
 * (the section passes them on), is hidden from assistive tech, runs only while
 * the first screen is on screen and the tab is shown, and holds still for
 * visitors who ask for reduced motion.
 */
const TOUCH = '(hover: none), (pointer: coarse)';

export default function DolphinSchool({ paused = false }: { paused?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  // Read by the loop and the visibility check; a change of it re-runs the check (below).
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const runRef = useRef<() => void>(() => {});
  // A phone or tablet, followed live (a browser's device mode switches it without a reload).
  const [touch, setTouch] = useState(() => typeof window !== 'undefined' && window.matchMedia(TOUCH).matches);
  useEffect(() => {
    const mq = window.matchMedia(TOUCH);
    const change = () => setTouch(mq.matches);
    mq.addEventListener('change', change);
    return () => mq.removeEventListener('change', change);
  }, []);

  useEffect(() => {
    const canvas = ref.current;
    const host = canvas?.parentElement;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !host || !ctx) return;

    // A phone or tablet: fewer pixels and half the frames. It keeps swimming while the
    // page scrolls (02/10/2026: it had held still, which read as a stop).
    const dpr = Math.min(window.devicePixelRatio || 1, touch ? 1.5 : 2);
    const frameMs = touch ? 1000 / 30 : 0;
    const sprite = makeSprite(dpr);
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let school: School | null = null;
    // A phone's calm school: on a touch screen, and in any window as narrow as a phone.
    const calmAt = (w: number) => touch || w < 640;

    // On a phone the first screen's height follows Safari's toolbar as the page
    // scrolls; a canvas resized is a canvas cleared, which flickered. Its height only
    // grows there (the section clips it); a new width (turning the phone) starts over.
    let keptW = 0, keptH = 0;
    const fit = () => {
      const w = host.clientWidth;
      let h = host.clientHeight;
      if (touch) {
        if (w !== keptW) keptH = 0;
        keptW = w;
        keptH = Math.max(keptH, h);
        h = keptH;
        canvas.style.height = `${h}px`;
      }
      // Setting a canvas's size clears it: only when the size really changed.
      const cw = Math.round(w * dpr), ch = Math.round(h * dpr);
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }
      const calm = calmAt(w);
      const tuning = calm ? CALM : TUNING;
      // A new school when the window crosses into a phone's width or back (its own
      // swimming); otherwise the same one, kept in proportion and sized to the width.
      if (!school || school.tuning !== tuning) school = createSchool(schoolSize(w, calm), w, h, Math.random, tuning);
      else resize(school, w, h, schoolSize(w, calm));
      if (still) {
        // A settled school, drawn once.
        for (let i = 0; i < 90; i++) step(school, 1 / 30);
        draw(ctx, school, sprite, dpr);
      }
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(host);
    if (still) return () => ro.disconnect();

    const at = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    // Only a mouse or a pen, and never a phone's school (02/10/2026): a finger is
    // there to scroll, whatever the browser takes the device for.
    const answers = (e: PointerEvent) => Boolean(school) && e.pointerType !== 'touch' && school!.tuning !== CALM;
    const onMove = (e: PointerEvent) => {
      if (answers(e)) school!.pointer = { ...at(e), still: 0 };
    };
    const onLeave = () => {
      if (school) school.pointer = null;
    };
    // A click, never the start of a swipe (no click follows a scroll).
    const onTap = (e: MouseEvent) => {
      if (!answers(e as PointerEvent)) return;
      const r = host.getBoundingClientRect();
      burst(school!, e.clientX - r.left, e.clientY - r.top);
    };
    if (!touch) {
      host.addEventListener('pointermove', onMove, { passive: true });
      host.addEventListener('pointerleave', onLeave, { passive: true });
      host.addEventListener('click', onTap, { passive: true });
    }

    let raf = 0;
    let last = 0;
    let onScreen = true;
    const frame = (t: number) => {
      raf = requestAnimationFrame(frame);
      if (!school) return;
      if (last && t - last < frameMs - 2) return;
      // A late frame (a busy scroll) moves the school on by at most 50 ms (step's own
      // limit): it slows for a moment rather than jumping.
      step(school, last ? (t - last) / 1000 : 1 / 60);
      draw(ctx, school, sprite, dpr);
      last = t;
    };
    const run = () => {
      const go = onScreen && document.visibilityState === 'visible' && !pausedRef.current;
      if (go && !raf) {
        last = 0;
        raf = requestAnimationFrame(frame);
      } else if (!go && raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };
    const io = new IntersectionObserver(([e]) => {
      onScreen = Boolean(e?.isIntersecting);
      run();
    });
    io.observe(host);
    document.addEventListener('visibilitychange', run);
    runRef.current = run;
    run();

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener('visibilitychange', run);
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerleave', onLeave);
      host.removeEventListener('click', onTap);
    };
  }, [touch]);
  useEffect(() => runRef.current(), [paused]);

  // Top-anchored, its height set in fit() on phones (full height elsewhere).
  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-full w-full" />;
}
