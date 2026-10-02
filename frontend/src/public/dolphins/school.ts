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
  /** The heading drawn, which follows the velocity at a turning rate. */
  angle: number;
  /** Which way up it swims: 1 heading right, -1 heading left (it changes only past a margin). */
  face: 1 | -1;
  /** Its roll between the two, -1…1, so turning round is a roll, not a flicker. */
  flip: number;
  /** Where its idle wander points; drifts slowly rather than jumping every frame. */
  wander: number;
  /** Which way it circles where a school circles: 1 clockwise, −1 the other way. */
  loop: 1 | -1;
  /** How fast the drawing turns, rad/s, eased (a phone's school): it never jerks round. */
  spin: number;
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
  /** How this school swims: TUNING on a computer, CALM on a phone. */
  tuning: Tuning;
}

export const TUNING: {
  sepR: number; viewR: number; minSpeed: number; maxSpeed: number; sepW: number; aliW: number; cohW: number;
  edge: number; edgeW: number; avoidR: number; avoidW: number; curiousAfter: number; curiousR: number; orbitR: number;
  curiousW: number; burstR: number; burstV: number; wander: number; maxForce: number; maxTurn: number; drawTurn: number;
  faceMargin: number; roll: number; wanderDrift: number; vScale: number; startSpeed: number; startSpread: number;
  startLevel: number; sizeMin: number; sizeSpread: number; leadMin: number; leadSpread: number;
  kick: number; kickPerSpeed: number; surge: number;
  curl: number;
} = {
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
  /** No single push stronger than this, px/s². */
  maxForce: 700,
  /** How fast a swimmer may turn, rad/s: it arcs round instead of reversing on the spot. */
  maxTurn: 3.2,
  /** How fast the drawing follows a sudden change (a scare), rad/s. */
  drawTurn: 9,
  /** Rolls over only once clearly heading the other way (cos of the heading). */
  faceMargin: 0.3,
  /** Roll speed, full turns per second. */
  roll: 3.5,
  /** How fast the idle wander drifts, rad/s at most. */
  wanderDrift: 5,
  /** Share of the up and down pushes kept (edges excepted): 1 swims every way. */
  vScale: 1,
  /** Starting speed, px/s: this much, plus up to the spread. */
  startSpeed: 50,
  startSpread: 30,
  /** Starting headings within this of level, rad; 0 means any way at all. */
  startLevel: 0,
  /** Length on screen, px: the many, and the one in eleven that leads. */
  sizeMin: 20,
  sizeSpread: 12,
  leadMin: 40,
  leadSpread: 6,
  /**
   * The tail's beat, rad/s, plus this much per px/s of speed: 0 keeps a computer's
   * school drawn as it was (one gentle sway on a shared clock).
   */
  kick: 0,
  kickPerSpeed: 0,
  /** How much each beat of the tail pushes it on: 0.2 is a fifth faster at the stroke. */
  surge: 0,
  /**
   * How fast a swimmer circles, rad/s, always the same way round, so its course is a run
   * of circles, as chimai.io's flock wheels: 0 leaves a computer's school as it was.
   */
  curl: 0,
};

export type Tuning = typeof TUNING;

/**
 * A phone's school (02/10/2026): boids still, slower and gentler than a computer's, and
 * each swimmer circling, as chimai.io's flock wheels round, always the same way round:
 * clockwise for one heading right at the top of its circle, so its arched body follows
 * the curve it swims (the logo's dolphin arches like a leap), the other way for one
 * heading left. It rolls over as its circle takes it from left to right or back. No tail
 * beat.
 */
export const CALM: Tuning = {
  ...TUNING,
  sepR: 30,
  viewR: 110,
  minSpeed: 18,
  maxSpeed: 40,
  aliW: 1.4,
  cohW: 0.3,
  edge: 34,
  edgeW: 3,
  wander: 8,
  maxForce: 200,
  maxTurn: 1.1,
  drawTurn: 1.6,
  faceMargin: 0.6,
  roll: 1.1,
  wanderDrift: 1.4,
  vScale: 0.45,
  startSpeed: 26,
  startSpread: 8,
  startLevel: 0.35,
  sizeMin: 18,
  sizeSpread: 8,
  leadMin: 30,
  leadSpread: 4,
  // About three body lengths round: a full circle in some fifteen seconds.
  curl: 0.42,
};

/** a − b, the short way round, in (−π, π]. */
function turn(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d <= -Math.PI) d += Math.PI * 2;
  return d;
}

type Rand = () => number;

/** How many swim in a first screen this wide; a phone's calm school is a smaller one. */
export function schoolSize(width: number, calm = false): number {
  if (calm) return width < 640 ? 12 : width < 1024 ? 20 : 30;
  return width < 640 ? 14 : width < 1024 ? 30 : 50;
}

export function createSchool(n: number, w: number, h: number, rand: Rand = Math.random, T: Tuning = TUNING): School {
  const dolphins: Dolphin[] = [];
  for (let i = 0; i < n; i++) {
    // Every eleventh one is larger and brighter: the eye has somewhere to rest.
    const lead = i % 11 === 0;
    // Any heading, or (a calm school) near level, left or right.
    const a = T.startLevel > 0 ? (rand() < 0.5 ? 0 : Math.PI) + (rand() - 0.5) * 2 * T.startLevel : rand() * Math.PI * 2;
    const s = T.startSpeed + rand() * T.startSpread;
    const face = Math.cos(a) < 0 ? -1 : 1;
    dolphins.push({
      x: 40 + rand() * Math.max(1, w - 80),
      y: 40 + rand() * Math.max(1, h - 80),
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      size: lead ? T.leadMin + rand() * T.leadSpread : T.sizeMin + rand() * T.sizeSpread,
      alpha: lead ? 0.85 : 0.32 + rand() * 0.25,
      phase: rand() * Math.PI * 2,
      angle: a,
      face,
      flip: face,
      wander: rand() * Math.PI * 2,
      // Half one way, half the other (no draw on the random source: a computer's school stays as it was).
      loop: face,
      spin: 0,
    });
  }
  return { w, h, dolphins, bubbles: [], pointer: null, time: 0, tuning: T };
}

/** One step of the school, dt seconds (capped, so a tab back from sleep does not jump). */
export function step(s: School, dtIn: number, rand: Rand = Math.random): void {
  const dt = Math.min(Math.max(dtIn, 0), 0.05);
  if (dt === 0) return;
  s.time += dt;
  const T = s.tuning;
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
    // A calm school keeps mostly level (vScale 1 leaves a computer's as it was).
    fy *= T.vScale;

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

    // A wander that drifts, so the heading does not shiver frame to frame.
    d.wander += (rand() - 0.5) * T.wanderDrift * dt;
    fx += Math.cos(d.wander) * T.wander;
    fy += Math.sin(d.wander) * T.wander * T.vScale;
    const f = Math.hypot(fx, fy);
    if (f > T.maxForce) {
      fx = (fx / f) * T.maxForce;
      fy = (fy / f) * T.maxForce;
    }
    ax[i] = fx;
    ay[i] = fy;
  });

  ds.forEach((d, i) => {
    // Turn at most maxTurn: a push against its course makes it arc round. Without
    // this the velocity shrank through zero and came back reversed in one frame.
    const from = Math.atan2(d.vy, d.vx);
    const nvx = d.vx + ax[i]! * dt, nvy = d.vy + ay[i]! * dt;
    const lim = T.maxTurn * dt;
    let heading = from + Math.min(lim, Math.max(-lim, turn(Math.atan2(nvy, nvx), from)));
    // Circling, always its own way round.
    if (T.curl > 0) heading += d.loop * T.curl * dt;
    const sp = Math.min(T.maxSpeed, Math.max(T.minSpeed, Math.hypot(nvx, nvy)));
    if (T.curl > 0) {
      // A phone's dolphin swims where its head points (02/10/2026): the rules say where
      // it wants to go, and it turns there with some weight, so it never slides sideways
      // and its head never jerks round.
      steerTo(d, Math.atan2(nvy, nvx), d.loop * T.curl, T, dt);
      d.vx = Math.cos(d.angle) * sp;
      d.vy = Math.sin(d.angle) * sp;
    } else {
      d.vx = Math.cos(heading) * sp;
      d.vy = Math.sin(heading) * sp;
    }
    // A school that beats its tail: the beat quickens with speed, and each stroke
    // carries it on a little further than the glide between (surge 0: as it was).
    let push = 1;
    if (T.kick > 0) {
      d.phase += (T.kick + sp * T.kickPerSpeed) * dt;
      push = 1 + T.surge * Math.max(0, Math.sin(d.phase));
    }
    d.x += d.vx * push * dt;
    d.y += d.vy * push * dt;
    // Never out of the screen, whatever pushed it. A computer's dolphin bounces back; a
    // phone's is only held in, the edge's pull turning it round with the same weight as
    // any turn, so it never points one way and swims another.
    if (T.curl > 0) {
      d.x = Math.min(Math.max(d.x, 0), s.w);
      d.y = Math.min(Math.max(d.y, 0), s.h);
    } else {
      if (d.x < 0) { d.x = 0; d.vx = Math.abs(d.vx); }
      if (d.x > s.w) { d.x = s.w; d.vx = -Math.abs(d.vx); }
      if (d.y < 0) { d.y = 0; d.vy = Math.abs(d.vy); }
      if (d.y > s.h) { d.y = s.h; d.vy = -Math.abs(d.vy); }
    }

    settle(d, T, dt);
  });

  if (p) p.still += dt;

  for (const b of s.bubbles) {
    b.life -= dt;
    b.y += b.vy * dt;
    b.x += Math.sin((b.max - b.life) * 7 + b.r) * 12 * dt;
  }
  s.bubbles = s.bubbles.filter((b) => b.life > 0);
}

/** How fast a phone's dolphin may speed up or slow down its turning, rad/s². */
const SPIN_EASE = 2.5;

/**
 * A phone's dolphin turning toward where it wants to swim, with some weight (02/10/2026,
 * "no jerking head"): its turn speeds up and slows down gradually, never snapping from
 * one way to the other between two frames.
 */
function steerTo(d: Dolphin, want: number, circling: number, T: Tuning, dt: number): void {
  // Toward where the rules push it, plus its own steady circling.
  const target = Math.min(T.drawTurn, Math.max(-T.drawTurn, turn(want, d.angle) * 2 + circling));
  const ds = SPIN_EASE * dt;
  d.spin += Math.min(ds, Math.max(-ds, target - d.spin));
  d.angle += d.spin * dt;
}

/** What is drawn: the heading eased in, and a roll only past the margin. */
function settle(d: Dolphin, T: Tuning, dt: number): void {
  // A phone's dolphin has turned already, in steerTo; a computer's drawing eases after its course.
  if (!(T.curl > 0)) {
    const want = Math.atan2(d.vy, d.vx);
    const dl = T.drawTurn * dt;
    d.angle += Math.min(dl, Math.max(-dl, turn(want, d.angle)));
  }
  const c = Math.cos(d.angle);
  if (c > T.faceMargin) d.face = 1;
  else if (c < -T.faceMargin) d.face = -1;
  const r = T.roll * 2 * dt;
  d.flip += Math.min(r, Math.max(-r, d.face - d.flip));
}

/** A press: the school startles away from it, and a few bubbles rise. */
export function burst(s: School, x: number, y: number, rand: Rand = Math.random): void {
  const T = s.tuning;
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

/**
 * The screen changed size: every swimmer keeps its place in proportion (02/10/2026:
 * clamping them had piled the whole school against the edge of a narrowed window,
 * and left it crowded in one corner when the window grew back), and the school
 * grows or shrinks to the number this width holds.
 */
export function resize(s: School, w: number, h: number, n = s.dolphins.length, rand: Rand = Math.random): void {
  const kx = s.w > 0 ? w / s.w : 1, ky = s.h > 0 ? h / s.h : 1;
  s.w = w;
  s.h = h;
  for (const d of s.dolphins) {
    d.x = Math.min(Math.max(d.x * kx, 0), w);
    d.y = Math.min(Math.max(d.y * ky, 0), h);
  }
  for (const b of s.bubbles) {
    b.x *= kx;
    b.y *= ky;
  }

  if (n < s.dolphins.length) s.dolphins.length = n;
  else if (n > s.dolphins.length) s.dolphins.push(...createSchool(n - s.dolphins.length, w, h, rand, s.tuning).dolphins);
}
