// Export dialog: pick format + size, render, preview, then download or share.

import { exportPNG, exportGIF, exportVideo, videoSupported, sizeFor } from './export.js';

const $ = (id) => document.getElementById(id);

export function initExport(state) {
  const modal = $('export-modal');
  const sel = { fmt: 'png', size: 'phone' };
  let url = null;
  let file = null;
  let busy = false;

  if (!videoSupported()) $('fmt-video').disabled = true;

  const segs = (id, key) => {
    $(id).addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || b.disabled || busy) return;
      sel[key] = b.dataset.v;
      $(id).querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      reset();
    });
  };
  segs('fmt', 'fmt');
  segs('size', 'size');

  function note() {
    const [w, h] = sizeFor(sel.fmt, sel.size);
    const extra = {
      png: 'A still of your bouquet exactly as it looks now.',
      gif: 'A seamless 4-second sway loop.',
      video: 'Two seamless sway loops (~8 s) — great as a live wallpaper.',
    }[sel.fmt];
    $('size-note').textContent = `${w} × ${h}px · ${extra}`;
  }

  function reset() {
    if (url) URL.revokeObjectURL(url);
    url = null;
    file = null;
    $('preview').hidden = true;
    $('preview').innerHTML = '';
    $('btn-download').hidden = true;
    $('btn-share').hidden = true;
    $('btn-render').hidden = false;
    $('progress').hidden = true;
    note();
  }

  $('btn-export').onclick = () => {
    reset();
    modal.showModal();
  };
  modal.addEventListener('close', () => {
    if (!busy) reset();
  });
  modal.addEventListener('click', (e) => {
    if (e.target === modal && !busy) modal.close();
  });

  const progress = (f, label) => {
    $('progress').hidden = false;
    $('bar').style.width = `${Math.round(f * 100)}%`;
    $('progress-label').textContent = label;
  };

  $('btn-render').onclick = async () => {
    if (busy) return;
    busy = true;
    $('btn-render').disabled = true;
    const [w, h] = sizeFor(sel.fmt, sel.size);
    try {
      let blob;
      if (sel.fmt === 'png') {
        progress(0.5, 'Painting…');
        await new Promise((r) => setTimeout(r, 30));
        blob = await exportPNG(state, w, h);
      } else if (sel.fmt === 'gif') {
        blob = await exportGIF(state, w, h, (f) => progress(f, `Rendering frames… ${Math.round(f * 100)}%`));
      } else {
        blob = await exportVideo(state, w, h, (f) => progress(f, `Recording loop… ${Math.round(f * 100)}%`));
      }
      const ext = { 'image/png': 'png', 'image/gif': 'gif', 'video/mp4': 'mp4' }[blob.type] || 'webm';
      const name = `flower-power-${state.type}-${sel.size}.${ext}`;
      file = new File([blob], name, { type: blob.type });
      url = URL.createObjectURL(blob);
      const pv = $('preview');
      pv.innerHTML = '';
      const el = document.createElement(sel.fmt === 'video' ? 'video' : 'img');
      el.src = url;
      if (sel.fmt === 'video') Object.assign(el, { autoplay: true, loop: true, muted: true, playsInline: true });
      else el.alt = 'Exported bouquet preview';
      pv.appendChild(el);
      pv.hidden = false;
      const dl = $('btn-download');
      dl.href = url;
      dl.download = name;
      dl.hidden = false;
      $('btn-share').hidden = !(navigator.canShare && navigator.canShare({ files: [file] }));
      $('btn-render').hidden = true;
      progress(1, `Ready · ${(blob.size / 1048576).toFixed(1)} MB`);
    } catch (err) {
      console.error(err);
      progress(0, 'Export failed — try a smaller size.');
    } finally {
      busy = false;
      $('btn-render').disabled = false;
    }
  };

  $('btn-share').onclick = async () => {
    if (!file) return;
    try {
      await navigator.share({ files: [file], title: 'Flower Power' });
    } catch {
      /* user cancelled */
    }
  };

  note();
}
