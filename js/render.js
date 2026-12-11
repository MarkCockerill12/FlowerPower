// Scene renderer shared by the live view and every export (PNG / GIF / video).

import { makeSprite, hexA, mulberry32 } from './flowers.js';
import { headAngle, headScale, LOOP } from './bouquet.js';

const TAU = Math.PI * 2;
const WORLD = { w: 1320, h: 1560, cy: -410 };

/** World -> pixel transform that fits the bouquet into a w×h box (minus padding). */
export function fit(w, h, pad = { top: 0, bottom: 0 }, zoom = 1) {
  const ah = Math.max(1, h - pad.top - pad.bottom);
  const s = Math.min(w / WORLD.w, ah / WORLD.h) * zoom;
  return { s, tx: w / 2, ty: pad.top + ah / 2 - WORLD.cy * s };
}

// ---------- background ----------
const flies = (() => {
  const r = mulberry32(7);
  return Array.from({ length: 30 }, () => ({
    x: r(), y: r(), ax: 0.01 + r() * 0.03, ay: 0.01 + r() * 0.025,
    k: 1 + Math.floor(r() * 2), ph: r() * TAU, tw: r() * TAU, size: 0.6 + r() * 1.4,
  }));
})();

function background(ctx, w, h, accent, t, showFlies = true) {
  ctx.fillStyle = '#060509';
  ctx.fillRect(0, 0, w, h);
  const m = Math.max(w, h);
  let g = ctx.createRadialGradient(w / 2, h * 0.42, 0, w / 2, h * 0.42, m * 0.65);
  g.addColorStop(0, hexA(accent, 0.1));
  g.addColorStop(0.5, hexA(accent, 0.04));
  g.addColorStop(1, hexA(accent, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // fireflies / pollen — periodic in LOOP so exports loop seamlessly
  const u = Math.min(w, h);
  const ph = (t / LOOP) * TAU;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const f of showFlies ? flies : []) {
    const x = (f.x + Math.sin(ph * f.k + f.ph) * f.ax) * w;
    const y = (f.y + Math.cos(ph + f.ph) * f.ay) * h;
    const a = 0.15 + 0.45 * (0.5 + 0.5 * Math.sin(ph * f.k + f.tw));
    const r = u * 0.0042 * f.size;
    g = ctx.createRadialGradient(x, y, 0, x, y, r * 3);
    g.addColorStop(0, `rgba(255,240,200,${a})`);
    g.addColorStop(0.3, hexA(accent, a * 0.35));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r * 3, y - r * 3, r * 6, r * 6);
  }
  ctx.restore();
  // vignette
  g = ctx.createRadialGradient(w / 2, h / 2, m * 0.3, w / 2, h / 2, m * 0.78);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.6)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

// ---------- stems / leaves ----------
function stemPath(ctx, p) {
  ctx.beginPath();
  ctx.moveTo(p[0].x, p[0].y);
  for (let i = 1; i < p.length - 1; i++) {
    ctx.quadraticCurveTo(p[i].x, p[i].y, (p[i].x + p[i + 1].x) / 2, (p[i].y + p[i + 1].y) / 2);
  }
  ctx.lineTo(p[p.length - 1].x, p[p.length - 1].y);
}

function leaf(ctx, x, y, ang, len, shade) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  const wd = len * 0.3;
  const g = ctx.createLinearGradient(0, -wd, 0, wd);
  const dark = shade > 0.5 ? '#173d22' : '#1d4a2a';
  g.addColorStop(0, '#4f9a5a');
  g.addColorStop(0.5, '#2f6e3b');
  g.addColorStop(1, dark);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(len * 0.25, -wd * 1.1, len * 0.7, -wd * 0.9, len, 0);
  ctx.bezierCurveTo(len * 0.7, wd * 0.7, len * 0.25, wd * 0.9, 0, 0);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(len * 0.03, 0);
  ctx.quadraticCurveTo(len * 0.5, -wd * 0.08, len * 0.92, 0);
  ctx.strokeStyle = 'rgba(160,220,150,0.35)';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.restore();
}

function drawStems(ctx, stems) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const st of stems) {
    const p = st.pts;
    stemPath(ctx, p);
    ctx.strokeStyle = '#1f5130';
    ctx.lineWidth = 9;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(120,190,110,0.35)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    const g = Math.min(1, st.grow * 1.4);
    for (const lf of st.leaves) {
      const a = p[lf.seg + 1];
      const b = p[lf.seg + 2];
      const dir = Math.atan2(b.y - a.y, b.x - a.x);
      leaf(ctx, (a.x + b.x) / 2, (a.y + b.y) / 2, dir + lf.side * lf.ang, lf.len * g, lf.shade);
    }
  }
}

function ribbon(ctx, color) {
  ctx.save();
  ctx.translate(0, 30);
  const satin = ctx.createLinearGradient(0, -40, 0, 40);
  satin.addColorStop(0, hexA(color, 1));
  satin.addColorStop(0.5, '#ffffff');
  satin.addColorStop(1, hexA(color, 1));
  ctx.globalAlpha = 0.92;
  // tails
  ctx.fillStyle = hexA(color, 0.85);
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(s * 6, 10);
    ctx.bezierCurveTo(s * 40, 70, s * 20, 130, s * 60, 190);
    ctx.lineTo(s * 72, 172);
    ctx.lineTo(s * 84, 196);
    ctx.bezierCurveTo(s * 50, 130, s * 60, 70, s * 18, 6);
    ctx.fill();
  }
  // loops
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(s * 50, -70, s * 120, -40, s * 95, 8);
    ctx.bezierCurveTo(s * 80, 40, s * 30, 25, 0, 0);
    ctx.fillStyle = satin;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  // wrap band + knot
  ctx.fillStyle = satin;
  ctx.beginPath();
  ctx.roundRect(-46, -16, 92, 30, 10);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, -1, 17, 20, 0, 0, TAU);
  ctx.fillStyle = hexA(color, 1);
  ctx.fill();
  ctx.restore();
}

// ---------- heads ----------
function sprite(st, pxR, cache) {
  const key = `${st.type}|${st.pal.name}|${st.seed}|${Math.round(pxR)}`;
  if (cache) {
    if (!cache.has(key)) cache.set(key, makeSprite(st.type, st.pal, pxR, st.seed));
    return cache.get(key);
  }
  if (st.spriteKey !== key) {
    st.sprite = makeSprite(st.type, st.pal, pxR, st.seed);
    st.spriteKey = key;
  }
  return st.sprite;
}

function drawHeads(ctx, stems, s, cache) {
  for (const st of stems) {
    const hs = headScale(st);
    if (hs <= 0.01) continue;
    const p = st.pts;
    const tip = p[p.length - 1];
    const sp = sprite(st, st.r * s, cache);
    ctx.save();
    ctx.translate(tip.x, tip.y);
    ctx.rotate(headAngle(p) * (st.type === 'tulip' ? 1 : 0.7) + (st.kick || 0));
    ctx.scale(hs / s, hs / s);
    ctx.drawImage(sp.canvas, -sp.ax, -sp.ay);
    ctx.restore();
  }
}

function drawPetals(ctx, petals) {
  for (const pt of petals) {
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(pt.rot);
    ctx.scale(1, Math.abs(Math.cos(pt.flip)) * 0.8 + 0.2);
    ctx.globalAlpha = Math.min(1, pt.life);
    ctx.fillStyle = pt.col;
    ctx.beginPath();
    ctx.ellipse(0, 0, pt.size, pt.size * 0.55, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

/**
 * Draw a full frame. ctx is in device pixels.
 * scene = { stems, petals, accent, ribbon, t, noFlies? }
 */
export function renderScene(ctx, w, h, scene, view, cache) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  background(ctx, w, h, scene.accent, scene.t, !scene.noFlies);
  ctx.setTransform(view.s, 0, 0, view.s, view.tx, view.ty);
  drawStems(ctx, scene.stems);
  ribbon(ctx, scene.ribbon);
  drawHeads(ctx, scene.stems, view.s, cache);
  if (scene.petals) drawPetals(ctx, scene.petals);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
