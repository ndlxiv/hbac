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
  /** A drifting school's groups (CALM): the points each swimmer keeps near, wandering slowly. */
  groups: Group[];
}

export interface Group {
  x: number;
  y: number;
  /** Where it wanders, rad; it turns a little at a time, never far from its course. */
  heading: number;
  /** Its course, left (π) or right (0): a dolphin seen from the side swims level. */
  base: number;
}

export const TUNING: {
  sepR: number; viewR: number; minSpeed: number; maxSpeed: number; sepW: number; aliW: number; cohW: number;
  edge: number; edgeW: number; avoidR: number; avoidW: number; curiousAfter: number; curiousR: number; orbitR: number;
  curiousW: number; burstR: number; burstV: number; wander: number; maxForce: number; maxTurn: number; drawTurn: number;
  faceMargin: number; roll: number; wanderDrift: number; vScale: number; startSpeed: number; startSpread: number;
  startLevel: number; sizeMin: number; sizeSpread: number; leadMin: number; leadSpread: number;
  kick: number; kickPerSpeed: number; surge: number;
  drift: number; groups: number; cruise: number; groupSpeed: number; neighbour: number; personal: number; groupPull: number; steer: number;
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
   * 1 swims the drifting way (stepDrift, after chimai.io's flock); 0 the boids above.
   * The drifting school's own numbers, per 60th of a second as chimai.io counts them:
   * groups, top speed (px), how fast a group's point wanders (px), how far a swimmer
   * sees its group (px), its personal space (px), and how hard its group's point pulls.
   */
  drift: 0,
  groups: 0,
  cruise: 0,
  groupSpeed: 0,
  neighbour: 0,
  personal: 0,
  groupPull: 0,
  /** chimai.io's steering strength (0.045 a frame), as a share: its birds whirl, a dolphin glides (02/10/2026, measured on a 390 px screen: at 1 it turned 1.37 rad/s, at 0.25 0.53, against yesterday's 0.93). */
  steer: 0,
};

export type Tuning = typeof TUNING;

/**
 * A phone's school (02/10/2026), swimming as chimai.io's flock does: no turning back
 * at the edges (a swimmer leaving one side comes back on the other, which is what kept
 * the 390 px screen from making every one turn and roll over every few seconds), each
 * keeping near its group's point as the points wander slowly, and steered only gently,
 * so the school glides. A dolphin is seen from the side, so it keeps mostly level and
 * rolls over slowly, only once clearly heading back. No tail beat (asked the same day).
 */
export const CALM: Tuning = {
  ...TUNING,
  minSpeed: 0,
  maxSpeed: 36,
  drawTurn: 2.5,
  faceMargin: 0.6,
  roll: 1.1,
  vScale: 0.45,
  startSpeed: 30,
  startSpread: 6,
  startLevel: 0.35,
  sizeMin: 18,
  sizeSpread: 8,
  leadMin: 30,
  leadSpread: 4,
  drift: 1,
  groups: 3,
  // chimai.io: 0.72 px a frame and its points 0.4; a little slower here.
  cruise: 0.6,
  groupSpeed: 0.3,
  neighbour: 70,
  personal: 34,
  groupPull: 0.5,
  steer: 0.25,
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
    });
  }
  const groups: Group[] = [];
  for (let g = 0; g < T.groups; g++) {
    const base = g % 2 === 0 ? 0 : Math.PI;
    groups.push({ x: w * (0.15 + rand() * 0.7), y: h * (0.15 + rand() * 0.7), heading: base, base });
  }
  return { w, h, dolphins, bubbles: [], pointer: null, time: 0, tuning: T, groups };
}

/** One step of the school, dt seconds (capped, so a tab back from sleep does not jump). */
export function step(s: School, dtIn: number, rand: Rand = Math.random): void {
  const dt = Math.min(Math.max(dtIn, 0), 0.05);
  if (dt === 0) return;
  if (s.tuning.drift) return stepDrift(s, dt, rand);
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
    const heading = from + Math.min(lim, Math.max(-lim, turn(Math.atan2(nvy, nvx), from)));
    const sp = Math.min(T.maxSpeed, Math.max(T.minSpeed, Math.hypot(nvx, nvy)));
    d.vx = Math.cos(heading) * sp;
    d.vy = Math.sin(heading) * sp;
    // A school that beats its tail: the beat quickens with speed, and each stroke
    // carries it on a little further than the glide between (surge 0: as it was).
    let push = 1;
    if (T.kick > 0) {
      d.phase += (T.kick + sp * T.kickPerSpeed) * dt;
      push = 1 + T.surge * Math.max(0, Math.sin(d.phase));
    }
    d.x += d.vx * push * dt;
    d.y += d.vy * push * dt;
    // Never out of the screen, whatever pushed it.
    if (d.x < 0) { d.x = 0; d.vx = Math.abs(d.vx); }
    if (d.x > s.w) { d.x = s.w; d.vx = -Math.abs(d.vx); }
    if (d.y < 0) { d.y = 0; d.vy = Math.abs(d.vy); }
    if (d.y > s.h) { d.y = s.h; d.vy = -Math.abs(d.vy); }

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

/** What is drawn: the heading eased in, and a roll only past the margin. */
function settle(d: Dolphin, T: Tuning, dt: number): void {
  const want = Math.atan2(d.vy, d.vx);
  const dl = T.drawTurn * dt;
  d.angle += Math.min(dl, Math.max(-dl, turn(want, d.angle)));
  const c = Math.cos(d.angle);
  if (c > T.faceMargin) d.face = 1;
  else if (c < -T.faceMargin) d.face = -1;
  const r = T.roll * 2 * dt;
  d.flip += Math.min(r, Math.max(-r, d.face - d.flip));
}

const clampLen = (x: number, y: number, max: number): [number, number] => {
  const l = Math.hypot(x, y);
  return l > max ? [(x / l) * max, (y / l) * max] : [x, y];
};

/**
 * A drifting school's step, after chimai.io's flock (its numbers per 60th of a second,
 * scaled by the time that passed): each swimmer matches its group's neighbours'
 * course, closes on them and keeps its personal space, all gently, and is drawn to its
 * group's point; its speed is only capped. A swimmer leaving an edge comes back on the
 * other side. Made for a dolphin seen from the side: each group's point drifts along its
 * own course, left or right, wandering only a little off it and coming back on the other
 * side too, and its pull fades as a swimmer nears it, so the school travels with its
 * group like a current instead of circling the point (circling had rolled every
 * dolphin over and back, 17 times a minute).
 */
export function stepDrift(s: School, dt: number, rand: Rand = Math.random): void {
  const T = s.tuning;
  const f = dt * 60;
  s.time += dt;
  const off = 0.45;
  for (const g of s.groups) {
    g.heading += (rand() - 0.5) * 0.06 * f;
    g.heading = g.base + Math.min(off, Math.max(-off, turn(g.heading, g.base)));
    g.x += Math.cos(g.heading) * T.groupSpeed * f;
    g.y += Math.sin(g.heading) * T.groupSpeed * f;
    if (g.x < -60) g.x = s.w + 60;
    else if (g.x > s.w + 60) g.x = -60;
    // Up and down it turns back off the top and the bottom.
    if (g.y < 60 || g.y > s.h - 60) {
      g.y = Math.min(s.h - 60, Math.max(60, g.y));
      g.heading = g.base - turn(g.heading, g.base);
    }
  }
  const ds = s.dolphins;
  const K = 0.045 * T.steer;
  const group = (i: number) => (s.groups.length ? i % s.groups.length : -1);
  const out = ds.map(() => [0, 0] as [number, number]);
  ds.forEach((d, i) => {
    // chimai.io's units: px per frame.
    const vx = d.vx / 60, vy = d.vy / 60;
    let n = 0, ax = 0, ay = 0, cx = 0, cy = 0, sn = 0, sx = 0, sy = 0;
    ds.forEach((o, j) => {
      if (j === i || group(j) !== group(i)) return;
      const dx = d.x - o.x, dy = d.y - o.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= 0 || dist >= T.neighbour) return;
      n++;
      ax += o.vx / 60; ay += o.vy / 60; cx += o.x; cy += o.y;
      if (dist < T.personal) { sx += dx / dist; sy += dy / dist; sn++; }
    });
    let px = 0, py = 0;
    if (n > 0) {
      const [a1, a2] = clampLen(ax / n - vx, ay / n - vy, K);
      px += a1; py += a2;
      const [c1, c2] = clampLen(cx / n - d.x, cy / n - d.y, 1);
      px += K * c1 * 0.4; py += K * c2 * 0.4;
    }
    if (sn > 0) {
      const [s1, s2] = clampLen(sx, sy, 1);
      px += K * s1 * 2.4; py += K * s2 * 2.4;
    }
    const g = s.groups[group(i)];
    if (g) {
      // The short way round the screen's width, and full strength only from 80 px away.
      let gx = g.x - d.x;
      if (gx > s.w / 2) gx -= s.w;
      else if (gx < -s.w / 2) gx += s.w;
      const [g1, g2] = clampLen(gx / 80, (g.y - d.y) / 80, 1);
      px += K * g1 * T.groupPull; py += K * g2 * T.groupPull;
    }
    // Kept off the top and the bottom by a soft push back in, never wrapped there: a
    // dolphin seen from the side is not to dive off the bottom and fall in from the top.
    const band = 50;
    if (d.y < band) py += K * 4 * (band - d.y) / band;
    else if (d.y > s.h - band) py -= K * 4 * (d.y - (s.h - band)) / band;
    out[i] = [px, py * T.vScale];
  });
  const cap = T.cruise;
  ds.forEach((d, i) => {
    const [px, py] = out[i]!;
    let [vx, vy] = clampLen(d.vx / 60 + px * f, d.vy / 60 + py * f, cap);
    // Never steeper than this: a dolphin seen from the side swims near level, and rolls
    // over only when it truly turns from left to right or back.
    const pitch = Math.tan(0.6);
    if (Math.abs(vy) > Math.abs(vx) * pitch) {
      const sp0 = Math.hypot(vx, vy);
      const sx = Math.abs(vx) > 1e-6 ? Math.sign(vx) : Math.cos(s.groups[group(i)]?.base ?? 0) >= 0 ? 1 : -1;
      vx = sx * sp0 * Math.cos(0.6);
      vy = Math.sign(vy) * sp0 * Math.sin(0.6);
    }
    // Always swimming on, never idling: at a near standstill the smallest push swung its
    // heading about (measured: 1.4 rad/s of turning), a fish treading water.
    const sp = Math.hypot(vx, vy);
    const floor = cap * 0.6;
    if (sp < floor) {
      const k = sp > 1e-6 ? floor / sp : 0;
      if (k) { vx *= k; vy *= k; }
      else { vx = Math.cos(d.angle) * floor; vy = Math.sin(d.angle) * floor; }
    }
    d.vx = vx * 60;
    d.vy = vy * 60;
    d.x += vx * f;
    d.y += vy * f;
    // Out of the left or the right, back in on the other side.
    const z = d.size * 0.6;
    if (d.x < -z) d.x = s.w + z;
    else if (d.x > s.w + z) d.x = -z;
    d.y = Math.min(s.h, Math.max(0, d.y));
    settle(d, T, dt);
  });
  for (const b of s.bubbles) {
    b.life -= dt;
    b.y += b.vy * dt;
  }
  s.bubbles = s.bubbles.filter((b) => b.life > 0);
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
  for (const g of s.groups) {
    g.x *= kx;
    g.y *= ky;
  }
  if (n < s.dolphins.length) s.dolphins.length = n;
  else if (n > s.dolphins.length) s.dolphins.push(...createSchool(n - s.dolphins.length, w, h, rand, s.tuning).dolphins);
}
