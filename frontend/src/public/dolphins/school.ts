/**
 * A school of dolphins (Plan AP): the rules only, no drawing, so they are
 * tested. Classic "boids" (keep apart, swim with the neighbours, drift to the
 * middle of the group) plus the visitor's pointer: the school parts around a
 * moving pointer, a few come to circle a pointer left still, and a press
 * scatters them with a few bubbles. Units are pixels and seconds.
 */

export interface Dolphin {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Length on screen, px. */
  size: number;
  alpha: number;
  /** Offset of its swimming beat. */
  phase: number;
}

export interface Bubble {
  x: number;
  y: number;
  r: number;
  vy: number;
  life: number;
  max: number;
}

export interface Pointer {
  x: number;
  y: number;
  /** Seconds since it last moved. */
  still: number;
}

export interface School {
  w: number;
  h: number;
  dolphins: Dolphin[];
  bubbles: Bubble[];
  pointer: Pointer | null;
  time: number;
}

export const TUNING = {
  /** Personal space and the distance it sees neighbours at. */
  sepR: 30,
  viewR: 85,
  minSpeed: 38,
  maxSpeed: 105,
  sepW: 5200,
  aliW: 1.1,
  cohW: 0.55,
  /** Starts turning back this far from an edge. */
  edge: 70,
  edgeW: 9,
  /** A moving pointer parts the school within this distance. */
  avoidR: 130,
  avoidW: 900,
  /** A pointer left still this long draws the curious ones to circle it. */
  curiousAfter: 2.2,
  curiousR: 300,
  orbitR: 80,
  curiousW: 2.4,
  burstR: 280,
  burstV: 340,
  wander: 26,
} as const;

type Rand = () => number;

/** How many swim in a first screen this wide. */
export function schoolSize(width: number): number {
  return width < 640 ? 22 : width < 1024 ? 34 : 50;
}

export function createSchool(n: number, w: number, h: number, rand: Rand = Math.random): School {
  const dolphins: Dolphin[] = [];
  for (let i = 0; i < n; i++) {
    // Every eleventh one is larger and brighter: the eye has somewhere to rest.
    const lead = i % 11 === 0;
    const a = rand() * Math.PI * 2;
    const s = 50 + rand() * 30;
    dolphins.push({
      x: 40 + rand() * Math.max(1, w - 80),
      y: 40 + rand() * Math.max(1, h - 80),
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      size: lead ? 40 + rand() * 6 : 20 + rand() * 12,
      alpha: lead ? 0.85 : 0.32 + rand() * 0.25,
      phase: rand() * Math.PI * 2,
    });
  }
  return { w, h, dolphins, bubbles: [], pointer: null, time: 0 };
}

/** One step of the school, dt seconds (capped, so a tab back from sleep does not jump). */
export function step(s: School, dtIn: number, rand: Rand = Math.random): void {
  const dt = Math.min(Math.max(dtIn, 0), 0.05);
  if (dt === 0) return;
  s.time += dt;
  const T = TUNING;
  const ds = s.dolphins;

  // Neighbours through a grid of viewR cells: each looks at nine cells, not the whole school.
  const cell = T.viewR;
  const cols = Math.max(1, Math.ceil(s.w / cell));
  const grid = new Map<number, number[]>();
  const key = (cx: number, cy: number) => cy * cols + cx;
  ds.forEach((d, i) => {
    const k = key(Math.floor(d.x / cell), Math.floor(d.y / cell));
    const list = grid.get(k);
    if (list) list.push(i);
    else grid.set(k, [i]);
  });

  const p = s.pointer;
  const curious = p !== null && p.still >= T.curiousAfter;
  const ax = new Float64Array(ds.length);
  const ay = new Float64Array(ds.length);

  ds.forEach((d, i) => {
    let n = 0, avx = 0, avy = 0, cx = 0, cy = 0, sx = 0, sy = 0;
    const gx = Math.floor(d.x / cell), gy = Math.floor(d.y / cell);
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const list = grid.get(key(gx + ox, gy + oy));
        if (!list) continue;
        for (const j of list) {
          if (j === i) continue;
          const o = ds[j]!;
          const dx = d.x - o.x, dy = d.y - o.y;
          const d2 = dx * dx + dy * dy;
          if (d2 > T.viewR * T.viewR) continue;
          n++;
          avx += o.vx; avy += o.vy; cx += o.x; cy += o.y;
          if (d2 < T.sepR * T.sepR && d2 > 0.01) {
            sx += dx / d2;
            sy += dy / d2;
          }
        }
      }
    }
    let fx = sx * T.sepW, fy = sy * T.sepW;
    if (n > 0) {
      fx += (avx / n - d.vx) * T.aliW + (cx / n - d.x) * T.cohW;
      fy += (avy / n - d.vy) * T.aliW + (cy / n - d.y) * T.cohW;
    }

    // Edges: turn back before reaching them, harder the closer.
    if (d.x < T.edge) fx += (T.edge - d.x) * T.edgeW;
    if (d.x > s.w - T.edge) fx -= (d.x - (s.w - T.edge)) * T.edgeW;
    if (d.y < T.edge) fy += (T.edge - d.y) * T.edgeW;
    if (d.y > s.h - T.edge) fy -= (d.y - (s.h - T.edge)) * T.edgeW;

    if (p) {
      const dx = d.x - p.x, dy = d.y - p.y;
      const dist = Math.hypot(dx, dy) || 0.01;
      if (!curious && dist < T.avoidR) {
        // Part around a moving pointer: strongest right at it, nothing at the rim.
        const k = (1 - dist / T.avoidR) ** 2 * T.avoidW;
        fx += (dx / dist) * k;
        fy += (dy / dist) * k;
      } else if (curious && dist < T.curiousR) {
        // Come to a point on a circle round the pointer and keep going round it.
        const tx = p.x + (dx / dist) * T.orbitR, ty = p.y + (dy / dist) * T.orbitR;
        fx += (tx - d.x) * T.curiousW + (-dy / dist) * 60;
        fy += (ty - d.y) * T.curiousW + (dx / dist) * 60;
      }
    }

    fx += (rand() - 0.5) * T.wander * 2;
    fy += (rand() - 0.5) * T.wander * 2;
    ax[i] = fx;
    ay[i] = fy;
  });

  ds.forEach((d, i) => {
    d.vx += ax[i]! * dt;
    d.vy += ay[i]! * dt;
    const sp = Math.hypot(d.vx, d.vy) || 0.01;
    const clamped = Math.min(T.maxSpeed, Math.max(T.minSpeed, sp));
    d.vx = (d.vx / sp) * clamped;
    d.vy = (d.vy / sp) * clamped;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    // Never out of the screen, whatever pushed it.
    if (d.x < 0) { d.x = 0; d.vx = Math.abs(d.vx); }
    if (d.x > s.w) { d.x = s.w; d.vx = -Math.abs(d.vx); }
    if (d.y < 0) { d.y = 0; d.vy = Math.abs(d.vy); }
    if (d.y > s.h) { d.y = s.h; d.vy = -Math.abs(d.vy); }
  });

  if (p) p.still += dt;

  for (const b of s.bubbles) {
    b.life -= dt;
    b.y += b.vy * dt;
    b.x += Math.sin((b.max - b.life) * 7 + b.r) * 12 * dt;
  }
  s.bubbles = s.bubbles.filter((b) => b.life > 0);
}

/** A press: the school startles away from it, and a few bubbles rise. */
export function burst(s: School, x: number, y: number, rand: Rand = Math.random): void {
  const T = TUNING;
  for (const d of s.dolphins) {
    const dx = d.x - x, dy = d.y - y;
    const dist = Math.hypot(dx, dy) || 0.01;
    if (dist > T.burstR) continue;
    const k = (1 - dist / T.burstR) * T.burstV;
    d.vx += (dx / dist) * k;
    d.vy += (dy / dist) * k;
  }
  if (s.pointer) s.pointer.still = 0;
  for (let i = 0; i < 9; i++) {
    const life = 0.9 + rand() * 0.9;
    s.bubbles.push({ x: x + (rand() - 0.5) * 40, y: y + (rand() - 0.5) * 20, r: 2 + rand() * 4, vy: -(40 + rand() * 60), life, max: life });
  }
  if (s.bubbles.length > 60) s.bubbles.splice(0, s.bubbles.length - 60);
}

/** The screen changed size: the school stays, pulled back inside. */
export function resize(s: School, w: number, h: number): void {
  s.w = w;
  s.h = h;
  for (const d of s.dolphins) {
    d.x = Math.min(Math.max(d.x, 0), w);
    d.y = Math.min(Math.max(d.y, 0), h);
  }
}
