// Bouquet layout + stem physics (verlet points, shape-matching spring toward a
// swaying rest pose, inextensible segments, head-to-head collisions, drag via FABRIK).

import { FLOWERS, TYPES, mulberry32 } from './flowers.js';

export const LOOP = 4; // seconds — one full sway cycle (also the GIF/video loop length)
export const SEGS = 9;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const W = (Math.PI * 2) / LOOP;

const easeOut = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

export function buildBouquet({ type, palette, count, seed }) {
  const rnd = mulberry32(seed);
  const rx = Math.min(430, 230 + count * 8.5);
  const ry = Math.min(300, 165 + count * 5.5);
  const cy = -650;
  const baseR = Math.min(150, Math.max(70, Math.sqrt((rx * ry) / count) * 1.32));
  const spin = rnd() * Math.PI * 2;
  const stems = [];
  for (let i = 0; i < count; i++) {
    const f = Math.sqrt((i + 0.5) / count);
    const ang = spin + i * GOLDEN;
    const hx = Math.cos(ang) * rx * f + (rnd() - 0.5) * 30;
    const hy = cy + Math.sin(ang) * ry * f + (rnd() - 0.5) * 30;
    const a = Math.atan2(hx, -hy);
    const len = Math.hypot(hx, hy);
    const ftype = type === 'mixed' ? TYPES[Math.floor(rnd() * TYPES.length)] : type;
    const sizeK = { daisy: 0.82, sunflower: 1.08, tulip: 0.9, rose: 0.95, lily: 1.02 }[ftype];
    const stubA = a * 0.4 + (rnd() - 0.5) * 0.08;
    const stubL = 210 + rnd() * 70;
    const knotX = (rnd() - 0.5) * 26;
    const leaves = [];
    const nl = 1 + (rnd() < 0.6 ? 1 : 0);
    for (let k = 0; k < nl; k++) {
      leaves.push({
        seg: 1 + Math.floor(rnd() * 4),
        side: (k % 2 ? -1 : 1) * (rnd() < 0.5 ? -1 : 1),
        len: 85 + rnd() * 60,
        ang: 0.55 + rnd() * 0.45,
        shade: rnd(),
      });
    }
    stems.push({
      type: ftype,
      pal: FLOWERS[ftype].palettes[palette],
      seed: Math.floor(rnd() * 1e9),
      a,
      bow: (a >= 0 ? 1 : -1) * (0.06 + rnd() * 0.12) - a * 0.18,
      segLen: len / SEGS,
      r: baseR * sizeK * (0.88 + rnd() * 0.24),
      phase: hx * 0.0024 + (rnd() - 0.5) * 0.35, // wave travels left -> right
      base: [
        { x: -Math.sin(stubA) * stubL + knotX * 0.3, y: Math.cos(stubA) * stubL },
        { x: knotX, y: 0 },
      ],
      leaves,
      z: hy + (rnd() - 0.5) * 60,
      grow: 1,
      delay: 0,
      pts: [],
      prev: [],
      sprite: null,
      spriteKey: '',
      kick: 0,
    });
  }
  stems.sort((p, q) => p.z - q.z);
  return { stems, seed };
}

function sway(stem, t, breeze) {
  return breeze * (0.085 * Math.sin(W * t - stem.phase) + 0.028 * Math.sin(2 * W * t - stem.phase * 1.7 + 1.3));
}

/** Rest pose (x,y list incl. 2 fixed base points) at time t, grown by g. */
export function restPose(stem, t, breeze, g = 1, out = []) {
  out.length = 0;
  out.push(stem.base[0], stem.base[1]);
  const s = sway(stem, t, breeze);
  const L = stem.segLen * g;
  let x = stem.base[1].x;
  let y = stem.base[1].y;
  for (let j = 0; j < SEGS; j++) {
    const f = (j + 0.5) / SEGS;
    const th = stem.a - stem.bow + 2 * stem.bow * f + s * Math.pow(f, 1.5);
    x += Math.sin(th) * L;
    y -= Math.cos(th) * L;
    out.push({ x, y });
  }
  return out;
}

export function resetStems(b, t, breeze, animateGrow) {
  b.growStart = t;
  b.stems.forEach((st, i) => {
    st.grow = animateGrow ? 0 : 1;
    st.delay = animateGrow ? (i / b.stems.length) * 0.9 + Math.random() * 0.15 : 0;
    const p = restPose(st, t, breeze, animateGrow ? 0.02 : 1);
    st.pts = p.map((q) => ({ x: q.x, y: q.y }));
    st.prev = p.map((q) => ({ x: q.x, y: q.y }));
  });
}

function solveLengths(st, L) {
  const p = st.pts;
  for (let j = 1; j < p.length - 1; j++) {
    const a = p[j];
    const c = p[j + 1];
    const dx = c.x - a.x;
    const dy = c.y - a.y;
    const d = Math.hypot(dx, dy) || 1e-6;
    c.x = a.x + (dx / d) * L;
    c.y = a.y + (dy / d) * L;
  }
}

function fabrik(st, tx, ty, L) {
  const p = st.pts;
  const n = p.length - 1;
  const root = p[1];
  const reach = L * SEGS * 0.995;
  let dx = tx - root.x;
  let dy = ty - root.y;
  const d = Math.hypot(dx, dy);
  if (d > reach) {
    tx = root.x + (dx / d) * reach;
    ty = root.y + (dy / d) * reach;
  }
  for (let it = 0; it < 3; it++) {
    p[n].x = tx;
    p[n].y = ty;
    for (let j = n - 1; j >= 2; j--) {
      dx = p[j].x - p[j + 1].x;
      dy = p[j].y - p[j + 1].y;
      const l = Math.hypot(dx, dy) || 1e-6;
      p[j].x = p[j + 1].x + (dx / l) * L;
      p[j].y = p[j + 1].y + (dy / l) * L;
    }
    solveLengths(st, L);
  }
}

const tmp = [];
/** Advance physics one fixed step. */
export function step(b, t, dt, breeze, input) {
  for (const st of b.stems) {
    if (st.grow < 1 && t > st.delay + b.growStart) st.grow = Math.min(1, st.grow + dt / 1.5);
    const g = Math.max(0.02, easeOut(st.grow));
    const L = st.segLen * g;
    const rest = restPose(st, t, breeze, g, tmp);
    const p = st.pts;
    const q = st.prev;
    const dragged = input.drag && input.drag.stem === st;
    for (let j = 2; j < p.length; j++) {
      const vx = (p[j].x - q[j].x) * 0.955;
      const vy = (p[j].y - q[j].y) * 0.955;
      q[j].x = p[j].x;
      q[j].y = p[j].y;
      p[j].x += vx;
      p[j].y += vy;
      if (!dragged) {
        const k = 0.045 + 0.02 * (1 - j / p.length);
        p[j].x += (rest[j].x - p[j].x) * k;
        p[j].y += (rest[j].y - p[j].y) * k;
      }
      if (input.brush) {
        const dx = p[j].x - input.brush.x;
        const dy = p[j].y - input.brush.y;
        const d2 = dx * dx + dy * dy;
        const R = 150;
        if (d2 < R * R) {
          const fall = 1 - Math.sqrt(d2) / R;
          p[j].x += input.brush.vx * 0.3 * fall * (j / p.length);
          p[j].y += input.brush.vy * 0.15 * fall * (j / p.length);
        }
      }
    }
    if (dragged) fabrik(st, input.drag.x, input.drag.y, L);
    else solveLengths(st, L);
  }
  collide(b);
}

function collide(b) {
  const s = b.stems;
  for (let i = 0; i < s.length; i++) {
    const a = s[i].pts[s[i].pts.length - 1];
    for (let j = i + 1; j < s.length; j++) {
      const c = s[j].pts[s[j].pts.length - 1];
      const min = (s[i].r + s[j].r) * 0.5 * Math.min(s[i].grow, s[j].grow);
      const dx = c.x - a.x;
      const dy = c.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < min * min && d2 > 1e-6) {
        const d = Math.sqrt(d2);
        const push = ((min - d) / d) * 0.12;
        a.x -= dx * push;
        a.y -= dy * push;
        c.x += dx * push;
        c.y += dy * push;
      }
    }
  }
}

/** Find the head under a world point (front-most first). */
export function pick(b, x, y) {
  for (let i = b.stems.length - 1; i >= 0; i--) {
    const st = b.stems[i];
    const tip = st.pts[st.pts.length - 1];
    const off = st.type === 'tulip' ? st.r * 0.7 : 0;
    const ang = headAngle(st.pts);
    const cx = tip.x + Math.sin(ang) * off;
    const cy = tip.y - Math.cos(ang) * off;
    if ((x - cx) ** 2 + (y - cy) ** 2 < (st.r * 1.05) ** 2) return st;
  }
  return null;
}

export function headAngle(p) {
  const a = p[p.length - 2];
  const c = p[p.length - 1];
  return Math.atan2(c.x - a.x, -(c.y - a.y));
}

export function headScale(st) {
  const g = Math.min(1, Math.max(0, (st.grow - 0.45) / 0.55));
  if (g >= 1) return 1;
  const c = 1.7;
  return 1 + (c + 1) * Math.pow(g - 1, 3) + c * Math.pow(g - 1, 2); // easeOutBack
}
