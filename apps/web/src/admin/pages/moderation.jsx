// Backoffice Zola : Modération : signalements, sécurité des enfants, vérifications, photos.
import { useEffect, useState } from 'react';
import {
  h, rpc, ask, toast, errText, fmtDate, fmtFull, ago, num, pill, avatar, sharpImg, photoUrl, empty,
  actionGroup, openDrawer, closeDrawer, go, state, set, isOwner, isAdminPlus, supabase, isPreview,
  statCard, sectionHead, ICONS, iconSvg, csvCell, downloadText, toLocalInput,
  REASONS, STATUSES, SEVERITIES, RESOLUTIONS, AUDIT_LABELS,
} from '../core.jsx';
import {
  openUser, openConversation, openReport, actDeletePhoto, actGrantIncognito, incognitoActive,
} from '../actions.jsx';
import { paintCounts, paintVerifCount, paintMailCount, paintPartnerCount } from '../counts.jsx';
import { openEventDetail, accessOpen, priceAccepted } from '../events.jsx';
import { openPhotoViewer, photoButton } from '../photo-viewer.jsx';
import { kpiStrip, filterBar, listFoot, blockHead } from '../ui.jsx';

const $ = (id) => document.getElementById(id);

// Styles propres à la zone Modération, injectés une seule fois sous la classe
// racine .modp (comme registry.jsx). On ne touche ni admin.css ni
// moderation.css : ces règles ne font que PEAUFINER la mise en page existante,
// aux mêmes variables Zola (accent #fd267a, lignes, rose doux) déjà définies.
//
// Le cœur : sur tablette (761–900 px, l'arbre est déjà replié), les tableaux
// deviennent des fiches empilées — comme sur téléphone (admin.css le fait en
// dessous de 760) — pour ne JAMAIS couper une colonne (la « Statut » sortait
// de l'écran). Plus deux retouches fines (nom/âge des photos, file « clos »).
const STYLE_ID = 'zola-moderation-polish';
const CSS = `
.modp { min-width: 0; }

/* La file « Dossiers clos » vide respire un peu moins (pas de grand trou). */
.modp .card.mod-flush:has(> .empty) { padding-bottom: 14px; }

/* Photos : le nom s'ellipse, l'âge ne se coupe jamais ("31 / ans"), l'heure
   passe à la ligne au besoin plutôt que d'écraser le nom sur une tuile étroite. */
.modp .mod-pname { flex-wrap: wrap; row-gap: 2px; }
.modp .mod-pname b { min-width: 0; flex: 0 1 auto; }
.modp .mod-pname .hint { white-space: nowrap; }
.modp .mod-pname .mod-pago { flex: 1 0 auto; text-align: right; }

/* ---------------------------------------------------------------------------
   Tablette : les tableaux de modération passent en fiches (comme < 760 px).
   Scopé à .modp : les autres pages (Membres tient déjà) ne sont pas touchées.
   --------------------------------------------------------------------------- */
@media (min-width: 761px) and (max-width: 900px) {
  .modp .card .table-wrap { overflow-x: visible; }
  .modp .card .table-wrap table,
  .modp .card .table-wrap tbody,
  .modp .card .table-wrap td { display: block; width: 100%; }
  .modp .card .table-wrap thead { display: none; }
  .modp .card .table-wrap tr {
    display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px 14px;
    border: 0; border-bottom: 1px solid var(--line); border-radius: 0;
    box-shadow: none; margin: 0; padding: 14px 0; background: #fff;
  }
  .modp .card .table-wrap tbody tr:first-child { padding-top: 2px; }
  .modp .card .table-wrap tbody tr:last-child { border-bottom: 0; padding-bottom: 2px; }
  .modp .card .table-wrap td {
    border: none; padding: 0; font-size: .85rem; height: auto;
    display: flex; flex-direction: column; align-items: flex-start; gap: 3px;
    min-width: 0; overflow-wrap: anywhere;
  }
  .modp .card .table-wrap td > * { max-width: 100%; min-width: 0; }
  .modp .card .table-wrap td:empty { display: none; }
  .modp .card .table-wrap td::before {
    content: attr(data-l);
    font-size: .72rem; font-weight: 500; color: var(--muted); line-height: 1.3;
  }
  .modp .card .table-wrap td:not([data-l])::before,
  .modp .card .table-wrap td:has(> .who-cell)::before { display: none; }
  .modp .card .table-wrap td:not([data-l]),
  .modp .card .table-wrap td:has(> .who-cell) { grid-column: 1 / -1; }
  .modp .card .table-wrap td:has(> .who-cell) {
    order: -1; padding-bottom: 10px; border-bottom: 1px solid var(--line-soft);
  }
  .modp .card .table-wrap td:has(> .who-cell) .who-cell { width: 100%; }
  /* La colonne Délai (file Sécurité) et le Motif en tête de fiche. */
  .modp .mod-table td[data-l="Délai"],
  .modp .mod-table td[data-l="Motif"] { grid-column: 1 / -1; }
  /* Dossier mineur hors délai : toute la fiche en rouge pâle. */
  .modp .card .table-wrap tr.row-alert {
    background: var(--danger-soft); border: 1px solid var(--danger-line);
    border-radius: 8px; padding: 12px; margin-bottom: 8px;
  }
  .modp .card .table-wrap tr.row-alert td { background: none; }
}
`;

function ensureStyle() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const el = document.createElement('style');
  el.id = STYLE_ID;
  el.textContent = CSS;
  document.head.append(el);
}

// Monte le contenu d'une page dans la racine scopée .modp (après injection du
// style). Les pages continuent d'assembler leurs nœuds comme avant.
function mount(root, ...children) {
  ensureStyle();
  root.append(h('div', { class: 'modp' }, ...children.filter(Boolean)));
}

// Délai imposé aux dossiers « mineur suspecté » : une heure après réception.
// Renvoie null pour un dossier clos ou d'un autre motif.
const MINOR_DELAY = 3600e3;
function span(ms) {
  const m = Math.max(1, Math.round(ms / 60000));
  if (m < 60) return `${m} min`;
  const hrs = Math.floor(m / 60);
  if (hrs < 48) return m % 60 && hrs < 10 ? `${hrs} h ${String(m % 60).padStart(2, '0')}` : `${hrs} h`;
  return `${Math.floor(hrs / 24)} j`;
}
export function minorDelay(r) {
  if (r.reason !== 'mineur' || !r.created_at) return null;
  if (r.status !== 'pending' && r.status !== 'in_review') return null;
  const left = MINOR_DELAY - (Date.now() - new Date(r.created_at).getTime());
  return left > 0
    ? { late: false, text: `Reste ${span(left)}` }
    : { late: true, text: `Hors délai de ${span(-left)}` };
}
const delayPill = (d) => pill(d.text, `${d.late ? 'red' : 'orange'} dot`);
const sevPill = (s) => pill(SEVERITIES[s]?.[0] || s, `${SEVERITIES[s]?.[1] || 'grey'} dot`);
const statusPill = (s) => pill(STATUSES[s]?.[0] || s, STATUSES[s]?.[1]);

// opts.delay : colonne « Délai » (file Sécurité des enfants, dossiers ouverts).
// opts.escalation : colonne « Autorités » (dossiers clos).
function reportRow(r, opts = {}) {
  const d = minorDelay(r);
  return h('tr', { key: r.id, class: `clickable${d ? ' row-alert' : ''}`, onclick: () => openReport(r) },
    opts.delay
      ? h('td', { 'data-l': 'Délai' }, d ? delayPill(d) : h('span', { class: 'hint' }, '—'))
      : null,
    h('td', { 'data-l': 'Gravité' }, sevPill(r.severity)),
    opts.delay ? null : h('td', { 'data-l': 'Motif' },
      h('div', { class: 'mod-reason' },
        h('span', { text: REASONS[r.reason] || r.reason }),
        d ? delayPill(d) : null)),
    h('td', { 'data-l': 'Compte visé' }, h('div', { class: 'who-cell' }, avatar(r.reported.photo),
      h('div', {},
        h('div', { class: 'nm', text: r.reported.display_name || 'Sans nom' }),
        h('div', { class: 'meta' },
          [r.reported.age ? `${r.reported.age} ans` : null, r.reported.city].filter(Boolean).join(' · '),
          r.reported.reports_count > 1 ? ` · ${r.reported.reports_count} signalements` : '')))),
    h('td', { 'data-l': 'État du compte' },
      r.reported.is_banned ? pill('Banni', 'red') : null,
      r.reported.shadowbanned ? pill('Masqué', 'orange') : null,
      !r.reported.is_banned && !r.reported.shadowbanned ? h('span', { class: 'hint' }, 'Actif') : null),
    h('td', { 'data-l': 'Déclarant', class: 'hint', text: r.reporter?.display_name || 'Compte supprimé' }),
    h('td', { 'data-l': 'Reçu', class: 'hint mod-nowrap', title: fmtFull(r.created_at), text: ago(r.created_at) }),
    opts.escalation
      ? h('td', { 'data-l': 'Autorités' },
          r.csae_escalated_at
            ? pill(`Transmis le ${fmtDate(r.csae_escalated_at)}`, 'green')
            : h('span', { class: 'hint' }, 'Non transmis'))
      : null,
    h('td', { 'data-l': 'Statut' }, statusPill(r.status)));
}

function reportTable(items, opts = {}, emptyText = 'Aucun signalement dans cette file.') {
  if (!items.length) return empty(emptyText);
  return h('div', { class: 'table-wrap' },
    h('table', { class: 'mod-table' },
      h('thead', {}, h('tr', {},
        opts.delay ? h('th', {}, 'Délai') : null,
        h('th', {}, 'Gravité'),
        opts.delay ? null : h('th', {}, 'Motif'),
        h('th', {}, 'Compte visé'),
        h('th', {}, 'État du compte'), h('th', {}, 'Déclarant'), h('th', {}, 'Reçu'),
        opts.escalation ? h('th', {}, 'Autorités') : null,
        h('th', {}, 'Statut'))),
      h('tbody', {}, ...items.map((r) => reportRow(r, opts)))));
}

export async function pageReports(root) {
  const f = state.reportFilter;

  const chips = [
    ['open', 'Ouverts'],
    ['pending', 'En attente'],
    ['in_review', 'En cours'],
    ['closed', 'Clos'],
    [null, 'Tous'],
  ].map(([value, label]) => h('button', {
    class: `chip${f.status === value ? ' on' : ''}`,
    onclick: () => { f.status = value; go('reports'); },
  }, label));

  const data = await rpc('admin_list_reports', {
    p_status: f.status, p_severity: f.severity, p_reason: f.reason,
    p_search: f.search || null, p_limit: 100, p_offset: 0,
  });

  const filters = filterBar([
    {
      key: 'reason', label: 'Motif', value: f.reason,
      options: Object.entries(REASONS).map(([value, label]) => ({ value, label })),
      onchange: (v) => { f.reason = v; go('reports'); },
    },
    {
      key: 'severity', label: 'Gravité', value: f.severity,
      options: Object.entries(SEVERITIES).map(([value, [label]]) => ({ value, label })),
      onchange: (v) => { f.severity = v; go('reports'); },
    },
  ], { onclear: () => { f.reason = null; f.severity = null; go('reports'); } });

  const shown = data.items.length;
  mount(root,
    h('div', { class: 'chips' }, ...chips),
    filters,
    h('div', { class: 'card mod-flush' }, reportTable(data.items)),
    listFoot(shown < data.total
      ? `${num(shown)} premiers sur ${num(data.total)} résultats`
      : `${num(data.total)} résultat${data.total > 1 ? 's' : ''}`));
}

export async function pageSafety(root) {
  const data = await rpc('admin_list_reports', {
    p_status: null, p_severity: null, p_reason: 'mineur',
    p_search: null, p_limit: 200, p_offset: 0,
  });
  const open = data.items.filter((r) => r.status === 'pending' || r.status === 'in_review');
  const done = data.items.filter((r) => r.status !== 'pending' && r.status !== 'in_review');
  const late = open.filter((r) => minorDelay(r)?.late).length;

  mount(root,
    h('div', { class: 'mod-protocol' },
      h('b', {}, 'Délai 1 heure.'),
      h('span', {}, 'Suspendre au moindre doute · ne rien supprimer (preuves) · transmettre aux autorités et noter la référence · puis supprimer le compte.'),
      h('a', { href: 'securite-enfants.html', target: '_blank', rel: 'noopener' }, 'Politique publique')),
    kpiStrip([
      {
        label: 'À traiter', value: num(open.length), alert: open.length > 0,
        sub: late ? `dont ${late} hors délai` : 'Délai cible : 1 heure', trend: late ? 'down' : undefined,
      },
      { label: 'Transmis aux autorités', value: num(data.items.filter((r) => r.csae_escalated_at).length) },
      { label: 'Total historique', value: num(data.total) },
      { label: 'Référent sécurité enfants', value: 'Martin Bitha', sub: 'securite@zola-rdc.com' },
    ]),
    h('div', { class: 'card mod-flush' },
      blockHead('À traiter', open.length ? pill(String(open.length), 'red') : null),
      reportTable(open, { delay: true }, 'Aucun dossier en attente.')),
    h('div', { class: 'card mod-flush' },
      blockHead('Dossiers clos'),
      reportTable(done, { escalation: true }, 'Aucun dossier clos.')));
}

// Tranches d'âge du filtre Utilisateurs : [âge min, âge max], bornes incluses.
// Les clés doivent rester celles que renvoie by_age (migration 109).
const GESTURES = {
  main_ouverte: 'Main ouverte à côté du visage',
  pouce_leve: 'Pouce levé près de la joue',
  signe_v: 'Deux doigts levés, le signe V',
  main_joue: 'Main posée sur la joue',
  main_sur_tete: 'Main posée sur le haut de la tête',
  trois_doigts: 'Trois doigts levés',
  index_leve: 'Index levé vers le plafond',
  paume_face: 'Paume tournée vers la caméra',
};

// Le selfie vit dans un bucket privé : il faut une URL signée, valable le temps
// de l'examen. Elle n'est générée que pour un compte administrateur (policy
// storage), jamais partagée.
// Une seule requête pour toute la page. Un selfie déjà supprimé ne renvoie pas
// d'URL : la carte affiche alors « Selfie supprimé ».
async function selfieUrls(paths) {
  const list = paths.filter(Boolean);
  if (!list.length) return new Map();
  if (isPreview()) return new Map(list.filter((p) => p.startsWith('http')).map((p) => [p, p]));
  const { data } = await supabase.storage.from('verifications').createSignedUrls(list, 600);
  return new Map((data || []).filter((d) => d.signedUrl && !d.error).map((d) => [d.path, d.signedUrl]));
}

// Comparaison plein écran : le selfie à gauche, les photos du profil à droite,
// en grand et à la même hauteur. Un clic sur une image la grossit à l'endroit
// visé, pour comparer un détail (grain de beauté, oreilles, ligne des cheveux).
// Un clic sur une image la grossit à l'endroit visé, pour comparer un détail
// (grain de beauté, oreilles, ligne des cheveux).
function ZoomStage({ src, alt, resetKey }) {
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
  }, h('img', { src, alt, style: { transformOrigin: origin } }));
}

// Image 3D du geste (Fluent Emoji, voir public/img/gestures/CREDITS.txt) :
// la même que celle que la personne a vue dans l'app avant son selfie.
const GESTURE_FILES = {
  main_ouverte: 'main_ouverte', pouce_leve: 'pouce_leve', signe_v: 'signe_v',
  main_joue: 'main_joue', main_sur_tete: 'paume_face', trois_doigts: 'trois_doigts',
  index_leve: 'index_leve', paume_face: 'paume_face',
};
function gestureImg(code, size) {
  const file = GESTURE_FILES[code];
  if (!file) return null;
  return h('img', {
    src: `/img/gestures/${file}.png`, alt: '', width: size, height: size,
    style: { width: `${size}px`, height: `${size}px`, objectFit: 'contain', flexShrink: '0' },
  });
}

export function Compare({ selfie, photos, name, gesture, gestureCode, pending, onDecide }) {
  const [idx, setIdx] = useState(0);
  const show = (i) => { if (photos.length) setIdx((i + photos.length) % photos.length); };
  const close = () => set({ compare: null });

  useEffect(() => {
    const onKey = (e) => {
      if (document.querySelector('.modal-wrap')) return; // une confirmation est ouverte
      if (e.key === 'Escape') { e.stopImmediatePropagation(); close(); }
      else if (e.key === 'ArrowRight') setIdx((i) => (photos.length ? (i + 1) % photos.length : 0));
      else if (e.key === 'ArrowLeft') setIdx((i) => (photos.length ? (i - 1 + photos.length) % photos.length : 0));
    };
    const prevOverflow = document.body.style.overflow;
    document.addEventListener('keydown', onKey, true);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  const decide = async (approve) => { if (await onDecide(approve)) close(); };
  const many = photos.length > 1;
  const selfieStage = selfie
    ? h(ZoomStage, { src: selfie, alt: 'Selfie envoyé' })
    : h('div', { class: 'cmp-stage cmp-empty' }, 'Selfie supprimé après examen');
  const photoStage = photos.length
    ? h(ZoomStage, { src: photos[idx], alt: 'Photo du profil', resetKey: idx })
    : h('div', { class: 'cmp-stage cmp-empty' }, 'Aucune photo de profil.');
  const counter = h('span', { class: 'cmp-count', text: photos.length ? `${idx + 1} / ${photos.length}` : '' });
  const thumbs = photos.map((url, i) => h('button', {
    class: `cmp-thumb${i === idx ? ' on' : ''}`, title: `Photo ${i + 1}`, onclick: () => show(i),
  }, sharpImg(url, 56, 70)));

  return h('div', { class: 'cmp-wrap', role: 'dialog', 'aria-label': `Comparer ${name}` },
    h('div', { class: 'cmp-top' },
      h('div', { class: 'cmp-title' },
        h('b', { text: name }),
        h('span', { class: 'cmp-gesture' },
          gestureImg(gestureCode, 28),
          h('span', {}, h('span', { class: 'cmp-muted' }, 'Geste demandé : '), gesture))),
      h('button', { class: 'cmp-close', title: 'Fermer (Échap)', onclick: close }, '×')),
    h('div', { class: 'cmp-panes' },
      h('section', { class: 'cmp-pane' },
        h('div', { class: 'cmp-label' }, 'Selfie envoyé'),
        selfieStage),
      h('section', { class: 'cmp-pane' },
        h('div', { class: 'cmp-label' }, 'Photos du profil ', counter),
        h('div', { class: 'cmp-photo' },
          photoStage,
          many ? h('button', { class: 'cmp-nav prev', title: 'Photo précédente', onclick: () => show(idx - 1) }, '‹') : null,
          many ? h('button', { class: 'cmp-nav next', title: 'Photo suivante', onclick: () => show(idx + 1) }, '›') : null),
        many ? h('div', { class: 'cmp-thumbs' }, ...thumbs) : null)),
    h('div', { class: 'cmp-bottom' },
      h('span', { class: 'cmp-muted' }, 'Cliquez sur une image pour zoomer. Flèches pour changer de photo.'),
      pending
        ? h('div', { class: 'cmp-actions' },
            h('button', { class: 'btn danger', onclick: () => decide(false) }, 'Refuser avec un motif'),
            h('button', { class: 'btn', onclick: () => decide(true) }, 'Valider la vérification'))
        : null));
}

function openCompare(props) { set({ compare: props }); }

export async function pageVerifications(root) {
  const status = state.verifFilter || 'pending';
  const data = await rpc('admin_list_verifications', { p_status: status, p_limit: 60, p_offset: 0 });
  const urls = await selfieUrls(data.items.map((v) => v.selfie_path));

  const chips = [
    ['pending', 'À traiter'],
    ['approved', 'Validées'],
    ['rejected', 'Refusées'],
    ['', 'Toutes'],
  ].map(([value, label]) => h('button', {
    class: `chip${status === value ? ' on' : ''}`,
    onclick: () => { state.verifFilter = value; go('verifications'); },
  }, label));

  const cards = await Promise.all(data.items.map(async (v) => {
    const u = v.user;
    const url = urls.get(v.selfie_path) || null;
    const photos = u.photos.map((p) => photoUrl(p)).filter(Boolean);
    const gesture = GESTURES[v.gesture] || v.gesture;

    const decide = async (approve) => {
      const v2 = await ask({
        title: approve ? 'Valider la vérification' : 'Refuser la vérification',
        text: approve
          ? `Le badge « vérifié » sera posé sur le profil de ${u.display_name || 'ce compte'}. Le selfie est supprimé dans la foulée.`
          : "La personne verra le motif et pourra recommencer. Restez factuel : c'est un texte qu'elle lit.",
        confirmLabel: approve ? 'Valider' : 'Refuser',
        danger: !approve,
        fields: approve ? [] : [{
          name: 'reason', label: 'Motif', type: 'text', required: true,
          placeholder: 'Visage peu visible, geste non reproduit, photo floue...',
        }],
      });
      if (!v2) return false;
      try {
        await rpc('admin_review_verification', { p_id: v.id, p_approve: approve, p_reason: v2.reason || null });
        // Le selfie part maintenant : la décision est prise, la donnée
        // biométrique n'a plus de raison d'exister. La RPC ne renvoie pas le
        // chemin et sa suppression SQL dans storage.objects est refusée par
        // Supabase : c'est donc ici, avec le chemin déjà connu, qu'on l'efface.
        if (v.selfie_path) {
          const { error } = await supabase.storage.from('verifications').remove([v.selfie_path]);
          if (error) toast("Décision enregistrée, mais le selfie n'a pas pu être supprimé.", true);
        }
        toast(approve ? 'Profil vérifié.' : 'Demande refusée.');
        go('verifications');
        return true;
      } catch (e) { toast(errText(e), true); return false; }
    };

    const compare = () => openCompare({
      selfie: url, photos, gesture, gestureCode: v.gesture,
      name: `${u.display_name || 'Sans nom'}${u.age ? `, ${u.age} ans` : ''}`,
      pending: v.status === 'pending',
      onDecide: decide,
    });

    const who = `${u.display_name || 'Sans nom'}${u.age ? `, ${u.age} ans` : ''}`;
    const thumb = (src, alt) => h('button', { type: 'button', class: 'mod-vthumb', title: 'Comparer en plein écran', onclick: compare },
      sharpImg(src, 112, 140, { alt }));
    return h('div', { key: v.id, class: 'card mod-vcard' },
      h('div', { class: 'mod-vhead' },
        h('div', { class: 'mod-vwho' },
          h('b', { text: who }),
          u.city ? h('span', { class: 'hint', text: u.city }) : null,
          u.is_verified ? pill('Déjà vérifié', 'green') : null,
          u.is_banned ? pill('Banni', 'red') : null,
          v.status === 'approved' ? pill('Validée', 'green') : null,
          v.status === 'rejected' ? pill('Refusée', 'grey') : null),
        h('span', { class: 'hint mod-nowrap', title: fmtFull(v.created_at) },
          `Reçue ${ago(v.created_at)}`, v.reviewed_at ? ` · traitée ${ago(v.reviewed_at)}` : '')),
      h('div', { class: 'mod-vmedia' },
        h('div', { class: 'mod-vcol' },
          h('div', { class: 'mod-vlabel' }, 'Selfie'),
          url ? thumb(url, 'Selfie envoyé') : h('div', { class: 'mod-vthumb mod-vnone' }, 'Selfie supprimé après examen')),
        h('div', { class: 'mod-vcol mod-vprofile' },
          h('div', { class: 'mod-vlabel' }, `Photos du profil${photos.length ? ` (${photos.length})` : ''}`),
          h('div', { class: 'mod-vrow' },
            ...(photos.length
              ? photos.slice(0, 3).map((p, i) => thumb(p, `Photo ${i + 1} du profil`))
              : [h('div', { class: 'mod-vthumb mod-vnone' }, 'Aucune photo')])))),
      h('div', { class: 'mod-vgesture' },
        gestureImg(v.gesture, 22),
        h('span', {}, h('span', { class: 'hint' }, 'Geste demandé : '), gesture)),
      v.reject_reason
        ? h('div', { class: 'mod-vreason' }, h('span', { class: 'hint' }, 'Motif du refus : '), v.reject_reason)
        : null,
      h('div', { class: 'mod-vactions' },
        h('button', { class: 'btn ghost sm', onclick: compare }, 'Comparer en plein écran'),
        h('button', { class: 'btn ghost sm', onclick: () => openUser(u.user_id) }, 'Fiche du compte'),
        v.status === 'pending' ? h('span', { class: 'mod-spacer' }) : null,
        v.status === 'pending' ? h('button', { class: 'btn danger sm', onclick: () => decide(false) }, 'Refuser') : null,
        v.status === 'pending' ? h('button', { class: 'btn sm', onclick: () => decide(true) }, 'Valider') : null));
  }));

  mount(root,
    h('div', { class: 'chips' }, ...chips),
    h('div', { class: 'mod-note' },
      'Même visage que sur les photos, et le geste demandé est reproduit ? Validez. Le selfie est supprimé dès la décision.'),
    cards.length ? h('div', { class: 'mod-vgrid' }, ...cards) : h('div', { class: 'card' }, empty('Aucune demande dans cette file.')),
    listFoot(`${num(data.total)} demande${data.total > 1 ? 's' : ''} · ${num(data.pending)} en attente`));
}

export async function pagePhotos(root) {
  const data = await rpc('admin_list_photos', { p_status: state.photoFilter, p_limit: 120, p_offset: 0 });

  const chips = [
    [null, 'Toutes'],
    ['flagged', 'Signalées'],
    ['approved', 'Validées'],
  ].map(([value, label]) => h('button', {
    class: `chip${state.photoFilter === value ? ' on' : ''}`,
    onclick: () => { state.photoFilter = value; go('photos'); },
  }, label));

  const toggleFlag = async (p) => {
    try {
      await rpc('admin_flag_photo', { p_photo_id: p.id, p_status: p.status === 'flagged' ? 'approved' : 'flagged' });
      toast(p.status === 'flagged' ? 'Photo validée.' : 'Photo signalée.');
      go('photos');
      return true;
    } catch (e) { toast(errText(e), true); return false; }
  };
  // Toutes les photos de la page dans la visionneuse, avec leurs actions.
  const viewerItems = data.items.map((p) => ({
    url: photoUrl(p.path),
    title: p.display_name || 'Sans nom',
    sub: [p.age ? `${p.age} ans` : '', `ajoutée ${ago(p.created_at)}`, p.status === 'flagged' ? 'signalée' : ''].filter(Boolean).join(' · '),
    actions: [
      { label: 'Fiche', run: () => { openUser(p.user_id); return true; } },
      { label: p.status === 'flagged' ? 'Valider' : 'Signaler', run: () => toggleFlag(p) },
      { label: 'Supprimer', cls: 'danger', run: () => new Promise((res) => {
        actDeletePhoto(p.id, () => { go('photos'); res(true); }).then(() => res(false));
      }) },
    ],
  }));

  const tiles = data.items.map((p, i) => h('div', { key: p.id, class: `mod-ptile${p.status === 'flagged' ? ' flagged' : ''}` },
    photoButton(photoUrl(p.path), 300, 375, () => openPhotoViewer(viewerItems, i), { alt: `Photo de ${p.display_name || 'ce membre'}` }),
    h('div', { class: 'mod-pbody' },
      h('div', { class: 'mod-pname' },
        h('b', { text: p.display_name || 'Sans nom' }),
        p.age ? h('span', { class: 'hint', text: `${p.age} ans` }) : null,
        h('span', { class: 'hint mod-pago', title: fmtFull(p.created_at), text: ago(p.created_at) })),
      p.is_banned || p.status === 'flagged' || p.open_reports
        ? h('div', { class: 'mod-ppills' },
            p.is_banned ? pill('Banni', 'red') : null,
            p.status === 'flagged' ? pill('Signalée', 'orange') : null,
            p.open_reports ? pill(`${p.open_reports} signalement${p.open_reports > 1 ? 's' : ''}`, 'red') : null)
        : null,
      h('div', { class: 'mod-pactions' },
        h('button', { class: 'btn ghost sm', onclick: () => openUser(p.user_id) }, 'Fiche'),
        h('button', { class: 'btn ghost sm', onclick: () => toggleFlag(p) }, p.status === 'flagged' ? 'Valider' : 'Signaler'),
        h('button', { class: 'btn danger sm', onclick: () => actDeletePhoto(p.id, () => go('photos')) }, 'Supprimer')))));

  mount(root,
    h('div', { class: 'chips' }, ...chips),
    data.items.length
      ? h('div', { class: 'mod-pgrid' }, ...tiles)
      : h('div', { class: 'card' }, empty('Aucune photo.')),
    listFoot(data.items.length < data.total
      ? `${num(data.items.length)} plus récentes sur ${num(data.total)} photos`
      : `${num(data.total)} photo${data.total > 1 ? 's' : ''}`));
}
