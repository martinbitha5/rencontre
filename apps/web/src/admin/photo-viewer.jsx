// Backoffice Zola : visionneuse des photos des membres.
//
// Dans la grille de modération et dans la fiche d'un compte, les photos sont
// des vignettes rognées. Un clic ouvre la photo entière, en grand, sur fond
// sombre : flèches (ou ← →) pour passer à la suivante, clic sur l'image pour
// zoomer à l'endroit visé, Échap pour fermer. Les actions de la photo
// affichée (valider, signaler, supprimer, ouvrir la fiche) sont en bas.
import { useEffect, useState } from 'react';
import { h, set, sharpImg } from './core.jsx';

function Stage({ src, resetKey }) {
  const [zoomed, setZoomed] = useState(false);
  const [origin, setOrigin] = useState('50% 50%');
  useEffect(() => { setZoomed(false); }, [resetKey]);
  const aim = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    setOrigin(`${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`);
  };
  return h('div', {
    class: `cmp-stage${zoomed ? ' zoomed' : ''}`,
    onclick: (e) => { aim(e); setZoomed(!zoomed); },
    onmousemove: (e) => { if (zoomed) aim(e); },
  }, h('img', { src, alt: 'Photo du membre', style: { transformOrigin: origin } }));
}

// items : [{ url, title, sub, actions: [{ label, cls, run }] }]
// run() renvoie true pour fermer la visionneuse (photo supprimée, etc.).
export function PhotoViewer({ items, index }) {
  const [idx, setIdx] = useState(index || 0);
  const n = items.length;
  const close = () => set({ viewer: null });
  const show = (i) => setIdx(((i % n) + n) % n);

  useEffect(() => {
    const onKey = (e) => {
      if (document.querySelector('.modal-wrap')) return; // une confirmation est ouverte
      if (e.key === 'Escape') { e.stopImmediatePropagation(); close(); }
      else if (e.key === 'ArrowRight') setIdx((i) => (i + 1) % n);
      else if (e.key === 'ArrowLeft') setIdx((i) => (i - 1 + n) % n);
    };
    const prev = document.body.style.overflow;
    document.addEventListener('keydown', onKey, true);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = prev;
    };
  }, [n]);

  const it = items[idx];
  if (!it) return null;
  const many = n > 1;

  return h('div', {
    class: 'pv-wrap', role: 'dialog', 'aria-label': 'Photo en grand',
    onclick: (e) => { if (e.target === e.currentTarget) close(); },
  },
    h('div', { class: 'pv-top' },
      h('div', { class: 'pv-title' },
        h('b', { text: it.title || 'Photo' }),
        it.sub ? h('span', { class: 'pv-muted', text: it.sub }) : null,
        many ? h('span', { class: 'pv-muted', text: `${idx + 1} / ${n}` }) : null),
      h('button', { class: 'pv-close', title: 'Fermer (Échap)', onclick: close }, '×')),
    h('div', { class: 'pv-main' },
      h(Stage, { src: it.url, resetKey: idx }),
      many ? h('button', { class: 'pv-nav prev', title: 'Précédente (←)', onclick: () => show(idx - 1) }, '‹') : null,
      many ? h('button', { class: 'pv-nav next', title: 'Suivante (→)', onclick: () => show(idx + 1) }, '›') : null),
    h('div', { class: 'pv-bottom' },
      h('span', { class: 'pv-muted', text: 'Clique sur la photo pour zoomer. Flèches pour changer de photo, Échap pour fermer.' }),
      it.actions?.length
        ? h('div', { class: 'btn-row' }, ...it.actions.map((a) => h('button', {
            key: a.label,
            class: `btn sm ${a.cls || 'ghost'}`,
            onclick: async () => { if (await a.run()) close(); },
          }, a.label)))
        : null));
}

export function openPhotoViewer(items, index = 0) {
  if (items.length) set({ viewer: { items, index } });
}

// Vignette cliquable qui ouvre la visionneuse.
export function photoButton(url, w, hgt, onOpen, attrs = {}) {
  return h('button', { type: 'button', class: 'photo-open', title: 'Voir en grand', onclick: onOpen },
    sharpImg(url, w, hgt, attrs));
}
