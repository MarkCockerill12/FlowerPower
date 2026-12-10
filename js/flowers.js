// Procedural flower heads. Each head is drawn once into an offscreen "sprite"
// canvas (glow baked in) and then stamped/rotated every frame — cheap on mobile.

const TAU = Math.PI * 2;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

// Palette: p = [deep, mid, light] petal tones, c = [centre dark, centre light], g = glow
export const FLOWERS = {
  rose: {
    label: 'Rose',
    palettes: [
      { name: 'Crimson', p: ['#5c0618', '#b3112e', '#ff4a68'], c: ['#3a0410', '#7d0a22'], g: '#ff2d55' },
      { name: 'Blush', p: ['#8a2f55', '#e0709b', '#ffc2d6'], c: ['#5e1a39', '#a8456f'], g: '#ff8fb8' },
      { name: 'Ivory', p: ['#9c8f84', '#e8ded2', '#fffaf2'], c: ['#7c7066', '#c7bbae'], g: '#fff1dc' },
      { name: 'Neon Violet', p: ['#2b0a5e', '#7b2ff7', '#d3a6ff'], c: ['#1a0640', '#4d1aa8'], g: '#a855ff' },
    ],
  },
  tulip: {
    label: 'Tulip',
    palettes: [
      { name: 'Scarlet', p: ['#7a0d0d', '#e0262b', '#ff7a5c'], c: ['#3d0606', '#9e1a1a'], g: '#ff3b30' },
      { name: 'Candy', p: ['#a3245c', '#f45d9a', '#ffd1e4'], c: ['#6e1640', '#c23b75'], g: '#ff6fae' },
      { name: 'Snow', p: ['#a8a69a', '#efeee6', '#ffffff'], c: ['#7f7d70', '#c9c7ba'], g: '#f4f8ff' },
      { name: 'Purple Queen', p: ['#2d0b4e', '#6f2bb5', '#c79bff'], c: ['#1c0633', '#4a1c80'], g: '#9b5cff' },
    ],
  },
  sunflower: {
    label: 'Sunflower',
    palettes: [
      { name: 'Golden', p: ['#c46a00', '#ffb000', '#ffe066'], c: ['#1f0f05', '#5a3210'], g: '#ffb300' },
      { name: 'Lemon', p: ['#c9a800', '#ffe14d', '#fff7b8'], c: ['#2a1d08', '#6b4f1c'], g: '#fff176' },
      { name: 'Moonlight', p: ['#b59f6b', '#f3e7c4', '#fffbef'], c: ['#1c140c', '#4a3a26'], g: '#fff4d6' },
      { name: 'Velvet Queen', p: ['#5a0a0a', '#b3261e', '#f08a3c'], c: ['#140805', '#3d1a0c'], g: '#ff5a2a' },
    ],
  },
  daisy: {
    label: 'Daisy',
    palettes: [
      { name: 'Classic', p: ['#b9bfd1', '#f2f4fa', '#ffffff'], c: ['#d98e00', '#ffd23f'], g: '#e8f0ff' },
      { name: 'Pink', p: ['#c2457a', '#ff8ab8', '#ffd6e7'], c: ['#c27a00', '#ffcc33'], g: '#ff8ab8' },
      { name: 'Lilac', p: ['#7457b8', '#b59cf2', '#e9dfff'], c: ['#c98a00', '#ffd447'], g: '#b59cf2' },
      { name: 'Electric', p: ['#0b4fbf', '#2f9bff', '#a8e1ff'], c: ['#e08a00', '#ffe066'], g: '#3fb6ff' },
    ],
  },
  lily: {
    label: 'Lily',
    palettes: [
      { name: 'Stargazer', p: ['#b0124f', '#ef4a86', '#fff0f5'], c: ['#d8ff9a', '#fff7fb'], g: '#ff4f93', spots: '#7a0a32' },
      { name: 'Peach', p: ['#e0703a', '#ffab7a', '#ffe8d6'], c: ['#f7ffb0', '#fff6ee'], g: '#ffa26b', spots: '#b8502a' },
      { name: 'Casa Blanca', p: ['#c9cbb8', '#f6f6ee', '#ffffff'], c: ['#d6f5a0', '#ffffff'], g: '#f3ffe9' },
      { name: 'Tiger', p: ['#b33a00', '#ff6a00', '#ffb347'], c: ['#ffd25a', '#ffcf7a'], g: '#ff7a1a', spots: '#3d0d00' },
    ],
  },
};

export const TYPES = Object.keys(FLOWERS);
export const MIXED_THEMES = ['Classic', 'Pastel', 'Moonlight', 'Electric'];

// ---------- helpers ----------
function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function glow(ctx, r, color, strength = 0.38) {
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, hexA(color, strength));
  g.addColorStop(0.45, hexA(color, strength * 0.35));
  g.addColorStop(1, hexA(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fill();
}

function radial(ctx, r0, r1, stops) {
  const g = ctx.createRadialGradient(0, 0, r0, 0, 0, r1);
  stops.forEach(([o, c]) => g.addColorStop(o, c));
  return g;
}

// ---------- drawers (origin = flower centre, "up" = -y) ----------
function drawRose(ctx, r, pal, rnd) {
  glow(ctx, r * 1.45, pal.g);
  const layers = 5;
  for (let L = 0; L < layers; L++) {
    const R = r * (1 - L * 0.16);
    const n = L === 0 ? 6 : 5;
    const off = L * 0.73 + rnd() * 0.3;
    ctx.save();
    if (L > 0) {
      ctx.shadowColor = 'rgba(0,0,0,0.55)';
      ctx.shadowBlur = r * 0.12;
    }
    const fill = radial(ctx, R * 0.1, R, [
      [0, pal.c[0]],
      [0.55, pal.p[L > 2 ? 0 : 1]],
      [0.92, pal.p[L > 2 ? 1 : 2]],
      [1, pal.p[1]],
    ]);
    for (let k = 0; k < n; k++) {
      const a = off + (k * TAU) / n;
      const w = 0.58 + rnd() * 0.1;
      ctx.save();
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(R * 0.12, 0);
      ctx.bezierCurveTo(R * 0.35, -R * w * 1.25, R * 1.08, -R * w, R, 0);
      ctx.bezierCurveTo(R * 1.08, R * w, R * 0.35, R * w * 1.25, R * 0.12, 0);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = hexA(pal.p[0], 0.55);
      ctx.lineWidth = r * 0.018;
      ctx.stroke();
      // curled rim highlight
      ctx.beginPath();
      ctx.arc(R * 0.62, 0, R * 0.36, -0.9, 0.9);
      ctx.strokeStyle = hexA(pal.p[2], 0.35);
      ctx.lineWidth = r * 0.022;
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }
  // tight spiral bud in the middle
  ctx.fillStyle = radial(ctx, 0, r * 0.3, [[0, pal.c[0]], [1, pal.p[0]]]);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.3, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  for (let t = 0; t <= TAU * 2.6; t += 0.08) {
    const rr = r * 0.3 * (t / (TAU * 2.6));
    ctx.lineTo(Math.cos(t) * rr, Math.sin(t) * rr);
  }
  ctx.strokeStyle = hexA(pal.p[2], 0.55);
  ctx.lineWidth = r * 0.03;
  ctx.lineCap = 'round';
  ctx.stroke();
}

function drawTulip(ctx, r, pal) {
  const h = r * 1.55;
  const w = r * 1.05;
  ctx.save();
  ctx.translate(0, -h * 0.5);
  glow(ctx, r * 1.4, pal.g);
  ctx.restore();
  const vgrad = (a, b, c) => {
    const g = ctx.createLinearGradient(0, 0, 0, -h);
    g.addColorStop(0, a);
    g.addColorStop(0.55, b);
    g.addColorStop(1, c);
    return g;
  };
  // back petal
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-w * 0.8, -h * 0.12, -w * 0.5, -h * 0.85, 0, -h * 1.02);
  ctx.bezierCurveTo(w * 0.5, -h * 0.85, w * 0.8, -h * 0.12, 0, 0);
  ctx.fillStyle = vgrad(pal.c[0], pal.p[0], pal.p[1]);
  ctx.fill();
  // side petals
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(s * w * 0.78, -h * 0.02, s * w * 0.8, -h * 0.62, s * w * 0.56, -h * 0.97);
    ctx.bezierCurveTo(s * w * 0.3, -h * 0.72, s * w * 0.05, -h * 0.5, -s * w * 0.12, -h * 0.3);
    ctx.quadraticCurveTo(-s * w * 0.1, -h * 0.08, 0, 0);
    ctx.fillStyle = vgrad(pal.p[0], pal.p[1], pal.p[2]);
    ctx.fill();
    ctx.strokeStyle = hexA(pal.c[0], 0.45);
    ctx.lineWidth = r * 0.02;
    ctx.stroke();
  }
  // front petal
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = r * 0.12;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-w * 0.62, -h * 0.06, -w * 0.48, -h * 0.72, 0, -h * 0.9);
  ctx.bezierCurveTo(w * 0.48, -h * 0.72, w * 0.62, -h * 0.06, 0, 0);
  ctx.fillStyle = vgrad(pal.p[0], pal.p[1], pal.p[2]);
  ctx.fill();
  ctx.restore();
  // centre crease + sheen
  ctx.beginPath();
  ctx.moveTo(0, -h * 0.05);
  ctx.quadraticCurveTo(w * 0.04, -h * 0.45, 0, -h * 0.82);
  ctx.strokeStyle = hexA(pal.c[0], 0.35);
  ctx.lineWidth = r * 0.025;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(-w * 0.2, -h * 0.55, w * 0.06, h * 0.2, 0.15, 0, TAU);
  ctx.fillStyle = hexA('#ffffff', 0.16);
  ctx.fill();
}

function petalRing(ctx, n, r0, len, width, fill, rib, off, rnd) {
  for (let k = 0; k < n; k++) {
    const a = off + (k * TAU) / n + (rnd() - 0.5) * 0.06;
    const L = len * (0.9 + rnd() * 0.14);
    ctx.save();
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(r0, 0);
    ctx.bezierCurveTo(r0 + (L - r0) * 0.25, -width, r0 + (L - r0) * 0.8, -width * 1.05, L, 0);
    ctx.bezierCurveTo(r0 + (L - r0) * 0.8, width * 1.05, r0 + (L - r0) * 0.25, width, r0, 0);
    ctx.fillStyle = fill;
    ctx.fill();
    if (rib) {
      ctx.beginPath();
      ctx.moveTo(r0 * 1.05, 0);
      ctx.lineTo(L * 0.88, 0);
      ctx.strokeStyle = rib;
      ctx.lineWidth = width * 0.12;
      ctx.stroke();
    }
    ctx.restore();
  }
}

function seedDisc(ctx, cr, pal, count, dot) {
  ctx.fillStyle = radial(ctx, 0, cr, [[0, pal.c[1]], [0.75, pal.c[0]], [1, pal.c[0]]]);
  ctx.beginPath();
  ctx.arc(0, 0, cr, 0, TAU);
  ctx.fill();
  for (let k = 1; k < count; k++) {
    const f = Math.sqrt(k / count);
    const a = k * GOLDEN;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * cr * 0.94 * f, Math.sin(a) * cr * 0.94 * f, cr * dot * (0.5 + 0.6 * f), 0, TAU);
    ctx.fillStyle = k % 2 ? hexA(pal.c[1], 0.9) : hexA('#000000', 0.35);
    ctx.fill();
  }
}

function drawSunflower(ctx, r, pal, rnd) {
  glow(ctx, r * 1.5, pal.g, 0.42);
  const cr = r * 0.42;
  const mk = (a, b) => radial(ctx, cr * 0.8, r, [[0, a], [1, b]]);
  petalRing(ctx, 21, cr * 0.8, r * 0.98, r * 0.14, mk(pal.p[0], pal.p[1]), hexA(pal.p[0], 0.5), TAU / 42, rnd);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.4)';
  ctx.shadowBlur = r * 0.06;
  petalRing(ctx, 21, cr * 0.8, r * 0.88, r * 0.13, mk(pal.p[1], pal.p[2]), hexA(pal.p[0], 0.45), 0, rnd);
  ctx.restore();
  seedDisc(ctx, cr, pal, 260, 0.05);
  ctx.beginPath();
  ctx.arc(0, 0, cr, 0, TAU);
  ctx.strokeStyle = hexA(pal.p[0], 0.6);
  ctx.lineWidth = r * 0.03;
  ctx.stroke();
}

function drawDaisy(ctx, r, pal, rnd) {
  glow(ctx, r * 1.4, pal.g, 0.3);
  const cr = r * 0.24;
  const mk = (a, b) => radial(ctx, cr, r, [[0, a], [1, b]]);
  petalRing(ctx, 22, cr * 0.6, r * 0.95, r * 0.085, mk(pal.p[0], pal.p[1]), null, TAU / 44, rnd);
  petalRing(ctx, 22, cr * 0.6, r * 0.9, r * 0.08, mk(pal.p[1], pal.p[2]), hexA(pal.p[0], 0.35), 0, rnd);
  seedDisc(ctx, cr, pal, 90, 0.07);
}

function drawLily(ctx, r, pal) {
  glow(ctx, r * 1.45, pal.g, 0.36);
  const petal = (a, L, wd, layerFill) => {
    ctx.save();
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(L * 0.3, -wd, L * 0.72, -wd * 0.95, L, wd * 0.08);
    ctx.bezierCurveTo(L * 0.7, wd * 0.75, L * 0.3, wd * 0.9, 0, 0);
    ctx.fillStyle = layerFill;
    ctx.fill();
    ctx.strokeStyle = hexA(pal.p[0], 0.35);
    ctx.lineWidth = r * 0.015;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(L * 0.05, 0);
    ctx.quadraticCurveTo(L * 0.5, wd * 0.05, L * 0.9, wd * 0.05);
    ctx.strokeStyle = hexA(pal.c[1], 0.7);
    ctx.lineWidth = r * 0.025;
    ctx.stroke();
    if (pal.spots) {
      const sr = mulberry32(Math.round(a * 1000));
      ctx.fillStyle = hexA(pal.spots, 0.85);
      for (let i = 0; i < 9; i++) {
        const x = L * (0.15 + sr() * 0.45);
        const y = (sr() - 0.5) * wd * 0.9 * (1 - x / L);
        ctx.beginPath();
        ctx.arc(x, y, r * (0.012 + sr() * 0.018), 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  };
  const fill = radial(ctx, 0, r, [[0, pal.c[0]], [0.25, pal.p[0]], [0.7, pal.p[1]], [1, pal.p[2]]]);
  for (let k = 0; k < 3; k++) petal(-Math.PI / 2 + (k * TAU) / 3 + Math.PI / 3, r * 0.98, r * 0.36, fill);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = r * 0.1;
  for (let k = 0; k < 3; k++) petal(-Math.PI / 2 + (k * TAU) / 3, r * 1.0, r * 0.3, fill);
  ctx.restore();
  // stamens + pistil
  ctx.lineCap = 'round';
  for (let k = 0; k < 6; k++) {
    const a = (k * TAU) / 6 + 0.3;
    const L = r * 0.5;
    const ex = Math.cos(a) * L;
    const ey = Math.sin(a) * L;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(ex * 0.5 + ey * 0.15, ey * 0.5 - ex * 0.15, ex, ey);
    ctx.strokeStyle = hexA('#e8f5c8', 0.9);
    ctx.lineWidth = r * 0.02;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(ex, ey, r * 0.06, r * 0.025, a + Math.PI / 2, 0, TAU);
    ctx.fillStyle = pal.spots ? '#7a2a0a' : '#d08a20';
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.06, 0, TAU);
  ctx.fillStyle = '#b9e27a';
  ctx.fill();
}

const DRAWERS = { rose: drawRose, tulip: drawTulip, sunflower: drawSunflower, daisy: drawDaisy, lily: drawLily };

// Sprite box relative to radius r: [left, top, right, bottom]; anchor = (0,0)
const BOX = {
  rose: [-1.5, -1.5, 1.5, 1.5],
  tulip: [-1.45, -2.25, 1.45, 0.6],
  sunflower: [-1.55, -1.55, 1.55, 1.55],
  daisy: [-1.45, -1.45, 1.45, 1.45],
  lily: [-1.5, -1.5, 1.5, 1.5],
};

/** Draws a head into a new canvas. pxR = radius in device pixels. */
export function makeSprite(type, pal, pxR, seed) {
  const [l, t, rr, b] = BOX[type];
  const cv = document.createElement('canvas');
  cv.width = Math.max(2, Math.ceil((rr - l) * pxR));
  cv.height = Math.max(2, Math.ceil((b - t) * pxR));
  const ctx = cv.getContext('2d');
  ctx.translate(-l * pxR, -t * pxR);
  DRAWERS[type](ctx, pxR, pal, mulberry32(seed));
  return { canvas: cv, ax: -l * pxR, ay: -t * pxR };
}

export { hexA };
