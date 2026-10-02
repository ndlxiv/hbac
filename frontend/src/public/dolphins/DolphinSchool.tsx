import { useEffect, useRef, useState } from 'react';
import { burst, CALM, createSchool, resize, schoolSize, step, TUNING, type School } from './school';
import { DOLPHIN_LENGTH, DOLPHIN_PATH, DOLPHIN_TILT } from './shape';

/** The drawn dolphin's length on its sprite, px (CSS); every swimmer is scaled from it. */
const SPRITE = 64;

/** Share of the logo dolphin's arc taken out of the drawing (02/10/2026: "a little straighter"). */
const STRAIGHTEN = 0.55;

/**
 * The dolphin drawn once, facing +x, in the club's light blues. The logo's dolphin
 * leaps in an arc; laid flat to swim, that arc read as a curled body. The drawing is
 * straightened part of the way: the middle line of its body is measured column by
 * column, its bow (the curve beyond a straight line) fitted, and each thin column
 * moved back toward the line by that share.
 */
function makeSprite(dpr: number): HTMLCanvasElement {
  const box = Math.ceil(SPRITE * 1.25);
  const size = Math.ceil(box * dpr);
  const raw = document.createElement('canvas');
  raw.width = raw.height = size;
  const g = raw.getContext('2d')!;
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

  // The body's middle line, column by column (device pixels).
  const px = g.getImageData(0, 0, size, size).data;
  const xs: number[] = [], ys: number[] = [];
  for (let x = 0; x < size; x++) {
    let sum = 0, weight = 0;
    for (let y = 0; y < size; y++) {
      const a = px[(y * size + x) * 4 + 3]!;
      sum += y * a;
      weight += a;
    }
    if (weight > 255 * 2 * dpr) {
      xs.push(x);
      ys.push(sum / weight);
    }
  }
  const out = document.createElement('canvas');
  out.width = out.height = size;
  const o = out.getContext('2d')!;
  if (xs.length < 3) {
    o.drawImage(raw, 0, 0);
    return out;
  }
  // Least squares y = a + b·x + c·x² over the body; the bow is the c·x² part, measured
  // from the straight line through the ends, so the dolphin keeps its length and place.
  const n = xs.length;
  const m = xs.reduce((q, x) => q + x, 0) / n;
  let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0, t0 = 0, t1 = 0, t2 = 0;
  xs.forEach((xv, i) => {
    const x = xv - m, y = ys[i]!;
    s0 += 1; s1 += x; s2 += x * x; s3 += x * x * x; s4 += x * x * x * x;
    t0 += y; t1 += x * y; t2 += x * x * y;
  });
  // Solve the 3×3 normal equations by Cramer's rule.
  const det3 = (a: number[]) => a[0]! * (a[4]! * a[8]! - a[5]! * a[7]!) - a[1]! * (a[3]! * a[8]! - a[5]! * a[6]!) + a[2]! * (a[3]! * a[7]! - a[4]! * a[6]!);
  const D = det3([s0, s1, s2, s1, s2, s3, s2, s3, s4]);
  const c = D ? det3([s0, s1, t0, s1, s2, t1, s2, s3, t2]) / D : 0;
  const x0 = xs[0]! - m, x1 = xs[n - 1]! - m;
  for (let x = 0; x < size; x++) {
    const xc = Math.min(Math.max(x - m, x0), x1);
    // The bow at this column, against the chord between the two ends.
    const bow = c * (xc - x0) * (xc - x1);
    o.drawImage(raw, x, 0, 1, size, x, -bow * STRAIGHTEN, 1, size);
  }
  return out;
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
const TOUCH = '(hover: none), (pointer: coarse)';

export default function DolphinSchool() {
  const ref = useRef<HTMLCanvasElement>(null);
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
    let beats: HTMLCanvasElement[] | null = null;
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
      if (calm && !beats) beats = makeBeatFrames(sprite, dpr);
      // A new school when the window crosses into a phone's width or back (its own
      // swimming); otherwise the same one, kept in proportion and sized to the width.
      if (!school || school.tuning !== tuning) school = createSchool(schoolSize(w, calm), w, h, Math.random, tuning);
      else resize(school, w, h, schoolSize(w, calm));
      if (still) {
        // A settled school, drawn once.
        for (let i = 0; i < 90; i++) step(school, 1 / 30);
        draw(ctx, school, sprite, dpr, calm ? beats : null);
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
      draw(ctx, school, sprite, dpr, school.tuning === CALM ? beats : null);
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
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerleave', onLeave);
      host.removeEventListener('click', onTap);
    };
  }, [touch]);

  // Top-anchored, its height set in fit() on phones (full height elsewhere).
  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-full w-full" />;
}
