// Backoffice Zola : outils communs (React).
//
// Règle d'architecture : cette page ne fait AUCUNE écriture directe sur les
// données sensibles. Tout passe par des RPC `admin_*` côté Postgres qui
// vérifient le rôle de l'appelant et écrivent une ligne dans le journal
// d'audit. La clé utilisée ici est la clé publique : sans un compte présent
// dans `admin_users`, aucune de ces fonctions ne répond.
//
// Les écrans sont des éléments React. `h(tag, props, ...enfants)` est un
// raccourci de React.createElement qui garde les noms d'attributs HTML
// (class, onclick, maxlength, value) : il traduit vers les noms React.
import { createElement, Fragment, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createClient } from '@supabase/supabase-js';
import { ImagePicker } from './image-picker.jsx';

export const SUPABASE_URL = 'https://sbsxgwdpdjxsrxcccwno.supabase.co';
const SUPABASE_KEY = 'sb_publishable_m7L5upRFZXPIaBltmLIkAQ_P77Ij01u';

// Créé au premier usage, jamais pendant le pré-rendu.
let client = null;
export const supabase = new Proxy({}, {
  get(_, k) {
    if (!client) client = createClient(SUPABASE_URL, SUPABASE_KEY);
    const v = client[k];
    return typeof v === 'function' ? v.bind(client) : v;
  },
});

// Aperçu local : `npm run dev` puis /admin?apercu. Données fictives pour
// travailler la mise en page sans se connecter. import.meta.env.DEV vaut
// false dans la version construite : le fichier de données n'y est pas.
export const preview = { data: null };
export const isPreview = () => preview.data !== null;
export async function loadPreview() {
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('apercu')) {
    preview.data = (await import('./preview.js')).default;
  }
}

// ---------------------------------------------------------------------------
// Petit magasin d'état partagé par le cadre, les tiroirs et les modales
// ---------------------------------------------------------------------------

export const ui = {
  view: null,            // 'gate' | 'denied' | 'app'
  deniedEmail: '',
  page: 'dashboard',
  content: null,
  contentKey: 0,
  counts: {},            // { safety: {n, alert}, ... }
  urgent: 0,
  menuOpen: false,
  expanded: {},          // sections dépliées de l'arbre { moderation: true, ... }
  refreshTitle: 'Actualiser',
  stamp: '',
  spinning: false,
  drawer: null,
  drawerKey: 0,
  modal: null,
  toasts: [],
  compare: null,
  viewer: null,          // visionneuse des photos (photo-viewer.jsx)
  actions: null,         // boutons de l'en-tête de page (pageActions)
  palette: false,        // palette de commandes ⌘K (palette.jsx)
};
let version = 0;
const listeners = new Set();
export function set(patch) {
  Object.assign(ui, patch);
  version += 1;
  for (const l of listeners) l();
}
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };
export function useUi() {
  useSyncExternalStore(subscribe, () => version, () => 0);
  return ui;
}

export const state = {
  me: null,
  page: 'dashboard',
  dashboard: null,
  reportFilter: { status: 'open', severity: null, reason: null, search: '' },
  userFilter: {
    filter: 'all', search: '',
    gender: null, country: null, cityId: null, age: null, goal: null, verified: null,
  },
  departureView: 'deleting',
  departureOffset: 0,
  photoFilter: null,
  verifFilter: 'pending',
  partnerFilter: 'pending',
  currentEvent: null,
  mailFolder: 'inbox',
  mailOpen: null,
  mailCompose: null,
};

export const isOwner = () => state.me?.role === 'owner';
export const isAdminPlus = () => state.me?.role === 'owner' || state.me?.role === 'admin';

// ---------------------------------------------------------------------------
// h() : createElement avec les noms d'attributs HTML
// ---------------------------------------------------------------------------

const EVENTS = {
  click: 'onClick', change: 'onChange', input: 'onInput', keydown: 'onKeyDown',
  submit: 'onSubmit', mousemove: 'onMouseMove', load: 'onLoad', error: 'onError',
};
const RENAME = { for: 'htmlFor', maxlength: 'maxLength', tabindex: 'tabIndex', colspan: 'colSpan', autocomplete: 'autoComplete' };
const FORM_TAGS = new Set(['input', 'textarea', 'select']);
const SELECTED = new WeakSet();

export function h(tag, props, ...kids) {
  if (typeof tag !== 'string') return createElement(tag, props, ...kids);
  const p = {};
  let text;
  let selected = false;
  // Avec un gestionnaire de saisie, la valeur est pilotée par React.
  const controlled = Object.keys(props || {}).some((k) => /^on(change|input)$/i.test(k));
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') p.className = v;
    else if (k === 'text') text = v;
    else if (k === 'svg') p.dangerouslySetInnerHTML = { __html: v };
    else if (k.startsWith('on') && typeof v === 'function') p[EVENTS[k.slice(2).toLowerCase()] || k] = v;
    else if (k === 'value' && FORM_TAGS.has(tag) && !controlled) p.defaultValue = v;
    else if (k === 'checked') p.defaultChecked = !!v;
    else if (k === 'selected' && tag === 'option') selected = true;
    else p[RENAME[k] || k] = v;
  }
  let children = kids.flat(9).filter((c) => c !== null && c !== undefined && c !== false && c !== '');
  if (text !== undefined) children = [String(text), ...children];
  // <option selected> : React veut la valeur sur le <select>.
  if (tag === 'select' && p.defaultValue === undefined && p.value === undefined) {
    const sel = children.find((c) => c && typeof c === 'object' && SELECTED.has(c));
    if (sel) p.defaultValue = sel.props.value;
  }
  const el = createElement(tag, p, ...children);
  if (selected) SELECTED.add(el);
  return el;
}

export const frag = (...kids) => createElement(Fragment, null, ...kids.flat(9).filter((c) => c !== null && c !== undefined && c !== false && c !== ''));

// Collecteur qui imite un nœud DOM : les pages font root.append(...).
export function collector() {
  const nodes = [];
  return { nodes, append: (...n) => nodes.push(...n) };
}

// ---------------------------------------------------------------------------
// Libellés
// ---------------------------------------------------------------------------

export const REASONS = {
  faux_profil: 'Faux profil',
  harcelement: 'Harcèlement',
  contenu_inapproprie: 'Contenu inapproprié',
  arnaque: 'Arnaque',
  mineur: 'Mineur suspecté',
  autre: 'Autre',
};

export const STATUSES = {
  pending: ['En attente', 'orange'],
  in_review: ['En cours', 'blue'],
  actioned: ['Traité', 'green'],
  reviewed: ['Traité', 'green'],
  dismissed: ['Sans suite', 'grey'],
};

export const SEVERITIES = {
  critical: ['Critique', 'red'],
  high: ['Élevée', 'orange'],
  normal: ['Normale', 'grey'],
};

export const RESOLUTIONS = {
  aucune_action: 'Aucune action nécessaire',
  avertissement: 'Avertissement envoyé',
  contenu_supprime: 'Contenu supprimé',
  compte_suspendu: 'Compte suspendu',
  compte_banni: 'Compte banni',
  signale_autorites: 'Signalé aux autorités',
};

export const AUDIT_LABELS = {
  report_in_review: 'Signalement pris en charge',
  report_actioned: 'Signalement traité',
  report_dismissed: 'Signalement classé sans suite',
  report_pending: 'Signalement remis en attente',
  csae_escalated: 'Signalement transmis aux autorités',
  user_banned: 'Compte banni',
  user_suspended: 'Compte suspendu',
  user_unbanned: 'Bannissement levé',
  shadowban_on: 'Compte masqué',
  shadowban_off: 'Compte de nouveau visible',
  user_warned: 'Avertissement',
  user_verified: 'Compte certifié',
  calls_enabled: 'Appels activés',
  calls_disabled: 'Appels coupés',
  nudges_enabled: 'Relances activées',
  nudges_disabled: 'Relances coupées',
  nudges_updated: 'Fréquence des relances modifiée',
  call_quota_updated: 'Quota des appels modifié',
  setting_changed: 'Réglage modifié (registre)',
  user_unverified: 'Certification retirée',
  user_deleted: 'Compte supprimé',
  account_restored: 'Compte réactivé',
  note_added: 'Note interne',
  photo_deleted: 'Photo supprimée',
  photo_flagged: 'Photo signalée',
  photo_approved: 'Photo validée',
  conversation_read: 'Conversation consultée',
  verification_approved: 'Vérification validée',
  verification_rejected: 'Vérification refusée',
  coins_adjusted: 'Solde ajusté',
  incognito_granted: 'Incognito offert',
  incognito_revoked: 'Incognito retiré',
  event_created: 'Soirée créée',
  event_deleted: 'Soirée supprimée',
  event_closed: 'Soirée : accès fermé',
  event_reopened: 'Soirée : accès rouvert',
  event_price_changed: 'Soirée : prix modifié',
  mail_sent: 'Courrier : e-mail envoyé',
  mail_replied: 'Courrier : réponse envoyée',
  mailing_created: 'Mail groupé envoyé',
  event_ends_changed: 'Soirée : fin modifiée',
  inbound_mail_securite: 'Courrier : message reçu sur securite@',
  admin_added: 'Administrateur ajouté',
  admin_removed: 'Administrateur retiré',
  admin_role_changed: 'Rôle modifié',
  admin_enabled: 'Administrateur réactivé',
  admin_disabled: 'Administrateur désactivé',
  waitlist_removed: "Adresse retirée de la liste d'attente",
  team_message_sent: 'Message de l’équipe envoyé',
  team_message_deleted: 'Message de l’équipe supprimé',
  team_inbox_delay_set: 'Délai d’accueil des messages Zola modifié',
};

const ERRORS = {
  not_admin: "Ce compte n'a pas les droits d'administration.",
  not_authenticated: 'Session expirée, reconnectez-vous.',
  forbidden_owner_only: 'Action réservée au propriétaire du compte.',
  reason_required: 'Le motif est obligatoire.',
  body_required: 'Le texte est obligatoire.',
  mailing_empty: 'Personne à qui écrire pour le moment.',
  amount_required: 'Indiquez un montant différent de zéro.',
  amount_too_large: 'Montant trop élevé.',
  invalid_duration: 'Durée invalide.',
  user_not_found: 'Compte introuvable.',
  account_already_active: 'Ce compte est déjà actif.',
  report_not_found: 'Signalement introuvable.',
  photo_not_found: 'Photo introuvable.',
  request_not_found: 'Demande introuvable.',
  already_reviewed: 'Cette demande a déjà été traitée.',
  match_not_found: 'Conversation introuvable.',
  cannot_sanction_admin: "Impossible de sanctionner un membre de l'équipe.",
  cannot_delete_admin: "Impossible de supprimer un membre de l'équipe.",
  cannot_demote_self: 'Vous ne pouvez pas changer votre propre rôle.',
  cannot_disable_self: 'Vous ne pouvez pas désactiver votre propre accès.',
  cannot_remove_self: 'Vous ne pouvez pas vous retirer vous-même.',
  last_owner: 'Il doit rester au moins un propriétaire actif.',
  account_not_found: "Aucun compte Zola avec cette adresse. La personne doit d'abord créer un compte.",
  invalid_role: 'Rôle inconnu.',
  invalid_status: 'Statut inconnu.',
  waitlist_not_found: 'Cette adresse a déjà été retirée.',
  body_too_long: 'Le message dépasse 2000 caractères.',
  cta_incomplete: 'Le bouton a besoin d’un texte et d’une destination.',
  offer_title_required: 'Une offre a besoin d’un titre.',
  offer_title_too_long: 'Le titre de l’offre dépasse 80 caractères.',
  offer_image_invalid: 'L’image de l’offre n’a pas pu être enregistrée.',
  cta_url_invalid: 'Le lien du bouton doit commencer par https:// (ou être un écran de l’app).',
  expires_in_past: 'La date de fin est déjà passée.',
  delay_invalid: 'Le délai doit être entre 0 et 720 heures.',
  message_not_found: 'Ce message a déjà été supprimé.',
  note_required: 'Un motif est obligatoire : le partenaire le lira.',
  already_handled: 'Cette demande a déjà été traitée.',
  partner_not_approved: "Ce partenaire n'est pas validé.",
  invalid_action: 'Action inconnue.',
  forbidden_admin_only: 'Réservé aux administrateurs.',
  forbidden_no_report: "Cette conversation n'a pas été signalée : vous ne pouvez pas l'ouvrir.",
};

export function errText(error) {
  const raw = String(error?.message || error || '');
  for (const key of Object.keys(ERRORS)) if (raw.includes(key)) return ERRORS[key];
  return 'Action impossible. Réessayez ou prévenez le responsable technique.';
}

export async function rpc(fn, args) {
  if (isPreview()) {
    const fixture = preview.data[fn];
    if (fixture === undefined) throw new Error(`Aperçu : pas de données fictives pour ${fn}`);
    return typeof fixture === 'function' ? fixture(args) : structuredClone(fixture);
  }
  const { data, error } = await supabase.rpc(fn, args || {});
  if (error) throw error;
  return data;
}

export function photoUrl(path, bucket) {
  if (!path) return null;
  if (path.startsWith('http')) return path;
  return `${SUPABASE_URL}/storage/v1/object/public/${bucket || 'photos'}/${path}`;
}

// --- Couvertures de blog et images d'offre ----------------------------------
// Les images partaient telles qu'elles sortaient du téléphone : la première
// couverture publiée pesait 2,2 Mo pour être affichée sur 900 px de large. On
// réduit et on réencode dans le navigateur avant l'envoi (les transformations
// d'image de Supabase sont réservées aux offres payantes).
export const COVER_CACHE_SECONDS = '31536000'; // nom horodaté, contenu figé

// ---------------------------------------------------------------------------
// Formats
// ---------------------------------------------------------------------------

const dtf = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
const dtfFull = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
});
export const fmtDate = (v) => (v ? dtf.format(new Date(v)) : '—');
export const fmtFull = (v) => (v ? dtfFull.format(new Date(v)) : '—');
const nf = new Intl.NumberFormat('fr-FR');
export const num = (v) => nf.format(v ?? 0);

export function ago(v) {
  if (!v) return '—';
  const s = Math.floor((Date.now() - new Date(v).getTime()) / 1000);
  if (s < 60) return "à l'instant";
  if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`;
  if (s < 2592000) return `il y a ${Math.floor(s / 86400)} j`;
  return fmtDate(v);
}

export const pill = (label, tone) => h('span', { class: `pill ${tone || 'grey'}`, text: label });
export const empty = (text) => h('div', { class: 'empty', text });

// Une rangée de boutons sous un intitulé. Un groupe sans bouton (droits
// insuffisants) disparaît entièrement.
export function actionGroup(label, ...buttons) {
  const btns = buttons.filter(Boolean);
  if (!btns.length) return null;
  return h('div', { class: 'action-group' },
    h('div', { class: 'group-label', text: label }),
    h('div', { class: 'btn-row' }, ...btns));
}

// Tracés d'icônes (24 × 24, trait) pour les tuiles d'indicateurs.
export const ICONS = {
  users: '<path d="M16 20v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2"/><circle cx="9.5" cy="7" r="3.5"/><path d="M21 20v-2a4 4 0 00-3-3.9"/><path d="M15.5 3.6a4 4 0 010 6.8"/>',
  pulse: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13"/><path d="M3 6h.01M3 12h.01M3 18h.01"/>',
  calendar: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 10h18M8 2v4M16 2v4"/>',
  shield: '<path d="M12 3l7 3v5c0 4.4-3 8.4-7 10-4-1.6-7-5.6-7-10V6z"/><path d="M12 9v4M12 16h.01"/>',
  check: '<path d="M12 3l7 3v5c0 4.4-3 8.4-7 10-4-1.6-7-5.6-7-10V6z"/><path d="M9 12l2 2 4-4"/>',
  flag: '<path d="M4 21V4h9l.6 2H20v9h-7l-.6-2H4"/>',
  photo: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M4 18l5-4 3 2 3-3 5 5"/>',
  mail: '<path d="M4 4h16v12H8l-4 4z"/><path d="M8 9h8M8 12h5"/>',
};
export const iconSvg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;

export function statCard(label, value, sub, tone, icon) {
  return h('div', { class: `stat${tone ? ` ${tone}` : ''}` },
    icon ? h('span', { class: 's-icon', svg: iconSvg(ICONS[icon] || icon) }) : null,
    h('div', { class: 'label', text: label }),
    h('div', { class: 'value', text: value }),
    sub ? h('div', { class: 'sub', text: sub }) : null);
}

// Boutons placés à droite du titre de la page (action principale, export…).
// Le cadre les efface à chaque changement de page ; une page les pose pendant
// son chargement : pageActions(h('button', { class: 'btn', ... }, 'Créer')).
export function pageActions(...nodes) {
  set({ actions: nodes.filter(Boolean) });
}

export function sectionHead(title, sub) {
  return h('div', { class: 'section-head' },
    h('h2', { text: title }),
    sub ? h('p', { class: 'hint', text: sub }) : null);
}

export function csvCell(v) {
  const s = v === null || v === undefined ? '' : String(v);
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function downloadBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
export const downloadText = (filename, text, mime) =>
  downloadBlob(filename, new Blob([text], { type: mime || 'text/plain;charset=utf-8' }));

export function toLocalInput(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// --- Vignettes nettes ---------------------------------------------------------
// Les photos de profil sont stockées en grand et ne sont JAMAIS modifiées ici.
// Pour montrer une photo de 1 200 px dans un rond de 36 px, Chrome la décode
// « en raccourci » au huitième, et ce raccourci rend certains JPEG en mosaïque
// pastel (constaté le 24/11/2026). On décode donc la photo en entier, puis on
// la réduit en haute qualité sur un canevas, recadrée comme object-fit: cover.
// En cas d'échec, l'image d'origine.
const thumbCache = new Map();
const thumbQueue = [];
let thumbActive = 0;

function runThumbQueue() {
  while (thumbActive < 4 && thumbQueue.length) {
    const job = thumbQueue.shift();
    thumbActive += 1;
    job().finally(() => { thumbActive -= 1; runThumbQueue(); });
  }
}

function makeThumb(url, w, hgt) {
  const dpr = Math.min(3, Math.max(1, Math.ceil(window.devicePixelRatio || 1)));
  const W = Math.round(w * dpr);
  const H = Math.round(hgt * dpr);
  const key = `${url}|${W}x${H}`;
  if (thumbCache.has(key)) return thumbCache.get(key);
  const p = new Promise((resolve, reject) => {
    thumbQueue.push(async () => {
      try {
        const res = await fetch(url, { mode: 'cors' });
        if (!res.ok) throw new Error(`http ${res.status}`);
        const bmp = await createImageBitmap(await res.blob());
        const scale = Math.max(W / bmp.width, H / bmp.height);
        const sw = W / scale;
        const sh = H / scale;
        const canvas = document.createElement('canvas');
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(bmp, (bmp.width - sw) / 2, (bmp.height - sh) / 2, sw, sh, 0, 0, W, H);
        if (bmp.close) bmp.close();
        resolve(canvas.toDataURL('image/jpeg', 0.92));
      } catch (e) {
        reject(e);
      }
    });
    runThumbQueue();
  });
  thumbCache.set(key, p);
  p.catch(() => thumbCache.delete(key));
  return p;
}

// Une <img> qui reçoit sa vignette nette dès qu'elle est prête.
function SharpImg({ url, w, hgt, attrs }) {
  const [src, setSrc] = useState(null);
  useEffect(() => {
    if (!url) return undefined;
    let alive = true;
    makeThumb(url, w, hgt)
      .then((s) => { if (alive) setSrc(s); })
      .catch(() => { if (alive) setSrc(url); });
    return () => { alive = false; };
  }, [url, w, hgt]);
  return h('img', { alt: '', decoding: 'async', ...attrs, src });
}
export const sharpImg = (url, w, hgt, attrs = {}) => createElement(SharpImg, { url, w, hgt, attrs });

export function avatar(path, big) {
  const url = photoUrl(path);
  const cls = `avatar${big ? ' lg' : ''}`;
  if (!url) return h('div', { class: cls });
  const size = big ? 62 : 36;
  return sharpImg(url, size, size, { class: cls });
}

// ---------------------------------------------------------------------------
// Messages, tiroir, modale
// ---------------------------------------------------------------------------

let toastId = 0;
export function toast(message, isError) {
  toastId += 1;
  const id = toastId;
  set({ toasts: [...ui.toasts, { id, message, isError }] });
  setTimeout(() => set({ toasts: ui.toasts.filter((t) => t.id !== id) }), 3600);
}

export function closeDrawer() {
  if (ui.drawer) set({ drawer: null });
}
export function openDrawer(head, body) {
  set({ drawer: { head, body }, drawerKey: ui.drawerKey + 1 });
}

// Modale de confirmation. `fields` permet d'exiger un motif : aucune sanction
// ne part sans justification écrite, c'est ce qui rend le journal exploitable.
export function ask(options) {
  return new Promise((resolve) => set({ modal: { ...options, resolve } }));
}

export function Modal({ title, text, confirmLabel, danger, fields, resolve }) {
  const refs = useRef({});
  const [err, setErr] = useState('');
  const close = (value) => { set({ modal: null }); resolve(value); };
  useEffect(() => {
    const first = (fields || [])[0];
    if (first) refs.current[first.name]?.focus?.();
  }, []);
  const [busy, setBusy] = useState(false);
  const confirm = async () => {
    const out = {};
    for (const f of fields || []) {
      const input = refs.current[f.name];
      // Champ fichier : on rend le fichier choisi (ou null).
      if (f.type === 'file') { out[f.name] = input.files[0] || null; continue; }
      // Champ image : l'image cadrée, prête à téléverser (ou null).
      if (f.type === 'image') {
        setBusy(true);
        try { out[f.name] = (await input?.result()) || null; } catch { setErr('Image illisible.'); setBusy(false); return; }
        setBusy(false);
        continue;
      }
      const v = input.value.trim();
      if (f.required && !v) { setErr(`${f.label} : ce champ est obligatoire.`); return; }
      out[f.name] = v;
    }
    close(out);
  };
  const body = (fields || []).map((f) => {
    const ref = (el) => { refs.current[f.name] = el; };
    let input;
    if (f.type === 'image') {
      input = h(ImagePicker, { handle: ref, aspect: f.aspect || 16 / 10, currentUrl: f.value || null });
    } else if (f.type === 'select') {
      input = h('select', { ref, value: f.value }, ...f.options.map((o) => h('option', { value: o.value }, o.label)));
    } else if (f.type === 'textarea') {
      input = h('textarea', { ref, placeholder: f.placeholder || '', value: f.value });
    } else {
      input = h('input', { ref, type: f.type || 'text', placeholder: f.placeholder || '', value: f.value });
    }
    return h('div', { key: f.name, style: { marginBottom: '12px' } },
      h('label', { class: 'field', text: f.label }), input);
  });
  return h('div', { class: 'modal-wrap', onclick: (e) => { if (e.target === e.currentTarget) close(null); } },
    h('div', { class: 'modal' },
      h('h3', { text: title }),
      text ? h('p', { text }) : null,
      ...body,
      h('p', { class: `msg-line err${err ? '' : ' hidden'}`, text: err }),
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn ghost', onclick: () => close(null) }, 'Annuler'),
        h('button', { class: danger ? 'btn danger' : 'btn', onclick: confirm, disabled: busy }, confirmLabel || 'Confirmer'))));
}

export function Drawer({ head, body }) {
  return h('div', { class: 'overlay', onclick: (e) => { if (e.target === e.currentTarget) closeDrawer(); } },
    h('div', { class: 'drawer' },
      h('div', { class: 'drawer-head' },
        ...head,
        h('button', { class: 'close', onclick: closeDrawer, title: 'Fermer' }, '×')),
      h('div', { class: 'drawer-body' }, ...body)));
}

// Navigation : définie par le cadre (Admin.jsx), appelée partout.
export const nav = { go: async () => {} };
export const go = (page) => nav.go(page);
