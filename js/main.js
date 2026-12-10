import { FLOWERS, TYPES, MIXED_THEMES } from './flowers.js';
import { buildBouquet, resetStems, step, pick, headAngle } from './bouquet.js';
import { renderScene, fit } from './render.js';
import { initExport } from './ui-export.js';

const RIBBONS = ['#d9b36c', '#f2a7bf', '#c7cfe0', '#8e6bff'];
const DT = 1 / 60;

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
const $ = (id) => document.getElementById(id);

const state = {
  type: 'mixed',
  palette: 0,
  count: 13,
  breeze: 1,
  seed: (Math.random() * 1e9) | 0,
  time: 0,
  bouquet: null,
  accent: '#ff8fb8',
  ribbon: RIBBONS[0],
  petals: [],
};

let dpr = 1;
let view = { s: 1, tx: 0, ty: 0 };
const input = { drag: null, brush: null };

// ---------- bouquet lifecycle ----------
function rebuild(animate) {
  state.bouquet = buildBouquet(state);
  resetStems(state.bouquet, state.time, state.breeze, animate);
  const pal = state.type === 'mixed' ? null : FLOWERS[state.type].palettes[state.palette];
  state.accent = pal ? pal.g : ['#ff9a6b', '#ff9cc4', '#cfd9ff', '#9b6bff'][state.palette];
  state.ribbon = RIBBONS[state.palette];
  document.documentElement.style.setProperty('--accent', state.accent);
}

// ---------- controls ----------
function renderTypeChips() {
  const host = $('types');
  host.innerHTML = '';
  for (const t of ['mixed', ...TYPES]) {
    const b = document.createElement('button');
    b.className = 'chip';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(t === state.type));
    const dotCol = t === 'mixed' ? 'conic-gradient(#ff4a68,#ffb000,#fff,#ef4a86,#7b2ff7,#ff4a68)' : FLOWERS[t].palettes[0].p[1];
    b.innerHTML = `<span class="dot" style="background:${dotCol}"></span>${t === 'mixed' ? 'Bouquet' : FLOWERS[t].label}`;
    b.onclick = () => {
      if (state.type === t) return;
      state.type = t;
      renderTypeChips();
      renderSwatches();
      rebuild(true);
    };
    host.appendChild(b);
  }
}

function renderSwatches() {
  const host = $('palettes');
  host.innerHTML = '';
  const names = state.type === 'mixed' ? MIXED_THEMES : FLOWERS[state.type].palettes.map((p) => p.name);
  names.forEach((name, i) => {
    const b = document.createElement('button');
    b.className = 'swatch';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-label', name);
    b.setAttribute('aria-checked', String(i === state.palette));
    const cols = state.type === 'mixed' ? TYPES.slice(0, 3).map((t) => FLOWERS[t].palettes[i].p[1]) : FLOWERS[state.type].palettes[i].p;
    b.style.background = `linear-gradient(135deg, ${cols[2]}, ${cols[1]} 50%, ${cols[0]})`;
    b.onclick = () => {
      state.palette = i;
      renderSwatches();
      rebuild(false);
    };
    host.appendChild(b);
  });
  $('palette-name').textContent = names[state.palette];
}

$('count').addEventListener('input', (e) => {
  state.count = +e.target.value;
  $('count-out').textContent = state.count;
  rebuild(false);
});
$('breeze').addEventListener('input', (e) => {
  state.breeze = +e.target.value;
  $('breeze-out').textContent = state.breeze.toFixed(1);
});
$('btn-shuffle').onclick = () => {
  state.seed = (Math.random() * 1e9) | 0;
  rebuild(true);
};
$('btn-hide').onclick = () => {
  document.body.classList.add('clean');
  resize();
};
$('btn-show').onclick = () => {
  document.body.classList.remove('clean');
  resize();
};

// ---------- sizing ----------
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(window.innerWidth * dpr);
  const h = Math.round(window.innerHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const clean = document.body.classList.contains('clean');
  const panelH = clean ? 0 : $('panel').getBoundingClientRect().height + 20;
  view = fit(w, h, { top: (clean ? 10 : 64) * dpr, bottom: panelH * dpr }, 1);
}
window.addEventListener('resize', resize);
new ResizeObserver(resize).observe($('panel'));

// ---------- pointer interaction ----------
const toWorld = (e) => ({ x: (e.clientX * dpr - view.tx) / view.s, y: (e.clientY * dpr - view.ty) / view.s });
let last = null;
let down = null;

canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  const w = toWorld(e);
  const st = pick(state.bouquet, w.x, w.y);
  down = { x: e.clientX, y: e.clientY, t: performance.now(), stem: st, w };
  if (st) {
    const tip = st.pts[st.pts.length - 1];
    input.drag = { stem: st, x: tip.x, y: tip.y, ox: tip.x - w.x, oy: tip.y - w.y };
    canvas.classList.add('grabbing');
  }
  last = w;
  hideHint();
});

canvas.addEventListener('pointermove', (e) => {
  const w = toWorld(e);
  if (input.drag) {
    input.drag.x = w.x + input.drag.ox;
    input.drag.y = w.y + input.drag.oy;
  } else if (last && (down || e.pointerType === 'mouse')) {
    input.brush = { x: w.x, y: w.y, vx: w.x - last.x, vy: w.y - last.y };
  }
  last = w;
});

function endPointer(e) {
  if (down) {
    const quick = performance.now() - down.t < 280 && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 10;
    if (quick && down.stem) shake(down.stem);
    else if (quick) gust(down.w);
  }
  input.drag = null;
  down = null;
  if (e.pointerType !== 'mouse') last = null;
  canvas.classList.remove('grabbing');
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('pointerleave', () => (last = null));

function shake(st) {
  st.kickV = (Math.random() < 0.5 ? -1 : 1) * 0.22;
  const tip = st.pts[st.pts.length - 1];
  const a = headAngle(st.pts);
  const cx = tip.x + (st.type === 'tulip' ? Math.sin(a) * st.r * 0.7 : 0);
  const cy = tip.y - (st.type === 'tulip' ? Math.cos(a) * st.r * 0.7 : 0);
  const n = 5 + Math.floor(Math.random() * 5);
  for (let i = 0; i < n; i++) {
    const ang = Math.random() * Math.PI * 2;
    const sp = 2 + Math.random() * 4;
    state.petals.push({
      x: cx + Math.cos(ang) * st.r * 0.5,
      y: cy + Math.sin(ang) * st.r * 0.5,
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp - 2,
      rot: ang,
      vr: (Math.random() - 0.5) * 0.2,
      flip: Math.random() * 6,
      life: 4 + Math.random() * 2,
      size: st.r * (st.type === 'daisy' ? 0.22 : 0.3) * (0.7 + Math.random() * 0.5),
      col: st.pal.p[1 + Math.floor(Math.random() * 2)],
    });
  }
  if (state.petals.length > 160) state.petals.splice(0, state.petals.length - 160);
}

function gust(at) {
  for (const st of state.bouquet.stems) {
    const tip = st.pts[st.pts.length - 1];
    const dx = tip.x - at.x;
    const dy = tip.y - at.y;
    const d = Math.hypot(dx, dy) || 1;
    const f = 26 * Math.max(0, 1 - d / 900);
    for (let j = 2; j < st.pts.length; j++) {
      const k = (j / st.pts.length) * f;
      st.prev[j].x -= (dx / d) * k;
      st.prev[j].y -= (dy / d) * k * 0.4;
    }
  }
}

let hintTimer = setTimeout(hideHint, 6000);
function hideHint() {
  clearTimeout(hintTimer);
  $('hint').classList.add('gone');
}

// ---------- main loop ----------
function updatePetals() {
  const wind = Math.sin(state.time * 0.9) * 0.04 * state.breeze;
  for (const p of state.petals) {
    p.vy += 0.09;
    p.vx += wind;
    p.vx *= 0.985;
    p.vy *= 0.97;
    p.x += p.vx + Math.sin(p.flip) * 0.6;
    p.y += p.vy;
    p.rot += p.vr;
    p.flip += 0.08;
    p.life -= DT;
  }
  state.petals = state.petals.filter((p) => p.life > 0 && p.y < 900);
}

function updateKicks() {
  for (const st of state.bouquet.stems) {
    if (!st.kickV && !st.kick) continue;
    st.kickV = (st.kickV || 0) * 0.9 - st.kick * 0.08;
    st.kick += st.kickV;
    if (Math.abs(st.kick) < 1e-4 && Math.abs(st.kickV) < 1e-4) st.kick = st.kickV = 0;
  }
}

let acc = 0;
let prevT = performance.now();
function frame(now) {
  acc += Math.min(0.1, (now - prevT) / 1000);
  prevT = now;
  while (acc >= DT) {
    state.time += DT;
    step(state.bouquet, state.time, DT, state.breeze, input);
    input.brush = null;
    updatePetals();
    updateKicks();
    acc -= DT;
  }
  renderScene(ctx, canvas.width, canvas.height, {
    stems: state.bouquet.stems,
    petals: state.petals,
    accent: state.accent,
    ribbon: state.ribbon,
    t: state.time,
  }, view);
  requestAnimationFrame(frame);
}

// ---------- boot ----------
renderTypeChips();
renderSwatches();
rebuild(true);
resize();
initExport(state);
requestAnimationFrame(frame);
