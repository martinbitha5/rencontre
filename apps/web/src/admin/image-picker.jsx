// Backoffice Zola : choix et cadrage d'une image (couverture d'article,
// image d'offre).
//
// Trois façons d'apporter une image : cliquer pour choisir un fichier, la
// glisser-déposer sur le cadre, ou la coller (Ctrl+V) depuis le
// presse-papiers. Le cadre a le format exact de l'endroit où l'image sera
// vue (16:10 pour les offres de l'app et les cartes du blog) : ce qui est
// dans le cadre est ce qui sera publié. On glisse l'image pour la placer, on
// zoome à la molette ou au curseur.
//
// Rien n'est envoyé ici. Le parent lit le résultat au moment d'enregistrer :
//   const pick = useRef(null);
//   h(ImagePicker, { handle: pick, aspect: 16 / 10, currentUrl });
//   const img = await pick.current.result();
//   // undefined : image actuelle gardée telle quelle
//   // null      : aucune image (retirée, ou jamais choisie)
//   // objet     : nouvelle image { blob, type, ext, note } à téléverser
import { useEffect, useRef, useState } from 'react';
import { h, toast } from './core.jsx';

const OUT_MAX_WIDTH = 1600;
const OUT_QUALITY = 0.82;
const MAX_ZOOM = 4;
const ACCEPT = 'image/jpeg,image/png,image/webp';

function poids(octets) {
  return octets >= 1048576
    ? (octets / 1048576).toFixed(1).replace('.', ',') + ' Mo'
    : Math.round(octets / 1024) + ' Ko';
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Le collage (Ctrl+V) va au sélecteur ouvert le plus récemment : celui d'une
// modale passe avant celui de la page qu'elle recouvre.
const pasteStack = [];
function onDocumentPaste(e) {
  const top = pasteStack[pasteStack.length - 1];
  if (!top) return;
  const t = e.target;
  // Coller du texte dans un champ reste du texte.
  const item = [...(e.clipboardData?.items || [])].find((i) => i.kind === 'file' && i.type.startsWith('image/'));
  if (!item) return;
  if (t && (t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && t.type !== 'file'))) return;
  e.preventDefault();
  top(item.getAsFile());
}

function loadImage(src, cross) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (cross) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

// Découpe la zone visible du cadre et la réencode (WebP, sinon JPEG).
async function exportCrop(img, aspect, view, originalSize) {
  const nw = img.naturalWidth;
  const nh = img.naturalHeight;
  const cover = Math.max(1 / nw, 1 / (aspect * nh));
  const sw = 1 / (cover * view.z);
  const sh = sw / aspect;
  const sx = clamp(view.cx - sw / 2, 0, nw - sw);
  const sy = clamp(view.cy - sh / 2, 0, nh - sh);
  const ow = Math.round(Math.min(OUT_MAX_WIDTH, sw));
  const oh = Math.round(ow / aspect);
  const canvas = document.createElement('canvas');
  canvas.width = ow;
  canvas.height = oh;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, ow, oh);
  let blob = await new Promise((r) => canvas.toBlob(r, 'image/webp', OUT_QUALITY));
  let type = 'image/webp';
  let ext = 'webp';
  if (!blob || blob.type !== 'image/webp') {
    blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', OUT_QUALITY));
    type = 'image/jpeg';
    ext = 'jpg';
  }
  if (!blob) throw new Error('image_export_failed');
  const note = originalSize ? ` Image cadrée, ${poids(originalSize)} → ${poids(blob.size)}.` : ' Image recadrée.';
  return { blob, type, ext, note };
}

export function ImagePicker({ handle, aspect = 16 / 10, currentUrl = null, hint }) {
  // mode : 'empty' (rien), 'current' (image en ligne, gardée), 'edit' (cadrage)
  const [mode, setMode] = useState(currentUrl ? 'current' : 'empty');
  const [src, setSrc] = useState(null);       // { url, img, size, revoke }
  const [view, setView] = useState({ z: 1, cx: 0, cy: 0 });
  const [frameW, setFrameW] = useState(0);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const frame = useRef(null);
  const input = useRef(null);
  const drag = useRef(null);
  const live = useRef({});
  live.current = { mode, src, view, aspect };

  // Le parent lit le résultat au moment d'enregistrer.
  useEffect(() => {
    const api = {
      result: async () => {
        const s = live.current;
        if (s.mode === 'current') return undefined;
        if (s.mode === 'empty') return null;
        return exportCrop(s.src.img, s.aspect, s.view, s.src.size);
      },
    };
    if (typeof handle === 'function') handle(api);
    else if (handle) handle.current = api;
  }, [handle, currentUrl]);

  // Largeur du cadre, pour convertir le glisser de la souris en pixels image.
  useEffect(() => {
    const el = frame.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([e]) => setFrameW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, [mode]);

  const take = async (file) => {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { toast('Image JPEG, PNG ou WebP uniquement.', true); return; }
    setBusy(true);
    try {
      const url = URL.createObjectURL(file);
      const img = await loadImage(url);
      if (src?.revoke) URL.revokeObjectURL(src.url);
      setSrc({ url, img, size: file.size, revoke: true });
      setView({ z: 1, cx: img.naturalWidth / 2, cy: img.naturalHeight / 2 });
      setMode('edit');
    } catch {
      toast('Image illisible. Essayez un autre fichier.', true);
    } finally { setBusy(false); }
  };

  // Collage : ce sélecteur devient la cible tant qu'il est affiché.
  const takeRef = useRef(take);
  takeRef.current = take;
  useEffect(() => {
    const fn = (f) => takeRef.current(f);
    pasteStack.push(fn);
    if (pasteStack.length === 1) document.addEventListener('paste', onDocumentPaste);
    return () => {
      pasteStack.splice(pasteStack.indexOf(fn), 1);
      if (!pasteStack.length) document.removeEventListener('paste', onDocumentPaste);
    };
  }, []);

  useEffect(() => () => { if (live.current.src?.revoke) URL.revokeObjectURL(live.current.src.url); }, []);

  const recropCurrent = async () => {
    setBusy(true);
    try {
      const img = await loadImage(currentUrl, true);
      setSrc({ url: currentUrl, img, size: 0, revoke: false });
      setView({ z: 1, cx: img.naturalWidth / 2, cy: img.naturalHeight / 2 });
      setMode('edit');
    } catch {
      toast('Impossible de recadrer cette image. Choisissez-en une nouvelle.', true);
    } finally { setBusy(false); }
  };

  // Géométrie : échelle « cover » × zoom, centre gardé dans l'image.
  const geo = (() => {
    if (!src || !frameW) return null;
    const nw = src.img.naturalWidth;
    const nh = src.img.naturalHeight;
    const W = frameW;
    const H = W / aspect;
    const s = Math.max(W / nw, H / nh) * view.z;
    return { nw, nh, W, H, s };
  })();

  const fit = (v, g) => {
    if (!g) return v;
    const z = clamp(v.z, 1, MAX_ZOOM);
    const s = Math.max(g.W / g.nw, g.H / g.nh) * z;
    const hw = g.W / (2 * s);
    const hh = g.H / (2 * s);
    return { z, cx: clamp(v.cx, hw, g.nw - hw), cy: clamp(v.cy, hh, g.nh - hh) };
  };

  const onPointerDown = (e) => {
    if (mode !== 'edit' || !geo) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, cx: view.cx, cy: view.cy };
  };
  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d || !geo) return;
    setView((v) => fit({ ...v, cx: d.cx - (e.clientX - d.x) / geo.s, cy: d.cy - (e.clientY - d.y) / geo.s }, geo));
  };
  const onPointerUp = () => { drag.current = null; };

  // Zoom à la molette, autour du point visé.
  useEffect(() => {
    const el = frame.current;
    if (!el || mode !== 'edit' || !geo) return undefined;
    const onWheel = (e) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const px = e.clientX - r.left;
      const py = e.clientY - r.top;
      setView((v) => {
        const z = clamp(v.z * Math.exp(-e.deltaY * 0.0015), 1, MAX_ZOOM);
        const s0 = Math.max(geo.W / geo.nw, geo.H / geo.nh) * v.z;
        const s1 = Math.max(geo.W / geo.nw, geo.H / geo.nh) * z;
        // Le point sous la souris reste sous la souris.
        const ix = v.cx + (px - geo.W / 2) / s0;
        const iy = v.cy + (py - geo.H / 2) / s0;
        return fit({ z, cx: ix - (px - geo.W / 2) / s1, cy: iy - (py - geo.H / 2) / s1 }, geo);
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  });

  const onDrop = (e) => {
    e.preventDefault();
    setOver(false);
    take(e.dataTransfer?.files?.[0]);
  };
  const dropProps = {
    onDragOver: (e) => { e.preventDefault(); setOver(true); },
    onDragLeave: () => setOver(false),
    onDrop,
  };

  const choose = () => input.current?.click();
  const fileInput = h('input', {
    ref: input, type: 'file', accept: ACCEPT, style: { display: 'none' },
    onchange: (e) => { take(e.target.files[0]); e.target.value = ''; },
  });
  const ratio = { aspectRatio: String(aspect) };

  if (mode === 'empty') {
    return h('div', { class: 'ip' },
      fileInput,
      h('button', {
        type: 'button', class: `ip-drop${over ? ' over' : ''}`, style: ratio, onclick: choose, disabled: busy, ...dropProps,
      },
        h('span', { class: 'ip-icon', svg: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M4 18l5-4 3 2 3-3 5 5"/></svg>' }),
        h('b', { text: busy ? 'Chargement…' : 'Déposez une image ici' }),
        h('span', { text: 'ou cliquez pour choisir un fichier, ou collez-la (Ctrl+V)' }),
        h('span', { class: 'ip-small', text: 'JPEG, PNG ou WebP' })),
      hint ? h('p', { class: 'hint', text: hint }) : null);
  }

  if (mode === 'current') {
    return h('div', { class: 'ip' },
      fileInput,
      h('div', { class: `ip-frame${over ? ' over' : ''}`, style: ratio, ...dropProps },
        h('img', { src: currentUrl, alt: '', class: 'ip-cover' }),
        h('span', { class: 'ip-badge', text: 'Image actuelle' })),
      h('div', { class: 'ip-bar' },
        h('button', { type: 'button', class: 'btn ghost sm', onclick: choose }, 'Changer l’image'),
        h('button', { type: 'button', class: 'btn ghost sm', onclick: recropCurrent, disabled: busy }, 'Recadrer'),
        h('button', { type: 'button', class: 'btn danger sm', onclick: () => setMode('empty') }, 'Retirer')),
      hint ? h('p', { class: 'hint', text: hint }) : null);
  }

  const imgStyle = geo ? {
    width: `${geo.nw}px`,
    height: `${geo.nh}px`,
    transform: `translate(${geo.W / 2 - view.cx * geo.s}px, ${geo.H / 2 - view.cy * geo.s}px) scale(${geo.s})`,
  } : { display: 'none' };

  return h('div', { class: 'ip' },
    fileInput,
    h('div', {
      ref: frame, class: `ip-frame edit${over ? ' over' : ''}`, style: ratio,
      onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp, ...dropProps,
    },
      h('img', { src: src.url, alt: '', class: 'ip-src', draggable: false, style: imgStyle }),
      h('span', { class: 'ip-grid' })),
    h('div', { class: 'ip-bar' },
      h('span', { class: 'ip-zoom-label', text: 'Zoom' }),
      h('input', {
        type: 'range', min: 1, max: MAX_ZOOM, step: 0.01, value: view.z, class: 'ip-zoom',
        onchange: (e) => setView((v) => fit({ ...v, z: Number(e.target.value) }, geo)),
      }),
      h('button', { type: 'button', class: 'btn ghost sm', onclick: () => src && setView({ z: 1, cx: src.img.naturalWidth / 2, cy: src.img.naturalHeight / 2 }) }, 'Recentrer'),
      h('button', { type: 'button', class: 'btn ghost sm', onclick: choose }, 'Changer'),
      h('button', {
        type: 'button', class: 'btn danger sm',
        onclick: () => setMode(currentUrl ? 'current' : 'empty'),
      }, currentUrl ? 'Annuler' : 'Retirer')),
    h('p', { class: 'hint', text: 'Faites glisser l’image pour la placer, zoomez à la molette ou avec le curseur. Ce qui est dans le cadre sera publié.' }),
    hint ? h('p', { class: 'hint', text: hint }) : null);
}
