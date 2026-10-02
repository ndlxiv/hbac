import { useEffect, useRef } from 'react';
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

/** How many pictures one beat of the tail is drawn in. */
const BEAT_FRAMES = 16;

/**
 * The dolphin through one beat of its tail (02/10/2026: "swimming, not drifting"),
 * drawn once: the body bends smoothly, more toward the tail, as a wave running
 * back along it (a dolphin's flukes go up and down, which is what a side view shows),
 * the head barely moving against it. Each picture is cut from the sprite in thin
 * slices, each shifted on its own; drawn whole afterwards, no seam can show.
 */
function makeBeatFrames(sprite: HTMLCanvasElement, dpr: number): HTMLCanvasElement[] {
  const box = sprite.width / dpr;
  const half = SPRITE / 2;
  // At the tail's tip the body moves a tenth of its length either way.
  const amp = SPRITE * 0.1;
  const slice = 1;
  const frames: HTMLCanvasElement[] = [];
  for (let f = 0; f < BEAT_FRAMES; f++) {
    const phase = (f / BEAT_FRAMES) * Math.PI * 2;
    const c = document.createElement('canvas');
    c.width = sprite.width;
    c.height = sprite.height;
    const g = c.getContext('2d')!;
    for (let x = -box / 2; x < box / 2; x += slice) {
      const mid = x + slice / 2;
      let dy: number;
      if (mid < 0) {
        const u = Math.min(-mid / half, 1.15);
        dy = amp * u * u * Math.sin(phase - 1.1 * u);
      } else {
        dy = -amp * 0.12 * (mid / half) * Math.sin(phase);
      }
      const sx = (x + box / 2) * dpr;
      // One CSS pixel wider than the step, so neighbouring slices meet without a gap.
      g.drawImage(sprite, sx, 0, (slice + 1) * dpr, sprite.height, sx, dy * dpr, (slice + 1) * dpr, sprite.height);
    }
    frames.push(c);
  }
  return frames;
}

function draw(ctx: CanvasRenderingContext2D, s: School, sprite: HTMLCanvasElement, dpr: number, beats: HTMLCanvasElement[] | null) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, s.w, s.h);
  const box = sprite.width / dpr;
  for (const d of s.dolphins) {
    const k = d.size / SPRITE;
    ctx.save();
    ctx.globalAlpha = d.alpha;
    ctx.translate(d.x, d.y);
    if (!beats) {
      // A small beat of the body as it swims (a computer's school, as it was).
      const beat = Math.sin(s.time * 7 + d.phase) * 0.06;
      ctx.rotate(d.angle + beat);
      // Heading left, it rolls over (flip eases from 1 to −1) so its back stays up.
      ctx.scale(k, k * d.flip);
      ctx.drawImage(sprite, -box / 2, -box / 2, box, box);
    } else {
      // Its own beat (quicker as it swims faster), and the whole body pitching a
      // little a quarter beat behind, as each stroke lifts and settles it.
      const turns = d.phase / (Math.PI * 2);
      const frame = beats[(((Math.floor(turns * BEAT_FRAMES) % BEAT_FRAMES) + BEAT_FRAMES) % BEAT_FRAMES)]!;
      const pitch = Math.sin(d.phase - 1.4) * 0.05;
      ctx.rotate(d.angle + pitch * d.flip);
      ctx.scale(k, k * d.flip);
      ctx.drawImage(frame, -box / 2, -box / 2, box, box);
    }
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
export default function DolphinSchool() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const host = canvas?.parentElement;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !host || !ctx) return;

    // Phones and tablets (no hovering pointer): fewer pixels, half the frames, and
    // nothing drawn while a finger scrolls the page, so scrolling keeps the CPU.
    const touch = window.matchMedia('(hover: none), (pointer: coarse)').matches;
    const dpr = Math.min(window.devicePixelRatio || 1, touch ? 1.5 : 2);
    const frameMs = touch ? 1000 / 30 : 0;
    const sprite = makeSprite(dpr);
    // A phone's school beats its tail (the computer's is drawn as it was).
    const beats = touch ? makeBeatFrames(sprite, dpr) : null;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let school: School | null = null;

    const fit = () => {
      const w = host.clientWidth, h = host.clientHeight;
      // Setting a canvas's size clears it: only when the size really changed.
      const cw = Math.round(w * dpr), ch = Math.round(h * dpr);
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }
      // A phone's school is smaller, slower and gentler (02/10/2026); a computer's is as it was.
      if (!school) school = createSchool(schoolSize(w, touch), w, h, Math.random, touch ? CALM : TUNING);
      else resize(school, w, h);
      if (still) {
        // A settled school, drawn once.
        for (let i = 0; i < 90; i++) step(school, 1 / 30);
        draw(ctx, school, sprite, dpr, beats);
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
    // The mouse only: a finger does not hover.
    const onMove = (e: PointerEvent) => {
      if (!school || e.pointerType === 'touch') return;
      school.pointer = { ...at(e), still: 0 };
    };
    const onLeave = () => {
      if (school) school.pointer = null;
    };
    // A click, never the start of a swipe (no click follows a scroll). On phones the
    // school does not answer touches at all (decided 01/10/2026): it swims as a
    // backdrop, and a finger is there to scroll.
    const onTap = (e: MouseEvent) => {
      if (!school) return;
      const r = host.getBoundingClientRect();
      burst(school, e.clientX - r.left, e.clientY - r.top);
    };
    let scrolling = false;
    let scrollTimer = 0;
    const onScroll = () => {
      scrolling = true;
      window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(() => (scrolling = false), 180);
    };
    if (!touch) {
      host.addEventListener('pointermove', onMove, { passive: true });
      host.addEventListener('pointerleave', onLeave, { passive: true });
      host.addEventListener('click', onTap, { passive: true });
    } else {
      window.addEventListener('scroll', onScroll, { passive: true });
      host.addEventListener('touchmove', onScroll, { passive: true });
    }

    let raf = 0;
    let last = 0;
    let onScreen = true;
    const frame = (t: number) => {
      raf = requestAnimationFrame(frame);
      if (!school) return;
      // Held still while scrolling; the next step starts fresh rather than jumping.
      if (scrolling) {
        last = 0;
        return;
      }
      if (last && t - last < frameMs - 2) return;
      step(school, last ? (t - last) / 1000 : 1 / 60);
      draw(ctx, school, sprite, dpr, beats);
      last = t;
    };
    const run = () => {
      const go = onScreen && document.visibilityState === 'visible';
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
    run();

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener('visibilitychange', run);
      window.clearTimeout(scrollTimer);
      window.removeEventListener('scroll', onScroll);
      host.removeEventListener('touchmove', onScroll);
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerleave', onLeave);
      host.removeEventListener('click', onTap);
    };
  }, []);

  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />;
}
