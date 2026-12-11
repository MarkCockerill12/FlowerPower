// Exports: still PNG (current pose), looping GIF and looping video (pre-rendered sway).

import { GIFEncoder, quantize, applyPalette } from './vendor/gifenc.js';
import { renderScene, fit } from './render.js';
import { restPose, LOOP } from './bouquet.js';

export const SIZES = {
  png: {
    phone: [1290, 2796],
    desktop: [3840, 2160],
    square: [2048, 2048],
  },
  gif: {
    phone: [450, 976],
    desktop: [960, 540],
    square: [640, 640],
  },
  video: {
    phone: [1080, 2340],
    desktop: [1920, 1080],
    square: [1080, 1080],
  },
};

export function sizeFor(format, preset) {
  if (preset === 'screen') {
    const dpr = Math.min(window.devicePixelRatio || 1, format === 'png' ? 3 : 1);
    let w = Math.round(window.innerWidth * dpr);
    let h = Math.round(window.innerHeight * dpr);
    const cap = format === 'gif' ? 960 : format === 'video' ? 1920 : 4096;
    const k = Math.min(1, cap / Math.max(w, h));
    return [Math.round(w * k) & ~1, Math.round(h * k) & ~1];
  }
  return SIZES[format][preset];
}

function canvasOf(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

// Tall (phone) canvases are width-bound, so zoom in a little to fill the wallpaper.
const viewFor = (w, h) => fit(w, h, { top: h * 0.04, bottom: h * 0.03 }, h / w > 1.3 ? 1.14 : 0.96);

// Exports are small and silent, so sway is boosted (and floored) to read clearly.
// Still periodic in LOOP, so the loop stays seamless.
const exportBreeze = (state) => Math.max(state.breeze, 1) * 2.2;

/** Kinematic (physics-free) pose of the bouquet at time t — loops perfectly over LOOP. */
function loopScene(state, t) {
  return {
    t,
    accent: state.accent,
    ribbon: state.ribbon,
    petals: null,
    stems: state.bouquet.stems.map((st) => ({ ...st, pts: restPose(st, t, exportBreeze(state), 1), grow: 1, kick: 0 })),
  };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

export async function exportPNG(state, w, h) {
  const cv = canvasOf(w, h);
  const ctx = cv.getContext('2d');
  const scene = {
    t: state.time,
    accent: state.accent,
    ribbon: state.ribbon,
    petals: null,
    stems: state.bouquet.stems.map((st) => ({ ...st, grow: 1 })),
  };
  renderScene(ctx, w, h, scene, viewFor(w, h), new Map());
  return new Promise((res) => cv.toBlob(res, 'image/png'));
}

export async function exportGIF(state, w, h, onProgress) {
  const fps = 20;
  const frames = LOOP * fps;
  const cv = canvasOf(w, h);
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  const view = viewFor(w, h);
  const cache = new Map();
  const grab = (i) => {
    renderScene(ctx, w, h, loopScene(state, (i / frames) * LOOP), view, cache);
    return ctx.getImageData(0, 0, w, h).data;
  };
  // One global palette -> no colour flicker between frames. The dark background gradient needs
  // its own reserved shades (64) or it snaps between a few flower-dominated entries as glows move.
  const join = (arr) => {
    const out = new Uint8ClampedArray(arr.reduce((n, d) => n + d.length, 0));
    let o = 0;
    for (const d of arr) {
      out.set(d, o);
      o += d.length;
    }
    return out;
  };
  const fgSamples = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => grab(Math.floor((k / 8) * frames)));
  // Static backdrop (gradient + vignette, no fireflies/flowers), averaged over a few renders so
  // renderer noise (dithering on some mobile browsers) does not get baked into the reference.
  const bgSum = new Float32Array(w * h * 4);
  const BG_RUNS = 4;
  for (let k = 0; k < BG_RUNS; k++) {
    renderScene(ctx, w, h, { ...loopScene(state, 0), stems: [], noFlies: true }, view, cache);
    const d = ctx.getImageData(0, 0, w, h).data;
    for (let q = 0; q < d.length; q++) bgSum[q] += d[q];
  }
  const bgData = new Uint8ClampedArray(bgSum.length);
  for (let q = 0; q < bgSum.length; q++) bgData[q] = Math.round(bgSum[q] / BG_RUNS);
  const bgSamples = [bgData];
  for (let k = 0; k < 4; k++) {
    renderScene(ctx, w, h, { ...loopScene(state, (k / 4) * LOOP), stems: [] }, view, cache);
    bgSamples.push(ctx.getImageData(0, 0, w, h).data);
  }
  const palette = [
    ...quantize(join(bgSamples), 64, { format: 'rgb565' }),
    ...quantize(join(fgSamples), 192, { format: 'rgb565' }),
  ];
  const pr = palette.map((c) => c[0]);
  const pg = palette.map((c) => c[1]);
  const pb = palette.map((c) => c[2]);
  // Backdrop indices with a fixed 4x4 Bayer dither: smooth glow instead of hard rings, and
  // because it is computed once it cannot shimmer between frames.
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const ditherOff = new Float32Array(w * h);
  for (let y = 0, p = 0; y < h; y++) for (let x = 0; x < w; x++, p++) ditherOff[p] = (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.47) * 8;
  const dither = (src, dst) => {
    for (let p = 0, q = 0; p < ditherOff.length; p++, q += 4) {
      dst[q] = src[q] + ditherOff[p];
      dst[q + 1] = src[q + 1] + ditherOff[p];
      dst[q + 2] = src[q + 2] + ditherOff[p];
      dst[q + 3] = 255;
    }
    return dst;
  };
  const dithered = dither(bgData, new Uint8ClampedArray(bgData.length));
  const bgIdx = applyPalette(dithered, palette, 'rgb565');
  // LOCK: pixels within render noise of the backdrop reuse its exact index every frame, so the
  // background is byte-identical across the loop.
  // MARGIN: elsewhere a pixel keeps last frame's index unless the new nearest entry is clearly
  // closer (by MARGIN in RGB distance) — noise can't flip it, real motion still does.
  const LOCK = 8; // max per-channel difference
  const MARGIN = 7;
  let prevIdx = null;
  const frameBuf = new Uint8ClampedArray(w * h * 4);
  const gif = GIFEncoder();
  // i = -1 renders the last frame first (not written) to seed prevIdx -> the loop seam matches.
  for (let i = -1; i < frames; i++) {
    const data = grab((i + frames) % frames);
    const dd = dither(data, frameBuf);
    const index = applyPalette(dd, palette, 'rgb565');
    for (let p = 0, q = 0; p < index.length; p++, q += 4) {
      if (Math.max(Math.abs(data[q] - bgData[q]), Math.abs(data[q + 1] - bgData[q + 1]), Math.abs(data[q + 2] - bgData[q + 2])) <= LOCK) {
        index[p] = bgIdx[p];
      } else if (prevIdx) {
        const o = prevIdx[p], n = index[p];
        if (o !== n) {
          const r = dd[q], g = dd[q + 1], b = dd[q + 2];
          const eo = Math.hypot(r - pr[o], g - pg[o], b - pb[o]);
          const en = Math.hypot(r - pr[n], g - pg[n], b - pb[n]);
          if (eo <= en + MARGIN) index[p] = o;
        }
      }
    }
    prevIdx = index;
    if (i < 0) continue;
    gif.writeFrame(index, w, h, { palette: i === 0 ? palette : undefined, delay: 1000 / fps, repeat: 0 });
    onProgress?.((i + 1) / frames);
    if (i % 2 === 0) await tick();
  }
  gif.finish();
  return new Blob([gif.bytes()], { type: 'image/gif' });
}

export function videoSupported() {
  return typeof MediaRecorder !== 'undefined' && !!HTMLCanvasElement.prototype.captureStream;
}

function pickMime() {
  const opts = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  return opts.find((m) => MediaRecorder.isTypeSupported?.(m)) || '';
}

/** Records two seamless sway loops in real time (≈8 s). */
export async function exportVideo(state, w, h, onProgress) {
  const cv = canvasOf(w, h);
  const ctx = cv.getContext('2d');
  const view = viewFor(w, h);
  const cache = new Map();
  renderScene(ctx, w, h, loopScene(state, 0), view, cache);
  const mime = pickMime();
  const stream = cv.captureStream(30);
  const rec = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: 12_000_000 });
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise((r) => (rec.onstop = r));
  const total = LOOP * 2 * 1000;
  rec.start(250);
  const t0 = performance.now();
  await new Promise((resolve) => {
    const frame = () => {
      const el = performance.now() - t0;
      renderScene(ctx, w, h, loopScene(state, (el / 1000) % LOOP), view, cache);
      onProgress?.(Math.min(1, el / total));
      if (el < total) requestAnimationFrame(frame);
      else resolve();
    };
    requestAnimationFrame(frame);
  });
  rec.stop();
  await done;
  stream.getTracks().forEach((t) => t.stop());
  const type = rec.mimeType || mime || 'video/webm';
  return new Blob(chunks, { type: type.split(';')[0] });
}
