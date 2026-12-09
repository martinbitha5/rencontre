// Backoffice Zola
//
// Règle d'architecture : cette page ne fait AUCUNE écriture directe sur les
// données sensibles. Tout passe par des RPC `admin_*` côté Postgres qui
// vérifient le rôle de l'appelant et écrivent une ligne dans le journal
// d'audit. La clé utilisée ici est la clé publique : sans un compte présent
// dans `admin_users`, aucune de ces fonctions ne répond.

import { createClient } from '@supabase/supabase-js';
import { drawEventPoster, drawQrOnly, posterFileName } from './event-poster.js';

const SUPABASE_URL = 'https://sbsxgwdpdjxsrxcccwno.supabase.co';
const supabase = createClient(SUPABASE_URL, 'sb_publishable_m7L5upRFZXPIaBltmLIkAQ_P77Ij01u');

// Aperçu local : `npm run dev` puis /admin?apercu. Données fictives pour
// travailler la mise en page sans se connecter. import.meta.env.DEV vaut
// false dans la version construite : ce bloc et le fichier de données
// n'existent pas sur le site en ligne.
let previewData = null;
if (import.meta.env.DEV && new URLSearchParams(location.search).has('apercu')) {
  previewData = (await import('./admin-preview.js')).default;
}
const PREVIEW = previewData !== null;

// ---------------------------------------------------------------------------
// Outils
// ---------------------------------------------------------------------------

const $ = (id) => document.getElementById(id);

function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else if (k === 'svg') e.innerHTML = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2).toLowerCase(), v);
    else e.setAttribute(k, v);
  }
  for (const kid of kids.flat(9)) {
    if (kid === null || kid === undefined || kid === false || kid === '') continue;
    e.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return e;
}

const REASONS = {
  faux_profil: 'Faux profil',
  harcelement: 'Harcèlement',
  contenu_inapproprie: 'Contenu inapproprié',
  arnaque: 'Arnaque',
  mineur: 'Mineur suspecté',
  autre: 'Autre',
};

const STATUSES = {
  pending: ['En attente', 'orange'],
  in_review: ['En cours', 'blue'],
  actioned: ['Traité', 'green'],
  reviewed: ['Traité', 'green'],
  dismissed: ['Sans suite', 'grey'],
};

const SEVERITIES = {
  critical: ['Critique', 'red'],
  high: ['Élevée', 'orange'],
  normal: ['Normale', 'grey'],
};

const RESOLUTIONS = {
  aucune_action: 'Aucune action nécessaire',
  avertissement: 'Avertissement envoyé',
  contenu_supprime: 'Contenu supprimé',
  compte_suspendu: 'Compte suspendu',
  compte_banni: 'Compte banni',
  signale_autorites: 'Signalé aux autorités',
};

const AUDIT_LABELS = {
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
  user_unverified: 'Certification retirée',
  user_deleted: 'Compte supprimé',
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
  mail_replied: 'Courrier : réponse envoyée',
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
  forbidden_admin_only: 'Action réservée aux administrateurs.',
  reason_required: 'Le motif est obligatoire.',
  body_required: 'Le texte est obligatoire.',
  amount_required: 'Indiquez un montant différent de zéro.',
  amount_too_large: 'Montant trop élevé.',
  invalid_duration: 'Durée invalide.',
  user_not_found: 'Compte introuvable.',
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
};

function errText(error) {
  const raw = String(error?.message || error || '');
  for (const key of Object.keys(ERRORS)) if (raw.includes(key)) return ERRORS[key];
  return 'Action impossible. Réessayez ou prévenez le responsable technique.';
}

async function rpc(fn, args) {
  if (PREVIEW) {
    const fixture = previewData[fn];
    if (fixture === undefined) throw new Error(`Aperçu : pas de données fictives pour ${fn}`);
    return typeof fixture === 'function' ? fixture(args) : structuredClone(fixture);
  }
  const { data, error } = await supabase.rpc(fn, args || {});
  if (error) throw error;
  return data;
}

function photoUrl(path, bucket) {
  if (!path) return null;
  if (path.startsWith('http')) return path;
  return `${SUPABASE_URL}/storage/v1/object/public/${bucket || 'photos'}/${path}`;
}

// --- Couvertures de blog -----------------------------------------------------
// Les images partaient telles qu'elles sortaient du téléphone : la première
// couverture publiée pesait 2,2 Mo pour être affichée sur 900 px de large, et
// le blog mettait une vingtaine de secondes à la charger. On réduit et on
// réencode dans le navigateur avant l'envoi. Les transformations d'image de
// Supabase feraient ce travail côté serveur, mais elles sont réservées aux
// offres payantes (le projet répond FeatureNotEnabled).
const COVER_MAX_WIDTH = 1600;     // large de reste pour les grands écrans
const COVER_QUALITY = 0.82;       // au-delà, le poids grimpe sans gain visible
const COVER_CACHE_SECONDS = '31536000'; // un an : le nom du fichier est horodaté,
                                        // son contenu ne change jamais

function poids(octets) {
  return octets >= 1048576
    ? (octets / 1048576).toFixed(1).replace('.', ',') + ' Mo'
    : Math.round(octets / 1024) + ' Ko';
}

// Renvoie toujours quelque chose d'envoyable : si le navigateur ne sait pas
// décoder ou réencoder le fichier, on repart sur l'original. Mieux vaut une
// image lourde qu'un article sans couverture.
async function prepareCover(file) {
  const brut = { blob: file, type: file.type, ext: file.name.split('.').pop()?.toLowerCase() || 'jpg', note: '' };
  try {
    const bitmap = await createImageBitmap(file);
    const ratio = Math.min(1, COVER_MAX_WIDTH / bitmap.width);
    const width = Math.round(bitmap.width * ratio);
    const height = Math.round(bitmap.height * ratio);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d').drawImage(bitmap, 0, 0, width, height);
    bitmap.close?.();

    // WebP d'abord, JPEG si le navigateur ne le produit pas. toBlob rend null
    // quand le type demandé n'est pas géré.
    let blob = await new Promise((r) => canvas.toBlob(r, 'image/webp', COVER_QUALITY));
    let type = 'image/webp';
    let ext = 'webp';
    if (!blob) {
      blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', COVER_QUALITY));
      type = 'image/jpeg';
      ext = 'jpg';
    }
    if (!blob || blob.size >= file.size) return brut;

    return { blob, type, ext, note: ` Image réduite de ${poids(file.size)} à ${poids(blob.size)}.` };
  } catch {
    return brut;
  }
}

const dtf = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
const dtfFull = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

const fmtDate = (v) => (v ? dtf.format(new Date(v)) : '—');
const fmtFull = (v) => (v ? dtfFull.format(new Date(v)) : '—');
const nf = new Intl.NumberFormat('fr-FR');
const num = (v) => nf.format(v ?? 0);

function ago(v) {
  if (!v) return '—';
  const s = Math.floor((Date.now() - new Date(v).getTime()) / 1000);
  if (s < 60) return "à l'instant";
  if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`;
  if (s < 2592000) return `il y a ${Math.floor(s / 86400)} j`;
  return fmtDate(v);
}

function pill(label, tone) {
  return h('span', { class: `pill ${tone || 'grey'}`, text: label });
}

// --- Vignettes nettes ---------------------------------------------------------
// Les photos de profil sont stockées en grand (1 600 px, JPEG 85 %) et ne sont
// JAMAIS modifiées ici. Le problème était l'affichage : pour montrer une photo
// de 1 200 px dans un rond de 36 px, Chrome la décode « en raccourci » au
// huitième de sa taille, et ce raccourci rend certains JPEG (marqueurs de
// redémarrage, profil couleur) en mosaïque pastel. Constaté le 24/11/2026 sur
// l'avatar d'un compte dont le fichier stocké est parfaitement sain.
// L'offre Supabase actuelle ne fournit pas de vignettes redimensionnées
// (render/image : FeatureNotEnabled). On décode donc la photo en entier dans
// le navigateur, puis on la réduit en haute qualité sur un canevas, recadrée
// comme le ferait object-fit: cover. En cas d'échec, l'image d'origine.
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
        // Décodage complet : pas de raccourci au huitième.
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
function sharpImg(url, w, hgt, attrs = {}) {
  const img = h('img', { alt: '', decoding: 'async', ...attrs });
  if (!url) return img;
  makeThumb(url, w, hgt)
    .then((src) => { img.src = src; })
    .catch(() => { img.src = url; });
  return img;
}

function avatar(path, big) {
  const url = photoUrl(path);
  const cls = `avatar${big ? ' lg' : ''}`;
  if (!url) return h('div', { class: cls });
  const size = big ? 62 : 36;
  return sharpImg(url, size, size, { class: cls });
}

function toast(message, isError) {
  const t = h('div', { class: `toast${isError ? ' err' : ''}`, text: message });
  document.body.append(t);
  setTimeout(() => t.remove(), 3600);
}

function empty(text) {
  return h('div', { class: 'empty', text });
}

// Une rangée de boutons sous un intitulé : les actions se lisent par famille
// au lieu de former un tas. Un groupe sans bouton (droits insuffisants)
// disparaît entièrement.
function actionGroup(label, ...buttons) {
  const btns = buttons.filter(Boolean);
  if (!btns.length) return null;
  return h('div', { class: 'action-group' },
    h('div', { class: 'group-label', text: label }),
    h('div', { class: 'btn-row' }, ...btns));
}

// Modale de confirmation. `fields` permet d'exiger un motif : aucune sanction
// ne part sans justification écrite, c'est ce qui rend le journal exploitable.
function ask({ title, text, confirmLabel, danger, fields }) {
  return new Promise((resolve) => {
    const inputs = {};
    const body = (fields || []).map((f) => {
      let input;
      if (f.type === 'select') {
        input = h('select', {}, ...f.options.map((o) => h('option', { value: o.value }, o.label)));
      } else if (f.type === 'textarea') {
        input = h('textarea', { placeholder: f.placeholder || '' });
      } else {
        input = h('input', { type: f.type || 'text', placeholder: f.placeholder || '' });
      }
      if (f.value !== undefined) input.value = f.value;
      inputs[f.name] = input;
      return h('div', { style: { marginBottom: '12px' } },
        h('label', { class: 'field', text: f.label }), input);
    });

    const err = h('p', { class: 'msg-line err hidden' });
    const close = (value) => { wrap.remove(); resolve(value); };

    const wrap = h('div', { class: 'modal-wrap' },
      h('div', { class: 'modal' },
        h('h3', { text: title }),
        text ? h('p', { text }) : null,
        ...body,
        err,
        h('div', { class: 'btn-row' },
          h('button', { class: 'btn ghost', onclick: () => close(null) }, 'Annuler'),
          h('button', {
            class: danger ? 'btn danger' : 'btn',
            onclick: () => {
              const out = {};
              for (const f of fields || []) {
                // Champ fichier : on rend le fichier choisi (ou null).
                if (f.type === 'file') { out[f.name] = inputs[f.name].files[0] || null; continue; }
                const v = inputs[f.name].value.trim();
                if (f.required && !v) {
                  err.textContent = `${f.label} : ce champ est obligatoire.`;
                  err.classList.remove('hidden');
                  return;
                }
                out[f.name] = v;
              }
              close(out);
            },
          }, confirmLabel || 'Confirmer'))));

    wrap.addEventListener('click', (e) => { if (e.target === wrap) close(null); });
    document.body.append(wrap);
    const first = Object.values(inputs)[0];
    if (first) first.focus();
  });
}

// ---------------------------------------------------------------------------
// État
// ---------------------------------------------------------------------------

const state = {
  me: null,
  page: 'dashboard',
  dashboard: null,
  reportFilter: { status: 'open', severity: null, reason: null, search: '' },
  userFilter: { filter: 'all', search: '' },
  photoFilter: null,
  verifFilter: 'pending',
  currentPost: null,
  currentEvent: null,
  mailFolder: 'inbox',
  mailOpen: null,
};

const isOwner = () => state.me?.role === 'owner';
const isAdminPlus = () => state.me?.role === 'owner' || state.me?.role === 'admin';

// ---------------------------------------------------------------------------
// Tiroir latéral
// ---------------------------------------------------------------------------

let drawerEl = null;

function closeDrawer() {
  if (drawerEl) { drawerEl.remove(); drawerEl = null; }
}

function openDrawer(headNodes, bodyNodes) {
  closeDrawer();
  const body = h('div', { class: 'drawer-body' }, ...bodyNodes);
  drawerEl = h('div', { class: 'overlay' },
    h('div', { class: 'drawer' },
      h('div', { class: 'drawer-head' },
        ...headNodes,
        h('button', { class: 'close', onclick: closeDrawer, title: 'Fermer' }, '×')),
      body));
  drawerEl.addEventListener('click', (e) => { if (e.target === drawerEl) closeDrawer(); });
  document.body.append(drawerEl);
}

// ---------------------------------------------------------------------------
// Actions de modération (partagées entre le tiroir profil et les signalements)
// ---------------------------------------------------------------------------

async function actWarn(userId, reportId, after) {
  const v = await ask({
    title: 'Avertir ce compte',
    text: "L'avertissement est enregistré au dossier et compte dans l'historique de la personne.",
    confirmLabel: 'Enregistrer',
    fields: [{ name: 'reason', label: 'Motif', type: 'textarea', required: true, placeholder: 'Ce qui est reproché, en une phrase.' }],
  });
  if (!v) return;
  try {
    const r = await rpc('admin_warn_user', { p_user_id: userId, p_reason: v.reason, p_report_id: reportId || null });
    toast(`Avertissement enregistré (${r.warnings_count} au total).`);
    if (after) after();
  } catch (e) { toast(errText(e), true); }
}

async function actShadowban(userId, on, after) {
  const v = await ask({
    title: on ? 'Masquer ce compte' : 'Ne plus masquer ce compte',
    text: on
      ? "Le compte continue de fonctionner normalement pour son propriétaire, mais il n'apparaît plus dans Rencontres, ni dans J'aime, ni dans les soirées. Utile quand un doute existe sans preuve suffisante pour bannir."
      : 'Le compte réapparaîtra dans la découverte.',
    confirmLabel: on ? 'Masquer' : 'Retirer',
    fields: [{ name: 'reason', label: 'Motif', type: 'text', required: on }],
  });
  if (!v) return;
  try {
    await rpc('admin_set_shadowban', { p_user_id: userId, p_on: on, p_reason: v.reason || null });
    toast(on ? 'Compte masqué : les autres ne le voient plus.' : 'Le compte est de nouveau visible.');
    if (after) after();
  } catch (e) { toast(errText(e), true); }
}

async function actBan(userId, reportId, after) {
  const v = await ask({
    title: 'Suspendre ou bannir',
    text: "La personne ne peut plus se connecter ni écrire, ses conversations sont coupées et son profil disparaît de l'application.",
    confirmLabel: 'Appliquer',
    danger: true,
    fields: [
      {
        name: 'days', label: 'Durée', type: 'select', options: [
          { value: '7', label: 'Suspension de 7 jours' },
          { value: '30', label: 'Suspension de 30 jours' },
          { value: '', label: 'Bannissement définitif' },
        ],
      },
      { name: 'reason', label: 'Motif', type: 'textarea', required: true, placeholder: 'Ce qui justifie la sanction.' },
    ],
  });
  if (!v) return;
  try {
    const r = await rpc('admin_ban_user', {
      p_user_id: userId,
      p_reason: v.reason,
      p_days: v.days ? Number(v.days) : null,
      p_report_id: reportId || null,
    });
    toast(r.banned_until ? `Compte suspendu jusqu'au ${fmtDate(r.banned_until)}.` : 'Compte banni définitivement.');
    if (after) after();
  } catch (e) { toast(errText(e), true); }
}

async function actUnban(userId, after) {
  const v = await ask({
    title: 'Lever la sanction',
    text: 'Le compte redevient utilisable immédiatement.',
    confirmLabel: 'Lever',
    fields: [{ name: 'reason', label: 'Motif de la levée', type: 'text' }],
  });
  if (!v) return;
  try {
    await rpc('admin_unban_user', { p_user_id: userId, p_reason: v.reason || null });
    toast('Sanction levée.');
    if (after) after();
  } catch (e) { toast(errText(e), true); }
}

async function actNote(userId, after) {
  const v = await ask({
    title: 'Note interne',
    text: "Visible uniquement par l'équipe. Jamais montrée à l'utilisateur.",
    confirmLabel: 'Enregistrer',
    fields: [{ name: 'body', label: 'Note', type: 'textarea', required: true }],
  });
  if (!v) return;
  try {
    await rpc('admin_add_note', { p_user_id: userId, p_body: v.body });
    toast('Note enregistrée.');
    if (after) after();
  } catch (e) { toast(errText(e), true); }
}

// Message de l'équipe Zola à une seule personne (migration 092). Il arrive
// dans sa conversation « Équipe Zola », avec un push si elle le permet.
async function actTeamMessage(userId, after) {
  const v = await ask({
    title: 'Écrire au nom de l’équipe Zola',
    text: 'Le message arrive dans la conversation « Équipe Zola » de cette personne. Elle ne peut pas y répondre.',
    confirmLabel: 'Envoyer',
    fields: [
      { name: 'body', label: 'Message', type: 'textarea', required: true },
      { name: 'push', label: 'Notification sur le téléphone', type: 'select', options: [
        { value: 'yes', label: 'Oui, envoyer une notification' },
        { value: 'no', label: 'Non, juste dans l’app' },
      ] },
      { name: 'offerTitle', label: 'Titre de l’offre (facultatif : rempli, le message ouvre un écran dédié)', placeholder: 'Ex. Ton entrée offerte ce samedi' },
      { name: 'offerImage', label: 'Image de l’offre (facultatif)', type: 'file' },
      { name: 'cta', label: 'Bouton d’action (facultatif)', type: 'select', options: [
        { value: '', label: 'Pas de bouton' },
        ...TEAM_CTA_SCREENS.map((s) => ({ value: s.value, label: `Écran de l’app : ${s.label}` })),
        { value: 'web', label: 'Une page web (lien ci-dessous)' },
      ] },
      { name: 'ctaLabel', label: 'Texte du bouton (si bouton)', placeholder: 'J’en profite' },
      { name: 'ctaUrl', label: 'Lien https:// (si page web)', type: 'url', placeholder: 'https://zola-rdc.com/...' },
      { name: 'until', label: 'Retirer de l’app après le (facultatif)', type: 'datetime-local' },
    ],
  });
  if (!v) return;
  let ctaLabel = null;
  let ctaUrl = null;
  if (v.cta) {
    ctaLabel = v.ctaLabel || 'J’en profite';
    ctaUrl = v.cta === 'web' ? v.ctaUrl : v.cta;
    if (v.cta === 'web' && !/^https:\/\/\S+/.test(ctaUrl || '')) { toast(errText('cta_url_invalid'), true); return; }
  }
  const expires = v.until ? new Date(v.until) : null;
  if (expires && expires.getTime() <= Date.now()) { toast(errText('expires_in_past'), true); return; }
  if (v.offerImage && !v.offerTitle) { toast(errText('offer_title_required'), true); return; }
  try {
    const offerImageUrl = v.offerTitle && v.offerImage ? await uploadOfferImage(v.offerImage) : null;
    await rpc('admin_send_team_message', {
      p_user_id: userId,
      p_body: v.body,
      p_push: v.push !== 'no',
      p_cta_label: ctaLabel,
      p_cta_url: ctaUrl,
      p_expires_at: expires ? expires.toISOString() : null,
      p_offer_title: v.offerTitle || null,
      p_offer_image_url: offerImageUrl,
    });
    toast('Message envoyé.');
    if (after) after();
  } catch (e) { toast(errText(e), true); }
}

async function actCoins(userId, after) {
  const v = await ask({
    title: 'Ajuster le solde de pièces',
    text: "Utilisez un montant négatif pour retirer des pièces. Le mouvement apparaît dans l'historique et dans les transactions du compte.",
    confirmLabel: 'Appliquer',
    fields: [
      { name: 'amount', label: 'Montant (pièces)', type: 'number', required: true, placeholder: '100 ou -100' },
      { name: 'reason', label: 'Motif', type: 'text', required: true, placeholder: 'Geste commercial, correction dincident...' },
    ],
  });
  if (!v) return;
  try {
    const r = await rpc('admin_adjust_coins', { p_user_id: userId, p_amount: Number(v.amount), p_reason: v.reason });
    toast(`Nouveau solde : ${num(r.balance)} pièces.`);
    if (after) after();
  } catch (e) { toast(errText(e), true); }
}

// Offrir l'abonnement Incognito. Pensé pour l'équipe : un modérateur qui
// parcourt l'application en restant invisible ne devient pas lui-même une
// cible. Marche aussi comme geste commercial sur n'importe quel compte.
async function actGrantIncognito(userId, after) {
  const v = await ask({
    title: "Offrir l'abonnement Incognito",
    text: "Le profil n'apparaît plus chez les autres dans Rencontres, sans rien payer. Le mode est activé tout de suite ; la personne peut le couper depuis l'application quand elle veut. Un abonnement déjà en cours est prolongé.",
    confirmLabel: 'Offrir',
    fields: [
      {
        name: 'months', label: 'Durée offerte', type: 'select', value: '12', options: [
          { value: '1', label: '1 mois' },
          { value: '3', label: '3 mois' },
          { value: '6', label: '6 mois' },
          { value: '12', label: '12 mois' },
        ],
      },
      { name: 'reason', label: 'Motif', type: 'text', required: true, placeholder: "Membre de l'équipe de modération" },
    ],
  });
  if (!v) return;
  try {
    const r = await rpc('admin_grant_incognito', {
      p_user_id: userId, p_months: Number(v.months), p_reason: v.reason, p_activate: true,
    });
    toast(`Incognito offert jusqu'au ${fmtDate(r.incognito_until)}.`);
    if (after) after();
  } catch (e) { toast(errText(e), true); }
}

async function actRevokeIncognito(userId, after) {
  const v = await ask({
    title: "Retirer l'abonnement Incognito",
    text: 'Le profil réapparaît chez les autres dans Rencontres.',
    confirmLabel: 'Retirer',
    danger: true,
    fields: [{ name: 'reason', label: 'Motif', type: 'text' }],
  });
  if (!v) return;
  try {
    await rpc('admin_revoke_incognito', { p_user_id: userId, p_reason: v.reason || null });
    toast('Abonnement Incognito retiré.');
    if (after) after();
  } catch (e) { toast(errText(e), true); }
}

// Un abonnement dont l'échéance est passée ne compte plus.
const incognitoActive = (until) => !!until && new Date(until) > new Date();

async function actDeleteUser(userId, after) {
  const v = await ask({
    title: 'Supprimer définitivement le compte',
    text: "Suppression totale et irréversible : profil, photos, messages, matchs. À réserver aux cas où le compte n'a pas à exister (mineur avéré, doublon frauduleux). Pour tout le reste, préférez le bannissement, qui conserve les preuves.",
    confirmLabel: 'Supprimer définitivement',
    danger: true,
    fields: [{ name: 'reason', label: 'Motif', type: 'textarea', required: true }],
  });
  if (!v) return;
  try {
    await rpc('admin_delete_user', { p_user_id: userId, p_reason: v.reason });
    toast('Compte supprimé.');
    closeDrawer();
    if (after) after();
  } catch (e) { toast(errText(e), true); }
}

async function actDeletePhoto(photoId, after) {
  const v = await ask({
    title: 'Supprimer cette photo',
    text: "La photo disparaît du profil et du stockage. La personne reçoit une notification qui l'invite à en ajouter une autre. Le motif reste interne, elle ne le voit pas. L'action est tracée.",
    confirmLabel: 'Supprimer',
    danger: true,
    fields: [{ name: 'reason', label: 'Motif', type: 'text', required: true }],
  });
  if (!v) return;
  try {
    const r = await rpc('admin_delete_photo', { p_photo_id: photoId, p_reason: v.reason });
    // La miniature (même nom, suffixe _t, créée par l'app) part avec la photo.
    if (r.storage_path) {
      await supabase.storage
        .from('photos')
        .remove([r.storage_path, r.storage_path.replace(/\.jpg$/i, '_t.jpg')]);
    }
    toast('Photo supprimée.');
    if (after) after();
  } catch (e) { toast(errText(e), true); }
}

// ---------------------------------------------------------------------------
// Tiroir : fiche complète d'un compte
// ---------------------------------------------------------------------------

async function openUser(userId, fromReportId) {
  let d;
  try {
    d = await rpc('admin_user_detail', { p_user_id: userId });
  } catch (e) { toast(errText(e), true); return; }

  const p = d.profile;
  const reload = () => openUser(userId, fromReportId);

  const status = [];
  if (p.is_banned) {
    status.push(pill(p.banned_until ? `Suspendu jusqu'au ${fmtDate(p.banned_until)}` : 'Banni', 'red'));
  }
  if (p.shadowbanned) status.push(pill('Masqué', 'orange'));
  if (p.warnings_count > 0) status.push(pill(`${p.warnings_count} avertissement(s)`, 'orange'));
  if (p.is_verified) status.push(pill('Certifié', 'green'));
  if (incognitoActive(p.incognito_until)) status.push(pill('Incognito actif', 'lime'));
  if (p.is_premium) status.push(pill('Premium', 'lime'));
  if (!p.is_onboarded) status.push(pill('Profil incomplet', 'grey'));
  if (!status.length) status.push(pill('Compte en règle', 'green'));

  const head = [
    avatar(d.photos[0]?.path, true),
    h('div', {},
      h('div', { style: { fontWeight: '700', fontSize: '1.02rem' } },
        p.display_name || 'Sans nom', p.age ? `, ${p.age} ans` : ''),
      h('div', { class: 'hint' }, [p.city, p.commune].filter(Boolean).join(' · ') || 'Ville non renseignée'),
      h('div', { style: { marginTop: '6px', display: 'flex', gap: '6px', flexWrap: 'wrap' } }, ...status)),
  ];

  // Actions
  const actions = h('div', { class: 'card' },
    h('h2', { text: 'Actions' }),
    h('p', { class: 'hint' }, "Chaque action demande un motif et est gardée dans l'historique."),
    actionGroup('Sanctionner',
      h('button', { class: 'btn ghost sm', onclick: () => actWarn(userId, fromReportId, reload) }, 'Avertir'),
      p.shadowbanned
        ? h('button', { class: 'btn ghost sm', onclick: () => actShadowban(userId, false, reload) }, 'Ne plus masquer')
        : h('button', { class: 'btn ghost sm', onclick: () => actShadowban(userId, true, reload) }, 'Masquer le compte'),
      p.is_banned
        ? h('button', { class: 'btn sm', onclick: () => actUnban(userId, reload) }, 'Lever la sanction')
        : h('button', { class: 'btn danger sm', onclick: () => actBan(userId, fromReportId, reload) }, 'Suspendre ou bannir')),
    actionGroup('Gérer le compte',
      h('button', {
        class: 'btn ghost sm',
        onclick: async () => {
          try {
            await rpc('admin_set_verified', { p_user_id: userId, p_on: !p.is_verified });
            toast(p.is_verified ? 'Certification retirée.' : 'Compte certifié.');
            reload();
          } catch (e) { toast(errText(e), true); }
        },
      }, p.is_verified ? 'Retirer la certification' : 'Certifier'),
      h('button', { class: 'btn ghost sm', onclick: () => actNote(userId, reload) }, 'Ajouter une note'),
      isAdminPlus() ? h('button', { class: 'btn ghost sm', onclick: () => actTeamMessage(userId, reload) }, 'Écrire au nom de l’équipe') : ''),
    isAdminPlus() ? actionGroup('Avantages',
      h('button', { class: 'btn ghost sm', onclick: () => actCoins(userId, reload) }, 'Ajuster les pièces'),
      incognitoActive(p.incognito_until)
        ? h('button', { class: 'btn ghost sm', onclick: () => actRevokeIncognito(userId, reload) }, "Retirer l'incognito")
        : h('button', { class: 'btn ghost sm', onclick: () => actGrantIncognito(userId, reload) }, "Offrir l'incognito")) : null,
    isAdminPlus() ? actionGroup('Irréversible',
      h('button', { class: 'btn danger sm', onclick: () => actDeleteUser(userId, () => go(state.page)) }, 'Supprimer le compte')) : null,
    p.is_banned && p.ban_reason
      ? h('div', { class: 'callout red', style: { marginTop: '14px' } },
          h('b', {}, 'Motif de la sanction : '), p.ban_reason)
      : null);

  // Identité
  const identity = h('div', { class: 'card' },
    h('h2', { text: 'Identité et compte' }),
    h('dl', { class: 'kv', style: { marginTop: '10px' } },
      h('dt', {}, 'Adresse e-mail'), h('dd', { text: p.email || '—' }),
      // Identifiant public (migration 043) : le numéro qu'on communique et
      // qu'on recherche. L'UUID reste en dessous, en clé technique : il sert
      // encore à retrouver le compte dans la console Supabase, jamais à
      // identifier quelqu'un auprès des utilisateurs.
      h('dt', {}, 'Numéro du compte'),
      h('dd', {}, h('b', { style: { letterSpacing: '.06em' }, text: p.public_id || '—' })),
      h('dt', {}, 'Clé technique'),
      h('dd', { style: { fontSize: '.7rem', color: 'var(--faint)' }, text: p.user_id }),
      h('dt', {}, 'Inscription'), h('dd', { text: fmtFull(p.created_at) }),
      h('dt', {}, 'Dernière connexion'), h('dd', { text: fmtFull(p.last_sign_in_at) }),
      h('dt', {}, 'Dernière activité'), h('dd', { text: ago(p.last_active_at) }),
      h('dt', {}, 'E-mail confirmé'), h('dd', { text: p.email_confirmed_at ? 'Oui' : 'Non' }),
      h('dt', {}, 'Date de naissance'), h('dd', { text: p.birth_date ? `${fmtDate(p.birth_date)} (${p.age} ans)` : '—' }),
      h('dt', {}, 'Genre'), h('dd', { text: `${p.gender || '—'} · cherche ${p.looking_for || '—'}` }),
      h('dt', {}, 'Intention'), h('dd', { text: p.relationship_goal || '—' }),
      h('dt', {}, 'Profession'), h('dd', { text: p.job_title || '—' }),
      h('dt', {}, 'Mode incognito'), h('dd', { text: p.incognito ? 'Activé' : 'Non' }),
      h('dt', {}, 'Abonnement incognito'),
      h('dd', {
        text: incognitoActive(p.incognito_until)
          ? `Actif jusqu'au ${fmtDate(p.incognito_until)}`
          : p.incognito_until
            ? `Expiré le ${fmtDate(p.incognito_until)}`
            : 'Aucun',
      })),
    p.bio ? h('p', { class: 'hint', style: { marginTop: '12px' } }, h('b', {}, 'Bio : '), p.bio) : null);

  // Photos
  const photos = h('div', { class: 'card' },
    h('h2', { text: `Photos (${d.photos.length})` }),
    d.photos.length
      ? h('div', { class: 'photo-strip', style: { marginTop: '12px' } },
          ...d.photos.map((ph) => h('div', { class: 'photo-thumb' },
            sharpImg(photoUrl(ph.path), 88, 110),
            h('button', { onclick: () => actDeletePhoto(ph.id, reload) }, 'Supprimer'))))
      : h('p', { class: 'hint', style: { marginTop: '8px' } }, 'Aucune photo.'));

  // Chiffres
  const s = d.stats;
  const stats = h('div', { class: 'card' },
    h('h2', { text: "Activité" }),
    h('dl', { class: 'kv', style: { marginTop: '10px' } },
      h('dt', {}, 'Likes envoyés'), h('dd', { text: num(s.likes_sent) }),
      h('dt', {}, 'Likes reçus'), h('dd', { text: num(s.likes_received) }),
      h('dt', {}, 'Matchs actifs'), h('dd', { text: num(s.matches) }),
      h('dt', {}, 'Messages envoyés'), h('dd', { text: num(s.messages_sent) }),
      h('dt', {}, 'Signalements reçus'), h('dd', { text: num(s.reports_against) }),
      h('dt', {}, 'Signalements déposés'), h('dd', { text: num(s.reports_filed) }),
      h('dt', {}, 'Bloqué par'), h('dd', { text: `${num(s.blocked_by_count)} personne(s)` }),
      h('dt', {}, 'Soirées'), h('dd', { text: num(s.events) }),
      h('dt', {}, 'Solde'), h('dd', { text: `${num(d.wallet.balance)} pièces` }),
      h('dt', {}, 'Dépensé au total'), h('dd', { text: `${num(d.wallet.spent_total)} pièces` })));

  // Historique
  const history = h('div', { class: 'card' },
    h('h2', { text: 'Historique de modération' }),
    d.sanctions.length
      ? h('ul', { class: 'timeline', style: { marginTop: '8px' } },
          ...d.sanctions.map((x) => h('li', {},
            h('div', {}, pill({
              warning: 'Avertissement', shadowban: 'Masquage',
              suspension: 'Suspension', ban: 'Bannissement',
            }[x.kind] || x.kind, x.kind === 'warning' ? 'orange' : 'red'),
              ' ', x.lifted_at ? pill('Levée', 'grey') : null),
            h('div', { text: x.reason }),
            h('div', { class: 'when' }, `${fmtFull(x.created_at)} · ${x.by || 'système'}`,
              x.expires_at ? ` · jusqu'au ${fmtDate(x.expires_at)}` : ''))))
      : h('p', { class: 'hint', style: { marginTop: '8px' } }, 'Aucune sanction à ce jour.'));

  // Notes
  const notes = h('div', { class: 'card' },
    h('h2', { text: 'Notes internes' }),
    d.notes.length
      ? h('ul', { class: 'timeline', style: { marginTop: '8px' } },
          ...d.notes.map((n) => h('li', {},
            h('div', { text: n.body }),
            h('div', { class: 'when' }, `${fmtFull(n.created_at)} · ${n.author || 'inconnu'}`))))
      : h('p', { class: 'hint', style: { marginTop: '8px' } }, 'Aucune note.'));

  // Signalements reçus
  const reports = h('div', { class: 'card' },
    h('h2', { text: `Signalements reçus (${d.reports.length})` }),
    d.reports.length
      ? h('ul', { class: 'timeline', style: { marginTop: '8px' } },
          ...d.reports.map((r) => h('li', {},
            h('div', {}, pill(REASONS[r.reason] || r.reason, SEVERITIES[r.severity]?.[1]),
              ' ', pill(STATUSES[r.status]?.[0] || r.status, STATUSES[r.status]?.[1])),
            r.details ? h('div', { text: r.details }) : null,
            h('div', { class: 'when' }, `${fmtFull(r.created_at)} · par ${r.reporter || 'compte supprimé'}`,
              r.resolution ? ` · ${RESOLUTIONS[r.resolution]}` : ''),
            r.match_id
              ? h('button', { class: 'btn ghost sm', style: { marginTop: '6px' }, onclick: () => openConversation(r.match_id) }, 'Lire la conversation')
              : null)))
      : h('p', { class: 'hint', style: { marginTop: '8px' } }, 'Aucun signalement.'));

  // Conversations
  const convs = h('div', { class: 'card' },
    h('h2', { text: `Conversations (${d.conversations.length})` }),
    h('p', { class: 'hint' }, "Chaque ouverture d'une conversation est enregistrée avec votre nom. N'ouvrez une conversation que pour traiter un signalement."),
    d.conversations.length
      ? h('div', { class: 'table-wrap', style: { marginTop: '10px' } },
          h('table', {},
            h('tbody', {}, ...d.conversations.slice(0, 25).map((c) => h('tr', { class: 'clickable', onclick: () => openConversation(c.match_id) },
              h('td', { 'data-l': 'Avec', text: c.other_name || 'Compte supprimé' }),
              h('td', { 'data-l': 'Messages', text: `${c.messages} message(s)` }),
              h('td', { 'data-l': 'Type' }, pill(c.status === 'pending' ? 'Invitation' : 'Match', c.status === 'pending' ? 'grey' : 'green')),
              h('td', { 'data-l': 'Ouverte', class: 'hint', text: fmtDate(c.created_at) }))))))
      : h('p', { class: 'hint', style: { marginTop: '8px' } }, 'Aucune conversation.'));

  openDrawer(head, [actions, identity, photos, stats, reports, history, notes, convs]);
}

// ---------------------------------------------------------------------------
// Tiroir : conversation
// ---------------------------------------------------------------------------

async function openConversation(matchId) {
  let c;
  try {
    c = await rpc('admin_get_conversation', { p_match_id: matchId, p_limit: 300 });
  } catch (e) { toast(errText(e), true); return; }

  const a = c.participants.a;
  const b = c.participants.b;

  const head = [
    h('div', {},
      h('div', { style: { fontWeight: '700' } }, `${a.display_name || 'Inconnu'} et ${b.display_name || 'Inconnu'}`),
      h('div', { class: 'hint' }, `${c.messages.length} message(s) · ouverte le ${fmtDate(c.match.created_at)}`)),
  ];

  const bubbles = c.messages.map((m) => {
    const mine = m.sender_id === a.user_id;
    const who = mine ? a : b;
    let content;
    if (m.kind === 'image' || m.kind === 'video') {
      content = h('a', { href: photoUrl(m.media_path, 'chat-media'), target: '_blank', rel: 'noopener' },
        m.kind === 'image' ? 'Photo envoyée (ouvrir)' : 'Vidéo envoyée (ouvrir)');
    } else if (m.kind === 'audio') {
      content = h('a', { href: photoUrl(m.media_path, 'voice'), target: '_blank', rel: 'noopener' }, 'Note vocale (écouter)');
    } else {
      content = h('div', { text: m.content });
    }
    return h('div', { class: `msg ${mine ? 'a' : 'b'}` },
      h('div', { class: 'who', text: who.display_name || 'Inconnu' }),
      content,
      h('div', { class: 'when', text: fmtFull(m.created_at) }));
  });

  openDrawer(head, [
    h('div', { class: 'card' },
      h('div', { class: 'btn-row', style: { marginBottom: '12px' } },
        h('button', { class: 'btn ghost sm', onclick: () => openUser(a.user_id) }, `Fiche de ${a.display_name || 'A'}`),
        h('button', { class: 'btn ghost sm', onclick: () => openUser(b.user_id) }, `Fiche de ${b.display_name || 'B'}`)),
      c.messages.length
        ? h('div', { class: 'msg-list' }, ...bubbles)
        : h('p', { class: 'hint' }, 'Aucun message dans cette conversation.')),
  ]);
}

// ---------------------------------------------------------------------------
// Tiroir : signalement
// ---------------------------------------------------------------------------

async function openReport(r) {
  const target = r.reported;
  const reload = async () => { closeDrawer(); await go(state.page); };

  const setStatus = async (status, resolution, notes) => {
    try {
      await rpc('admin_set_report_status', {
        p_id: r.id, p_status: status, p_resolution: resolution || null, p_notes: notes || null,
      });
      toast('Signalement mis à jour.');
      reload();
    } catch (e) { toast(errText(e), true); }
  };

  const head = [
    avatar(target.photo, true),
    h('div', {},
      h('div', { style: { fontWeight: '700', fontSize: '1.02rem' } }, REASONS[r.reason] || r.reason),
      h('div', { class: 'hint' }, `Signalé le ${fmtFull(r.created_at)}`),
      h('div', { style: { marginTop: '6px', display: 'flex', gap: '6px' } },
        pill(SEVERITIES[r.severity]?.[0] || r.severity, SEVERITIES[r.severity]?.[1]),
        pill(STATUSES[r.status]?.[0] || r.status, STATUSES[r.status]?.[1]))),
  ];

  const body = [];

  if (r.reason === 'mineur') {
    body.push(h('div', { class: 'callout red' },
      h('b', {}, 'Protection des mineurs. '),
      "Traitez ce signalement en priorité absolue, dans l'heure. Si le doute est sérieux : suspendez immédiatement le compte, conservez les preuves (ne supprimez rien avant), puis transmettez aux autorités et notez la référence ci-dessous."));
  }

  body.push(h('div', { class: 'card' },
    h('h2', { text: 'Le signalement' }),
    h('dl', { class: 'kv', style: { marginTop: '10px' } },
      h('dt', {}, 'Motif'), h('dd', { text: REASONS[r.reason] || r.reason }),
      h('dt', {}, 'Déclarant'), h('dd', { text: r.reporter?.display_name || 'Compte supprimé' }),
      h('dt', {}, 'Compte visé'), h('dd', { text: `${target.display_name || 'Sans nom'}${target.age ? `, ${target.age} ans` : ''}` }),
      h('dt', {}, 'Antécédents'), h('dd', { text: `${target.reports_count} signalement(s) au total` }),
      r.resolution ? h('dt', {}, 'Décision') : null,
      r.resolution ? h('dd', { text: RESOLUTIONS[r.resolution] || r.resolution }) : null),
    r.details
      ? h('div', { class: 'callout', style: { marginTop: '12px' } }, h('b', {}, 'Description : '), r.details)
      : h('p', { class: 'hint', style: { marginTop: '10px' } }, 'Aucune description fournie.'),
    actionGroup('Consulter',
      h('button', { class: 'btn ghost sm', onclick: () => openUser(target.user_id, r.id) }, 'Ouvrir la fiche complète'),
      r.match_id ? h('button', { class: 'btn ghost sm', onclick: () => openConversation(r.match_id) }, 'Lire la conversation') : null)));

  body.push(h('div', { class: 'card' },
    h('h2', { text: 'Décider' }),
    h('p', { class: 'hint' }, 'Une sanction clôt automatiquement les signalements ouverts contre ce compte.'),
    actionGroup('Le dossier',
      r.status === 'pending'
        ? h('button', { class: 'btn sm', onclick: () => setStatus('in_review') }, 'Prendre en charge')
        : null,
      h('button', {
        class: 'btn ghost sm',
        onclick: async () => {
          const v = await ask({
            title: 'Classer sans suite',
            text: 'À utiliser quand le signalement ne révèle aucune infraction.',
            confirmLabel: 'Classer',
            fields: [{ name: 'notes', label: 'Note interne', type: 'text' }],
          });
          if (v) setStatus('dismissed', 'aucune_action', v.notes);
        },
      }, 'Classer sans suite'),
      h('button', {
        class: 'btn ghost sm',
        onclick: async () => {
          const v = await ask({
            title: 'Marquer comme traité',
            confirmLabel: 'Enregistrer',
            fields: [
              {
                name: 'resolution', label: 'Décision prise', type: 'select', options: Object.entries(RESOLUTIONS)
                  .filter(([k]) => k !== 'signale_autorites')
                  .map(([value, label]) => ({ value, label })),
              },
              { name: 'notes', label: 'Note interne', type: 'text' },
            ],
          });
          if (v) setStatus('actioned', v.resolution, v.notes);
        },
      }, 'Marquer traité')),
    actionGroup('Sanctionner le compte visé',
      h('button', { class: 'btn ghost sm', onclick: () => actWarn(target.user_id, r.id, reload) }, 'Avertir'),
      h('button', {
        class: 'btn ghost sm',
        onclick: () => actShadowban(target.user_id, !target.shadowbanned, reload),
      }, target.shadowbanned ? 'Ne plus masquer' : 'Masquer le compte'),
      target.is_banned
        ? h('button', { class: 'btn sm', onclick: () => actUnban(target.user_id, reload) }, 'Lever la sanction')
        : h('button', { class: 'btn danger sm', onclick: () => actBan(target.user_id, r.id, reload) }, 'Suspendre ou bannir'))));

  if (r.reason === 'mineur') {
    body.push(h('div', { class: 'card' },
      h('h2', { text: 'Transmission aux autorités' }),
      h('p', { class: 'hint' },
        "À faire dès qu'il existe un soupçon sérieux d'exploitation ou d'abus sexuel d'enfant. Notez la référence du dépôt (NCMEC, police, procureur) : elle prouve que Zola a rempli son obligation."),
      r.csae_escalated_at
        ? h('div', { class: 'callout', style: { marginTop: '12px' } },
            h('b', {}, 'Déjà transmis '), `le ${fmtFull(r.csae_escalated_at)}.`)
        : h('div', { class: 'btn-row', style: { marginTop: '12px' } },
            h('button', {
              class: 'btn danger sm',
              onclick: async () => {
                const v = await ask({
                  title: 'Transmettre aux autorités',
                  text: 'Confirme que le signalement a été déposé auprès des autorités compétentes.',
                  confirmLabel: 'Confirmer la transmission',
                  danger: true,
                  fields: [{ name: 'ref', label: 'Référence du dépôt', type: 'text', required: true, placeholder: 'Ex. NCMEC-2026-000123' }],
                });
                if (!v) return;
                try {
                  await rpc('admin_escalate_csae', { p_id: r.id, p_ref: v.ref });
                  toast('Transmission enregistrée.');
                  reload();
                } catch (e) { toast(errText(e), true); }
              },
            }, 'Enregistrer la transmission'))));
  }

  openDrawer(head, body);
}

// ---------------------------------------------------------------------------
// Pages
// ---------------------------------------------------------------------------

function statCard(label, value, sub, tone) {
  return h('div', { class: `stat${tone ? ` ${tone}` : ''}` },
    h('div', { class: 'label', text: label }),
    h('div', { class: 'value', text: value }),
    sub ? h('div', { class: 'sub', text: sub }) : null);
}

function barChart(series, key, label) {
  const max = Math.max(1, ...series.map((d) => d[key]));
  return h('div', { class: 'card' },
    h('h2', { text: label }),
    h('p', { class: 'hint' }, '14 derniers jours'),
    h('div', { class: 'bars' }, ...series.map((d) => h('div', {
      class: 'b',
      title: `${d.day} : ${d[key]}`,
      style: { height: `${Math.round((d[key] / max) * 100)}%` },
    }, d[key] ? h('span', { text: String(d[key]) }) : null))),
    h('div', { class: 'bars-x' }, ...series.map((d, i) => h('div', {
      text: i % 3 === 0 ? d.day.slice(8) + '/' + d.day.slice(5, 7) : '',
    }))));
}

function sectionHead(title, sub) {
  return h('div', { class: 'section-head' },
    h('h2', { text: title }),
    sub ? h('p', { class: 'hint', text: sub }) : null);
}

// Une file de travail : son nombre, ce qu'il veut dire, et un clic pour
// l'ouvrir. Une file vide passe au vert et ne réclame plus d'attention.
function queueTile({ label, value, sub, page, tone }) {
  const n = Number(value) || 0;
  return h('button', {
    type: 'button',
    class: `queue${n ? ` ${tone || 'blue'}` : ' done'}`,
    onclick: () => go(page),
  },
    h('span', { class: 'q-label', text: label }),
    h('span', { class: 'q-value', text: num(n) }),
    h('span', { class: 'q-sub', text: n ? sub : 'Rien en attente' }));
}

async function pageDashboard(root) {
  const [d, verif, mail, wait] = await Promise.all([
    rpc('admin_dashboard'),
    rpc('admin_list_verifications', { p_status: 'pending', p_limit: 1, p_offset: 0 }).catch(() => null),
    rpc('admin_inbound_mail_counts').catch(() => null),
    rpc('admin_list_waitlist', { p_limit: 1, p_offset: 0 }).catch(() => null),
  ]);
  state.dashboard = d;
  paintCounts(d);
  paintVerifCount();
  paintMailCount();

  const open = d.reports.pending + d.reports.in_review;
  const waiting = d.safety.csae_open + open + (verif?.pending || 0) + d.safety.photos_flagged + (mail?.new || 0);

  root.append(
    sectionHead('À traiter', waiting
      ? 'Les files de travail, de la plus urgente à la moins urgente. Un clic ouvre la file.'
      : 'Toutes les files sont vides. Rien ne vous attend.'),
    h('div', { class: 'queues' },
      queueTile({ label: 'Sécurité des enfants', value: d.safety.csae_open, sub: "Mineur suspecté, à traiter dans l'heure", page: 'safety', tone: 'red' }),
      queueTile({
        label: 'Signalements', value: open, page: 'reports', tone: 'orange',
        sub: d.reports.oldest_pending_hours ? `Le plus ancien attend depuis ${d.reports.oldest_pending_hours} h` : 'En attente de décision',
      }),
      queueTile({ label: 'Vérifications', value: verif?.pending, sub: 'Selfies à comparer aux photos', page: 'verifications', tone: 'blue' }),
      queueTile({ label: 'Photos', value: d.safety.photos_flagged, sub: 'Signalées par des membres', page: 'photos', tone: 'orange' }),
      queueTile({
        label: 'Courrier', value: mail?.new, page: 'mail', tone: mail?.securite_new ? 'red' : 'blue',
        sub: mail?.securite_new ? `Dont ${mail.securite_new} sur securite@` : 'Messages non traités',
      })),

    sectionHead('Communauté'),
    h('div', { class: 'grid k4' },
      statCard('Comptes', num(d.users.total), `${num(d.users.onboarded)} profils complets`),
      statCard('Actifs sur 24 h', num(d.users.active_24h), `${num(d.users.new_24h)} inscription(s) aujourd'hui`),
      statCard("Liste d'attente", wait ? num(wait.total) : '…', wait ? `${num(wait.week)} cette semaine` : 'Indisponible'),
      statCard('Soirées ouvertes', num(d.activity.events_active), 'En ce moment')),
    h('div', { class: 'grid k2', style: { marginTop: '14px' } },
      barChart(d.series, 'signups', 'Inscriptions'),
      barChart(d.series, 'reports', 'Signalements')),

    sectionHead('Activité et modération'),
    h('div', { class: 'grid k2' },
      h('div', { class: 'card' },
        h('h2', { text: 'Dernières 24 heures' }),
        h('dl', { class: 'kv stats', style: { marginTop: '10px' } },
          h('dt', {}, 'Swipes'), h('dd', { text: num(d.activity.swipes_24h) }),
          h('dt', {}, 'Matchs'), h('dd', { text: num(d.activity.matches_24h) }),
          h('dt', {}, 'Messages'), h('dd', { text: num(d.activity.messages_24h) }),
          h('dt', {}, 'Photos en ligne'), h('dd', { text: num(d.activity.photos_total) }))),
      h('div', { class: 'card' },
        h('h2', { text: 'Sanctions' }),
        h('dl', { class: 'kv stats', style: { marginTop: '10px' } },
          h('dt', {}, 'Bannissements sur 7 jours'), h('dd', { text: num(d.safety.bans_7d) }),
          h('dt', {}, 'Avertissements sur 7 jours'), h('dd', { text: num(d.safety.warnings_7d) }),
          h('dt', {}, 'Blocages entre membres, 7 jours'), h('dd', { text: num(d.safety.blocks_7d) }),
          h('dt', {}, 'Comptes bannis'), h('dd', { text: num(d.users.banned) }),
          h('dt', {}, 'Comptes masqués'), h('dd', { text: num(d.users.shadowbanned) })))));
}

function reportRow(r) {
  return h('tr', { class: 'clickable', onclick: () => openReport(r) },
    h('td', { 'data-l': 'Gravité' }, pill(SEVERITIES[r.severity]?.[0] || r.severity, SEVERITIES[r.severity]?.[1])),
    h('td', { 'data-l': 'Motif', text: REASONS[r.reason] || r.reason }),
    h('td', { 'data-l': 'Visé' }, h('div', { class: 'who-cell' }, avatar(r.reported.photo),
      h('div', {},
        h('div', { class: 'nm', text: r.reported.display_name || 'Sans nom' }),
        h('div', { class: 'meta' },
          [r.reported.age ? `${r.reported.age} ans` : null, r.reported.city].filter(Boolean).join(' · '),
          r.reported.reports_count > 1 ? ` · ${r.reported.reports_count} signalements` : '')))),
    h('td', { 'data-l': 'Compte' },
      r.reported.is_banned ? pill('Banni', 'red') : null,
      r.reported.shadowbanned ? pill('Masqué', 'orange') : null,
      !r.reported.is_banned && !r.reported.shadowbanned ? h('span', { class: 'hint' }, 'Actif') : null),
    h('td', { 'data-l': 'Déclarant', class: 'hint', text: r.reporter?.display_name || 'Compte supprimé' }),
    h('td', { 'data-l': 'Reçu', class: 'hint', text: ago(r.created_at) }),
    h('td', { 'data-l': 'Statut' }, pill(STATUSES[r.status]?.[0] || r.status, STATUSES[r.status]?.[1])));
}

function reportTable(items) {
  if (!items.length) return empty('Aucun signalement dans cette file.');
  return h('div', { class: 'table-wrap' },
    h('table', {},
      h('thead', {}, h('tr', {},
        h('th', {}, 'Gravité'), h('th', {}, 'Motif'), h('th', {}, 'Compte visé'),
        h('th', {}, 'État du compte'), h('th', {}, 'Déclarant'), h('th', {}, 'Reçu'), h('th', {}, 'Statut'))),
      h('tbody', {}, ...items.map(reportRow))));
}

async function pageReports(root) {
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

  const reasonSelect = h('select', {
    style: { maxWidth: '220px' },
    onchange: (e) => { f.reason = e.target.value || null; go('reports'); },
  },
    h('option', { value: '' }, 'Tous les motifs'),
    ...Object.entries(REASONS).map(([v, l]) => h('option', { value: v, selected: f.reason === v }, l)));

  const data = await rpc('admin_list_reports', {
    p_status: f.status, p_severity: f.severity, p_reason: f.reason,
    p_search: f.search || null, p_limit: 100, p_offset: 0,
  });

  root.append(
    h('p', { class: 'page-intro' },
      "Tous les signalements déposés depuis l'application. Les cas « mineur suspecté » remontent automatiquement en tête et sont aussi listés dans Sécurité des enfants."),
    h('div', { class: 'chips' }, ...chips),
    h('div', { class: 'form-row' },
      h('div', { style: { flex: '0 0 auto' } }, reasonSelect),
      h('div', { class: 'hint', style: { flex: '1', textAlign: 'right' } }, `${data.total} résultat(s)`)),
    h('div', { class: 'card' }, reportTable(data.items)));
}

async function pageSafety(root) {
  const data = await rpc('admin_list_reports', {
    p_status: null, p_severity: null, p_reason: 'mineur',
    p_search: null, p_limit: 200, p_offset: 0,
  });
  const open = data.items.filter((r) => r.status === 'pending' || r.status === 'in_review');
  const done = data.items.filter((r) => r.status !== 'pending' && r.status !== 'in_review');

  root.append(
    h('p', { class: 'page-intro' },
      "Zola est interdit aux moins de 18 ans. Cette file regroupe tout ce qui touche à la présence d'un mineur ou à l'exploitation d'un enfant. C'est la seule file avec un délai imposé : une heure."),
    h('div', { class: 'callout red', style: { marginBottom: '16px' } },
      h('b', {}, 'Procédure. '),
      "1. Suspendre le compte visé dès qu'il y a doute sérieux, sans attendre la preuve. ",
      "2. Ne supprimer ni photos ni messages : ce sont les preuves. ",
      "3. Transmettre aux autorités et enregistrer la référence du dépôt. ",
      "4. Une fois la transmission faite, supprimer le compte. ",
      h('a', { href: 'securite-enfants.html', target: '_blank', rel: 'noopener' }, 'Politique publique de Zola')),
    h('div', { class: 'grid k4', style: { marginBottom: '16px' } },
      statCard('En attente de traitement', num(open.length), 'Délai cible : 1 heure', open.length ? 'alert' : 'good'),
      statCard('Transmis aux autorités', num(data.items.filter((r) => r.csae_escalated_at).length)),
      statCard('Total historique', num(data.total)),
      statCard('Référent sécurité enfants', 'Martin Bitha', 'securite@zola-rdc.com')),
    h('div', { class: 'card' },
      h('h2', { text: 'À traiter' }),
      h('p', { class: 'hint' }, 'Priorité absolue sur toute autre tâche de modération.'),
      h('div', { style: { marginTop: '12px' } }, reportTable(open))),
    h('div', { class: 'card' },
      h('h2', { text: 'Dossiers clos' }),
      h('div', { style: { marginTop: '12px' } }, done.length ? reportTable(done) : empty('Aucun dossier clos.'))));
}

async function pageUsers(root) {
  const f = state.userFilter;

  const chips = [
    ['all', 'Tous'],
    ['reported', 'Signalés'],
    ['banned', 'Bannis'],
    ['shadowbanned', 'Masqués'],
    ['warned', 'Avertis'],
    ['new', 'Nouveaux (7 j)'],
    ['premium', 'Premium'],
    ['incomplete', 'Profil incomplet'],
  ].map(([value, label]) => h('button', {
    class: `chip${f.filter === value ? ' on' : ''}`,
    onclick: () => { f.filter = value; go('users'); },
  }, label));

  const data = await rpc('admin_list_users', {
    p_search: f.search || null, p_filter: f.filter, p_limit: 100, p_offset: 0,
  });

  const rows = data.items.map((u) => h('tr', { class: 'clickable', onclick: () => openUser(u.user_id) },
    h('td', { 'data-l': 'Compte' }, h('div', { class: 'who-cell' }, avatar(u.photo),
      h('div', {},
        h('div', { class: 'nm', text: u.display_name || 'Sans nom' }),
        h('div', { class: 'meta', text: [u.public_id, u.age ? `${u.age} ans` : null, u.gender, u.city].filter(Boolean).join(' · ') || 'Profil incomplet' })))),
    h('td', { 'data-l': 'État' },
      u.is_banned ? pill('Banni', 'red') : null,
      u.shadowbanned ? pill('Masqué', 'orange') : null,
      u.warnings_count ? pill(`${u.warnings_count} avert.`, 'orange') : null,
      u.is_verified ? pill('Certifié', 'green') : null,
      !u.is_banned && !u.shadowbanned && !u.warnings_count && !u.is_verified
        ? h('span', { class: 'hint' }, 'En règle') : null),
    h('td', { 'data-l': 'Signalé' }, u.open_reports ? pill(`${u.open_reports} ouvert(s)`, 'red') : h('span', { class: 'hint' }, '—')),
    h('td', { 'data-l': 'Vu', class: 'hint', text: ago(u.last_active_at) }),
    h('td', { 'data-l': 'Inscrit', class: 'hint', text: fmtDate(u.created_at) })));

  root.append(
    h('p', { class: 'page-intro' },
      "Recherchez un compte, ouvrez sa fiche, agissez. La fiche réunit l'identité, les photos, l'activité, les signalements reçus et tout l'historique de modération."),
    h('div', { class: 'chips' }, ...chips),
    h('div', { class: 'form-row' },
      h('div', { class: 'hint', style: { flex: '1', textAlign: 'right' } },
        f.search ? `${data.total} compte(s) pour « ${f.search} »` : `${data.total} compte(s)`)),
    h('div', { class: 'card' },
      data.items.length
        ? h('div', { class: 'table-wrap' }, h('table', {},
            h('thead', {}, h('tr', {},
              h('th', {}, 'Compte'), h('th', {}, 'État'), h('th', {}, 'Signalements'),
              h('th', {}, 'Vu'), h('th', {}, 'Inscrit'))),
            h('tbody', {}, ...rows)))
        : empty('Aucun compte ne correspond.')));
}

// Doit rester aligné sur draw_gesture() (migration 031). Un code inconnu
// s'affiche tel quel plutôt que de disparaître : le modérateur doit toujours
// savoir quel geste il était censé voir.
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
  if (PREVIEW) return new Map(list.filter((p) => p.startsWith('http')).map((p) => [p, p]));
  const { data } = await supabase.storage.from('verifications').createSignedUrls(list, 600);
  return new Map((data || []).filter((d) => d.signedUrl && !d.error).map((d) => [d.path, d.signedUrl]));
}

// Comparaison plein écran : le selfie à gauche, les photos du profil à droite,
// en grand et à la même hauteur. Un clic sur une image la grossit à l'endroit
// visé, pour comparer un détail (grain de beauté, oreilles, ligne des cheveux).
function zoomStage(img) {
  const stage = h('div', { class: 'cmp-stage' }, img);
  const aim = (e) => {
    const r = stage.getBoundingClientRect();
    img.style.transformOrigin = `${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`;
  };
  stage.addEventListener('click', (e) => { aim(e); stage.classList.toggle('zoomed'); });
  stage.addEventListener('mousemove', (e) => { if (stage.classList.contains('zoomed')) aim(e); });
  stage.reset = () => stage.classList.remove('zoomed');
  return stage;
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

function openCompare({ selfie, photos, name, gesture, gestureCode, pending, onDecide }) {
  let idx = 0;
  const selfieStage = selfie
    ? zoomStage(h('img', { src: selfie, alt: 'Selfie envoyé' }))
    : h('div', { class: 'cmp-stage cmp-empty' }, 'Selfie supprimé après examen');

  const photo = h('img', { alt: 'Photo du profil' });
  const photoStage = photos.length ? zoomStage(photo) : h('div', { class: 'cmp-stage cmp-empty' }, 'Aucune photo de profil.');
  const counter = h('span', { class: 'cmp-count' });
  const thumbs = photos.map((url, i) => h('button', { class: 'cmp-thumb', title: `Photo ${i + 1}`, onclick: () => show(i) },
    sharpImg(url, 56, 70)));

  function show(i) {
    if (!photos.length) return;
    idx = (i + photos.length) % photos.length;
    photo.src = photos[idx];
    photoStage.reset();
    counter.textContent = `${idx + 1} / ${photos.length}`;
    thumbs.forEach((t, j) => t.classList.toggle('on', j === idx));
  }

  const onKey = (e) => {
    if (document.querySelector('.modal-wrap')) return; // une confirmation est ouverte
    if (e.key === 'Escape') { e.stopImmediatePropagation(); close(); }
    else if (e.key === 'ArrowRight') show(idx + 1);
    else if (e.key === 'ArrowLeft') show(idx - 1);
  };
  const prevOverflow = document.body.style.overflow;
  const close = () => {
    document.removeEventListener('keydown', onKey, true);
    document.body.style.overflow = prevOverflow;
    wrap.remove();
  };

  const decide = async (approve) => { if (await onDecide(approve)) close(); };
  const many = photos.length > 1;

  const wrap = h('div', { class: 'cmp-wrap', role: 'dialog', 'aria-label': `Comparer ${name}` },
    h('div', { class: 'cmp-top' },
      h('div', { class: 'cmp-title' },
        h('b', { text: name }),
        h('span', { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
          gestureImg(gestureCode, 34),
          h('span', {}, h('span', { class: 'cmp-muted' }, 'Geste demandé '), gesture))),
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
        ? h('div', { class: 'btn-row' },
            h('button', { class: 'btn danger', onclick: () => decide(false) }, 'Refuser'),
            h('button', { class: 'btn', onclick: () => decide(true) }, 'Valider'))
        : null));

  document.addEventListener('keydown', onKey, true);
  document.body.style.overflow = 'hidden';
  document.body.append(wrap);
  show(0);
}

async function pageVerifications(root) {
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

    return h('div', { class: 'card' },
      h('div', { style: { display: 'flex', gap: '14px', alignItems: 'flex-start', flexWrap: 'wrap' } },
        h('div', {},
          h('div', { class: 'hint', style: { marginBottom: '4px', fontWeight: '700' } }, 'Selfie envoyé'),
          url
            ? h('img', {
                src: url, alt: 'Selfie envoyé', title: 'Voir en plein écran', onclick: compare,
                style: { width: '170px', height: '215px', objectFit: 'cover', borderRadius: '12px', background: '#f7e4ee', cursor: 'zoom-in' },
              })
            : h('div', {
                class: 'hint',
                style: {
                  width: '170px', height: '215px', borderRadius: '12px', background: '#faf1f6',
                  display: 'grid', placeItems: 'center', textAlign: 'center', padding: '10px',
                },
              }, 'Selfie supprimé après examen')),
        h('div', { style: { flex: '1 1 260px', minWidth: 0 } },
          h('div', { class: 'hint', style: { marginBottom: '4px', fontWeight: '700' } }, 'Photos du profil'),
          h('div', { class: 'photo-strip' },
            ...(photos.length
              ? photos.slice(0, 4).map((p) => sharpImg(p, 104, 132, {
                  title: 'Voir en plein écran', onclick: compare,
                  style: { width: '104px', height: '132px', objectFit: 'cover', borderRadius: '10px', background: '#f7e4ee', cursor: 'zoom-in' },
                }))
              : [h('span', { class: 'hint' }, 'Aucune photo de profil.')])))),

      h('div', { style: { marginTop: '14px' } },
        h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' } },
          h('b', { text: `${u.display_name || 'Sans nom'}${u.age ? `, ${u.age} ans` : ''}` }),
          u.city ? h('span', { class: 'hint', text: u.city }) : null,
          u.is_verified ? pill('Déjà vérifié', 'green') : null,
          u.is_banned ? pill('Banni', 'red') : null,
          v.status === 'approved' ? pill('Validée', 'green') : null,
          v.status === 'rejected' ? pill('Refusée', 'grey') : null),
        h('div', { class: 'hint', style: { marginTop: '2px' } },
          `Demande reçue ${ago(v.created_at)}`,
          v.reviewed_at ? ` · traitée ${ago(v.reviewed_at)}` : ''),
        h('div', { class: 'callout', style: { marginTop: '10px', display: 'flex', alignItems: 'center', gap: '10px' } },
          gestureImg(v.gesture, 44),
          h('span', {}, h('b', {}, 'Geste demandé : '), gesture)),
        v.reject_reason
          ? h('div', { class: 'hint', style: { marginTop: '8px' } }, `Motif du refus : ${v.reject_reason}`)
          : null,
        h('div', { class: 'btn-row', style: { marginTop: '12px' } },
          h('button', { class: 'btn ghost sm', onclick: compare }, 'Comparer en plein écran'),
          h('button', { class: 'btn ghost sm', onclick: () => openUser(u.user_id) }, 'Fiche du compte'),
          v.status === 'pending' ? h('button', { class: 'btn sm', onclick: () => decide(true) }, 'Valider') : null,
          v.status === 'pending' ? h('button', { class: 'btn danger sm', onclick: () => decide(false) }, 'Refuser') : null)));
  }));

  root.append(
    h('p', { class: 'page-intro' },
      "La personne prend un selfie en reproduisant un geste tiré au sort par l'application. Comparez-le aux photos du profil : c'est le même visage, et le geste est bien celui demandé ? Alors validez. Le selfie est supprimé dès la décision, on ne conserve pas de données biométriques."),
    h('div', { class: 'chips' }, ...chips),
    h('p', { class: 'hint', style: { marginBottom: '12px' } },
      `${data.total} demande(s) · ${data.pending} en attente`),
    cards.length ? h('div', { class: 'grid' }, ...cards) : h('div', { class: 'card' }, empty('Aucune demande dans cette file.')));
}

async function pagePhotos(root) {
  const data = await rpc('admin_list_photos', { p_status: state.photoFilter, p_limit: 120, p_offset: 0 });

  const chips = [
    [null, 'Toutes'],
    ['flagged', 'Signalées'],
    ['approved', 'Validées'],
  ].map(([value, label]) => h('button', {
    class: `chip${state.photoFilter === value ? ' on' : ''}`,
    onclick: () => { state.photoFilter = value; go('photos'); },
  }, label));

  const cards = data.items.map((p) => h('div', { class: 'card', style: { padding: '10px' } },
    sharpImg(photoUrl(p.path), 280, 190, {
      style: { width: '100%', height: '190px', objectFit: 'cover', borderRadius: '10px', background: '#f7e4ee' },
    }),
    h('div', { style: { marginTop: '8px', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } },
      h('b', { style: { fontSize: '.85rem' }, text: p.display_name || 'Sans nom' }),
      p.age ? h('span', { class: 'hint', text: `${p.age} ans` }) : null,
      p.is_banned ? pill('Banni', 'red') : null,
      p.status === 'flagged' ? pill('Signalée', 'orange') : null,
      p.open_reports ? pill(`${p.open_reports} signalement(s)`, 'red') : null),
    h('div', { class: 'hint', style: { marginTop: '2px' }, text: `Ajoutée ${ago(p.created_at)}` }),
    h('div', { class: 'btn-row', style: { marginTop: '10px' } },
      h('button', { class: 'btn ghost sm', onclick: () => openUser(p.user_id) }, 'Fiche'),
      h('button', {
        class: 'btn ghost sm',
        onclick: async () => {
          try {
            await rpc('admin_flag_photo', { p_photo_id: p.id, p_status: p.status === 'flagged' ? 'approved' : 'flagged' });
            toast(p.status === 'flagged' ? 'Photo validée.' : 'Photo signalée.');
            go('photos');
          } catch (e) { toast(errText(e), true); }
        },
      }, p.status === 'flagged' ? 'Valider' : 'Signaler'),
      h('button', { class: 'btn danger sm', onclick: () => actDeletePhoto(p.id, () => go('photos')) }, 'Supprimer'))));

  root.append(
    h('p', { class: 'page-intro' },
      "Les photos les plus récentes en premier. Marquez « signalée » ce qui demande un deuxième avis, supprimez ce qui viole les règles. La suppression retire aussi le fichier du stockage."),
    h('div', { class: 'chips' }, ...chips),
    h('p', { class: 'hint', style: { marginBottom: '12px' } }, `${data.total} photo(s)`),
    data.items.length
      ? h('div', { class: 'grid k4' }, ...cards)
      : h('div', { class: 'card' }, empty('Aucune photo.')));
}

async function pageConversation(root) {
  const input = h('input', { type: 'text', placeholder: 'Numéro de la conversation' });

  const recent = await rpc('admin_list_reports', {
    p_status: null, p_severity: null, p_reason: null, p_search: null, p_limit: 60, p_offset: 0,
  });
  const withConv = recent.items.filter((r) => r.match_id);

  root.append(
    h('p', { class: 'page-intro' },
      "Les conversations sont privées. On ne les ouvre que pour traiter un signalement, et chaque ouverture est enregistrée avec le nom de celui qui l'a faite."),
    h('div', { class: 'card' },
      h('h2', { text: 'Ouvrir une conversation' }),
      h('p', { class: 'hint' }, "Plus simple : depuis la fiche d'un compte ou depuis un signalement, cliquez sur « Lire la conversation », sans rien copier."),
      h('div', { class: 'form-row', style: { marginTop: '12px', marginBottom: '0' } },
        h('div', {}, input),
        h('div', { style: { flex: '0 0 auto' } },
          h('button', {
            class: 'btn', onclick: () => {
              const v = input.value.trim();
              if (v) openConversation(v);
            },
          }, 'Ouvrir')))),
    h('div', { class: 'card' },
      h('h2', { text: 'Signalements avec conversation jointe' }),
      h('p', { class: 'hint' }, "Quand la personne signale depuis un chat, l'application joint la conversation au dossier."),
      withConv.length
        ? h('div', { class: 'table-wrap', style: { marginTop: '12px' } }, h('table', {},
            h('tbody', {}, ...withConv.map((r) => h('tr', { class: 'clickable', onclick: () => openConversation(r.match_id) },
              h('td', {}, pill(REASONS[r.reason] || r.reason, SEVERITIES[r.severity]?.[1])),
              h('td', { text: r.reported.display_name || 'Sans nom' }),
              h('td', { class: 'hint', text: `signalé par ${r.reporter?.display_name || 'compte supprimé'}` }),
              h('td', { class: 'hint', text: ago(r.created_at) }))))))
        : empty('Aucun signalement avec conversation jointe.')));
}

async function pageEconomy(root) {
  const d = await rpc('admin_economy', { p_limit: 60, p_offset: 0, p_kind: null });

  const KINDS = {
    welcome: 'Bonus de bienvenue', recharge: 'Recharge', like_back: 'Like retour',
    dm: 'Message direct', event: 'Entrée soirée', admin: 'Ajustement admin', filter: 'Filtre payant',
    reward: 'Récompense', expire: 'Pièces expirées',
  };

  const CONFIG_LABELS = {
    like_back_cost: 'Liker en retour depuis Activité',
    dm_cost: 'Message direct après le quota gratuit',
    free_dm_quota: 'Messages directs offerts (au total)',
    welcome_coins: 'Bonus de bienvenue à l’inscription',
    incognito_cost: 'Mode incognito',
    filter_online_cost: 'Filtre « profils en ligne »',
    filter_goals_cost: 'Filtre « intentions »',
    filter_dm_cost: 'Filtre « messages directs »',
    pack_prestige_days: 'Validité des pièces du pack Prestige',
    reward_verify_account: 'Prime — compte vérifié',
    reward_share_app: "Prime — partage de l'application",
    reward_referral: 'Prime — filleul vérifié',
  };

  // Toutes les clés sont en pièces, sauf celles-ci.
  const CONFIG_UNITS = { free_dm_quota: 'messages', pack_prestige_days: 'jours' };

  root.append(
    h('p', { class: 'page-intro' },
      "Les pièces sont la monnaie de l'application. Les prix ci-dessous s'appliquent automatiquement dans l'application."),
    h('div', { class: 'grid k4' },
      statCard('En circulation', num(d.totals.circulating), `${num(d.totals.wallets)} portefeuille(s)`),
      statCard('Dépensées (30 j)', num(d.totals.spent_30d)),
      statCard('Créditées (30 j)', num(d.totals.granted_30d)),
      statCard('Prix du like retour', num(d.config.like_back_cost || 0), 'pièces')),
    h('div', { class: 'grid k2', style: { marginTop: '16px' } },
      h('div', { class: 'card' },
        h('h2', { text: 'Répartition sur 30 jours' }),
        d.by_kind.length
          ? h('div', { class: 'table-wrap', style: { marginTop: '10px' } }, h('table', {},
              h('thead', {}, h('tr', {}, h('th', {}, 'Type'), h('th', {}, 'Opérations'), h('th', {}, 'Volume'))),
              h('tbody', {}, ...d.by_kind.map((k) => h('tr', {},
                h('td', { 'data-l': 'Type', text: KINDS[k.kind] || k.kind }),
                h('td', { 'data-l': 'Opérations', text: num(k.count) }),
                h('td', { 'data-l': 'Volume', text: num(k.volume) }))))))
          : empty('Aucune opération récente.')),
      h('div', { class: 'card' },
        h('h2', { text: 'Plus gros dépensiers (30 j)' }),
        d.top_spenders.length
          ? h('div', { class: 'table-wrap', style: { marginTop: '10px' } }, h('table', {},
              h('tbody', {}, ...d.top_spenders.map((s) => h('tr', { class: 'clickable', onclick: () => openUser(s.user_id) },
                h('td', { text: s.display_name || 'Sans nom' }),
                h('td', { text: `${num(s.spent)} pièces` }))))))
          : empty('Aucune dépense.'))),
    h('div', { class: 'card' },
      h('h2', { text: 'Tarifs en vigueur' }),
      h('p', { class: 'hint' }, "Ces tarifs ne se changent pas depuis cette page : demandez au responsable technique, pour éviter toute erreur de prix."),
      h('div', { class: 'table-wrap', style: { marginTop: '10px' } }, h('table', {},
        h('tbody', {}, ...Object.entries(d.config).map(([k, v]) => h('tr', {},
          h('td', {}, h('b', { text: CONFIG_LABELS[k] || k })),
          h('td', { text: `${num(v)} ${CONFIG_UNITS[k] || 'pièces'}` }))))))),
    h('div', { class: 'card' },
      h('h2', { text: 'Dernières transactions' }),
      d.items.length
        ? h('div', { class: 'table-wrap', style: { marginTop: '10px' } }, h('table', {},
            h('thead', {}, h('tr', {},
              h('th', {}, 'Quand'), h('th', {}, 'Compte'), h('th', {}, 'Type'),
              h('th', {}, 'Montant'), h('th', {}, 'Solde'))),
            h('tbody', {}, ...d.items.map((t) => h('tr', { class: 'clickable', onclick: () => openUser(t.user_id) },
              h('td', { 'data-l': 'Quand', class: 'hint', text: fmtFull(t.created_at) }),
              h('td', { 'data-l': 'Compte', text: t.display_name || 'Sans nom' }),
              h('td', { 'data-l': 'Type', text: KINDS[t.kind] || t.kind }),
              h('td', { 'data-l': 'Montant', style: { color: t.amount < 0 ? '#dc2626' : '#16a34a', fontWeight: '600' }, text: `${t.amount > 0 ? '+' : ''}${num(t.amount)}` }),
              h('td', { 'data-l': 'Solde', class: 'hint', text: num(t.balance) }))))))
        : empty('Aucune transaction.')));
}

async function pageAudit(root) {
  const data = await rpc('admin_list_audit', { p_limit: 200, p_offset: 0, p_action: null });

  root.append(
    h('p', { class: 'page-intro' },
      "Tout ce que l'équipe a fait, avec la date, le motif et le nom de la personne, y compris la simple lecture d'une conversation. Cet historique ne peut être ni modifié ni effacé."),
    h('div', { class: 'card' },
      data.items.length
        ? h('div', { class: 'table-wrap' }, h('table', {},
            h('thead', {}, h('tr', {},
              h('th', {}, 'Quand'), h('th', {}, 'Action'), h('th', {}, 'Cible'),
              h('th', {}, 'Motif'), h('th', {}, 'Par'))),
            h('tbody', {}, ...data.items.map((a) => h('tr', {
              class: a.target_user_id ? 'clickable' : '',
              onclick: () => a.target_user_id && openUser(a.target_user_id),
            },
              h('td', { 'data-l': 'Quand', class: 'hint', text: fmtFull(a.created_at) }),
              h('td', { 'data-l': 'Action' }, pill(AUDIT_LABELS[a.action] || a.action,
                a.action.includes('ban') || a.action.includes('deleted') ? 'red'
                  : a.action.includes('csae') ? 'red'
                  : a.action.includes('warn') ? 'orange' : 'grey')),
              h('td', { 'data-l': 'Cible', text: a.target_name || a.metadata?.name || (a.target_id ? a.target_id.slice(0, 8) : '—') }),
              h('td', { 'data-l': 'Motif', class: 'hint', text: a.reason || '—' }),
              h('td', { 'data-l': 'Par', class: 'hint', text: a.actor }))))))
        : empty('Aucune action enregistrée pour le moment.')));
}

async function pageTeam(root) {
  const admins = await rpc('admin_list_admins');

  const ROLES = { owner: 'Propriétaire', admin: 'Administrateur', moderator: 'Modérateur' };

  const rows = admins.map((a) => h('tr', {},
    h('td', { 'data-l': 'Membre' },
      h('div', { class: 'nm', text: a.full_name || a.email }),
      h('div', { class: 'meta hint', text: a.full_name ? a.email : '' })),
    h('td', { 'data-l': 'Rôle' }, pill(ROLES[a.role] || a.role, a.role === 'owner' ? 'lime' : 'grey')),
    h('td', { 'data-l': 'Accès' }, a.is_active ? pill('Actif', 'green') : pill('Désactivé', 'grey')),
    h('td', { 'data-l': 'Incognito' },
      incognitoActive(a.incognito_until)
        ? h('div', {},
            pill(a.incognito_on ? 'Actif' : 'Offert, éteint', 'lime'),
            h('div', { class: 'hint', text: `jusqu'au ${fmtDate(a.incognito_until)}` }))
        : isAdminPlus()
          ? h('button', {
              class: 'btn ghost sm',
              onclick: () => actGrantIncognito(a.user_id, () => go('team')),
            }, 'Offrir')
          : h('span', { class: 'hint' }, 'Aucun')),
    h('td', { 'data-l': 'Activité', class: 'hint', text: `${a.actions_30d} action(s) sur 30 j` }),
    h('td', { 'data-l': 'Connexion', class: 'hint', text: a.last_sign_in_at ? ago(a.last_sign_in_at) : 'jamais' }),
    h('td', {}, isOwner() && a.user_id !== state.me.user_id
      ? h('div', { class: 'btn-row' },
          h('button', {
            class: 'btn ghost sm',
            onclick: async () => {
              const v = await ask({
                title: 'Changer le rôle',
                text: `Modérateur : signalements, sanctions, photos. Administrateur : en plus, l'économie et la suppression de comptes. Propriétaire : en plus, la gestion de l'équipe.`,
                confirmLabel: 'Enregistrer',
                fields: [{
                  name: 'role', label: 'Rôle', type: 'select',
                  options: Object.entries(ROLES).map(([value, label]) => ({ value, label })), value: a.role,
                }],
              });
              if (!v) return;
              try { await rpc('admin_set_admin_role', { p_user_id: a.user_id, p_role: v.role }); toast('Rôle modifié.'); go('team'); }
              catch (e) { toast(errText(e), true); }
            },
          }, 'Rôle'),
          h('button', {
            class: 'btn ghost sm',
            onclick: async () => {
              try {
                await rpc('admin_set_admin_active', { p_user_id: a.user_id, p_active: !a.is_active });
                toast(a.is_active ? 'Accès désactivé.' : 'Accès réactivé.');
                go('team');
              } catch (e) { toast(errText(e), true); }
            },
          }, a.is_active ? 'Désactiver' : 'Réactiver'),
          h('button', {
            class: 'btn danger sm',
            onclick: async () => {
              const v = await ask({
                title: "Retirer de l'équipe",
                text: "Le compte utilisateur reste, seul son accès à cet espace d'administration est retiré.",
                confirmLabel: 'Retirer', danger: true,
              });
              if (!v) return;
              try { await rpc('admin_remove_admin', { p_user_id: a.user_id }); toast('Retiré.'); go('team'); }
              catch (e) { toast(errText(e), true); }
            },
          }, 'Retirer'))
      : h('span', { class: 'hint' }, a.user_id === state.me.user_id ? 'Vous' : '—'))));

  root.append(
    h('p', { class: 'page-intro' },
      "Trois rôles. Modérateur : signalements, sanctions, photos, conversations. Administrateur : en plus, l'économie et la suppression définitive de comptes. Propriétaire : en plus, la gestion de l'équipe."),
    h('div', { class: 'callout', style: { marginBottom: '16px' } },
      h('b', {}, "Incognito offert. "),
      "Un modérateur qui utilise l'application avec son vrai compte finit par être reconnu, puis pris à partie. Offrez-lui l'abonnement Incognito : son profil n'apparaît plus chez les autres, et lui continue de tout voir."),
    isOwner()
      ? h('div', { class: 'card' },
          h('h2', { text: 'Ajouter un membre' }),
          h('p', { class: 'hint' }, "La personne doit déjà avoir un compte Zola créé avec cette adresse e-mail."),
          h('div', { class: 'form-row', style: { marginTop: '12px', marginBottom: '0' } },
            h('div', {}, h('label', { class: 'field' }, 'Adresse e-mail'), h('input', { type: 'email', id: 'new-admin-email' })),
            h('div', { style: { maxWidth: '190px' } }, h('label', { class: 'field' }, 'Rôle'),
              h('select', { id: 'new-admin-role' },
                h('option', { value: 'moderator' }, 'Modérateur'),
                h('option', { value: 'admin' }, 'Administrateur'),
                h('option', { value: 'owner' }, 'Propriétaire'))),
            h('div', { style: { maxWidth: '200px' } }, h('label', { class: 'field' }, 'Nom (optionnel)'),
              h('input', { type: 'text', id: 'new-admin-name' })),
            h('div', { style: { flex: '0 0 auto' } }, h('button', {
              class: 'btn',
              onclick: async () => {
                const email = $('new-admin-email').value.trim();
                if (!email) { toast('Indiquez une adresse e-mail.', true); return; }
                try {
                  await rpc('admin_add_admin', {
                    p_email: email,
                    p_role: $('new-admin-role').value,
                    p_full_name: $('new-admin-name').value.trim() || null,
                  });
                  toast('Membre ajouté.');
                  go('team');
                } catch (e) { toast(errText(e), true); }
              },
            }, 'Ajouter'))))
      : null,
    h('div', { class: 'card' },
      h('div', { class: 'table-wrap' }, h('table', {},
        h('thead', {}, h('tr', {},
          h('th', {}, 'Membre'), h('th', {}, 'Rôle'), h('th', {}, 'Accès'), h('th', {}, 'Incognito'),
          h('th', {}, 'Activité'), h('th', {}, 'Dernière connexion'), h('th', {}, ''))),
        h('tbody', {}, ...rows)))));
}

// ---------------------------------------------------------------------------
// Soirées
// ---------------------------------------------------------------------------

// L'accès est ouvert si la soirée est active ET que la fin n'est pas passée.
// Ce sont exactement les deux conditions vérifiées par scan_event().
const accessOpen = (ev) => ev.is_active && (!ev.ends_at || new Date(ev.ends_at) > new Date());

// Plafond par transaction de l'accepteur (Interswitch, via MultiPay). Au-delà,
// le portail ne rend pas la page de paiement : il répond responseCode Z1 et
// affiche « Incorrect Transaction », un message qui accuse les coordonnées
// bancaires alors que le refus porte sur le montant. Sans cet avertissement,
// le prix impayable ne se découvre qu'à l'entrée, par le client.
//
// Mesuré le 2026-07-31 sur le marchand SANDBOX MX228251 en rejouant l'appel
// POST /collections/w/pay : 490 000 CDF passe, 500 000 non, bascule vers
// 496 000. À RECONFIRMER auprès de MultiPay le jour où les identifiants
// marchand LIVE sont posés : le plafond d'un vrai marchand n'est pas celui
// d'un marchand de démonstration.
// Depuis le passage à pawaPay (27/11/2026), les plafonds sont ceux de
// l'opérateur le plus restrictif de chaque pays, lus dans la configuration
// active du compte sandbox : 1 000 000 CDF (Orange, M-Pesa) et
// 1 000 000 XAF (MTN). À relire sur le compte LIVE.
const MAX_ENTRY = { CDF: 1000000, XAF: 1000000 };
// Conservé pour les libellés existants.
const MAX_ENTRY_CDF = MAX_ENTRY.CDF;

// Devise d'une soirée : CDF (RDC) ou XAF (Congo-Brazzaville). price_cdf porte
// le montant dans cette devise malgré son nom (migration 075).
const evCur = (ev) => (ev && ev.currency === 'XAF' ? 'XAF' : 'CDF');

// Pays d'une soirée. Il fixe la monnaie et les opérateurs Mobile Money
// proposés à l'entrée. Toutes les villes du pays sont couvertes, il n'y a
// pas de ville à choisir. Stocké dans events.currency (CDF ou XAF).
const EVENT_COUNTRIES = {
  CDF: { label: 'RDC (Kinshasa)', short: 'RDC', operators: 'Airtel Money, Orange Money ou M-Pesa', money: 'francs congolais' },
  XAF: { label: 'Congo-Brazzaville', short: 'Congo-Brazzaville', operators: 'MTN Mobile Money ou Airtel Money', money: 'francs CFA' },
};
const countryOf = (ev) => EVENT_COUNTRIES[evCur(ev)];

function countrySelect(selected) {
  return h('select', {},
    ...Object.entries(EVENT_COUNTRIES).map(([cur, c]) =>
      h('option', { value: cur, selected: cur === selected ? 'selected' : null }, c.label)));
}

const paymentSentence = (cur) =>
  `Paiement en ${EVENT_COUNTRIES[cur].money} (${cur}) par ${EVENT_COUNTRIES[cur].operators}.`;

// Avertit et laisse trancher plutôt que de bloquer : le plafond ci-dessus est
// une mesure, pas une règle du produit, et il changera en LIVE.
function priceAccepted(amount, currency = 'CDF') {
  const max = MAX_ENTRY[currency] ?? MAX_ENTRY.CDF;
  if (amount <= max) return true;
  return confirm(
    `${num(amount)} ${currency} dépasse le plafond connu du service de paiement (${num(max)} ${currency} par transaction).\n\n` +
    "Au-delà, l'opérateur refuse le paiement et le client ne peut pas payer son entrée.\n\n" +
    'Enregistrer ce prix quand même ?',
  );
}

function toLocalInput(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

async function pageEvents(root) {
  const { data: events, error } = PREVIEW
    ? { data: structuredClone(previewData.events), error: null }
    : await supabase
      .from('events')
      .select('id, name, price_cdf, currency, qr_token, is_active, ends_at, created_at, partner_id')
      .order('created_at', { ascending: false });

  if (error) { root.append(h('div', { class: 'card' }, empty('Erreur de chargement des soirées.'))); return; }

  const counts = {};
  const { data: attendees } = PREVIEW ? { data: [] } : await supabase.from('event_attendees').select('event_id');
  for (const a of attendees ?? []) counts[a.event_id] = (counts[a.event_id] ?? 0) + 1;

  const name = h('input', { type: 'text', maxlength: '80', placeholder: 'Soirée Zola au Fleuve Congo' });
  const price = h('input', { type: 'number', min: '0', step: '100', placeholder: '10000' });
  // Le pays fixe la monnaie et les opérateurs proposés à l'entrée. Toutes
  // les villes du pays sont couvertes.
  const country = countrySelect('CDF');
  const priceLabel = h('label', { class: 'field' });
  const paymentHint = h('p', { class: 'hint', style: { margin: '10px 0 0' } });
  const refreshCountry = () => {
    priceLabel.textContent = `Prix d'entrée en ${country.value}`;
    paymentHint.textContent = paymentSentence(country.value);
  };
  country.addEventListener('change', refreshCountry);
  refreshCountry();
  const ends = h('input', { type: 'datetime-local' });

  const create = async () => {
    if (!name.value.trim()) { toast('Le nom est obligatoire.', true); return; }
    const p = parseInt(price.value, 10);
    const cur = country.value === 'XAF' ? 'XAF' : 'CDF';
    if (!Number.isFinite(p) || p < 0) { toast(`Indiquez un prix en ${cur} (0 = entrée libre).`, true); return; }
    if (!priceAccepted(p, cur)) return;
    const { data: { session } } = await supabase.auth.getSession();
    const { data, error: err } = await supabase.from('events').insert({
      name: name.value.trim(), price_cdf: p, currency: cur,
      ends_at: ends.value ? new Date(ends.value).toISOString() : null,
      created_by: session?.user?.id ?? null,
    }).select('*').single();
    if (err) { toast('Création impossible.', true); return; }
    toast('Soirée créée.');
    openEventDetail(data, 0);
  };

  const rows = (events || []).map((ev) => {
    const open = accessOpen(ev);
    return h('tr', { class: 'clickable', onclick: () => openEventDetail(ev, counts[ev.id] ?? 0) },
      h('td', { 'data-l': 'Soirée' }, h('b', { text: ev.name })),
      h('td', { 'data-l': 'Pays', text: countryOf(ev).short }),
      h('td', { 'data-l': 'Entrée', text: ev.price_cdf > 0 ? `${num(ev.price_cdf)} ${evCur(ev)}` : 'Entrée libre' }),
      h('td', { 'data-l': 'Présents', text: `${counts[ev.id] ?? 0} participant(s)` }),
      h('td', { 'data-l': 'Fin', class: 'hint', text: ev.ends_at ? `fin ${fmtFull(ev.ends_at)}` : 'sans date de fin' }),
      h('td', { 'data-l': 'Accès' }, pill(open ? 'Accès ouvert' : 'Accès fermé', open ? 'green' : 'grey')));
  });

  root.append(
    h('p', { class: 'page-intro' },
      "Une soirée, un code QR. Il faut un compte Zola pour scanner : c'est le passe. Le scan ouvre le portail de paiement au prix fixé ici, par Mobile Money et avec les opérateurs du pays choisi (Airtel, Orange, M-Pesa en RDC ; MTN, Airtel au Congo-Brazzaville) ; l'entrée se paie une seule fois, puis on sort et on revient librement. Sur place, l'onglet Rencontres ne montre que les personnes présentes ; ce qu'on y recale s'efface à la fin de la soirée, les matchs restent."),
    h('div', { class: 'card' },
      h('h2', { text: 'Créer une soirée' }),
      h('div', { class: 'form-row', style: { marginTop: '12px', marginBottom: '0' } },
        h('div', {}, h('label', { class: 'field' }, 'Nom'), name),
        h('div', { style: { maxWidth: '220px' } }, h('label', { class: 'field' }, 'Pays'), country),
        h('div', { style: { maxWidth: '180px' } }, priceLabel, price),
        h('div', { style: { maxWidth: '230px' } }, h('label', { class: 'field' }, 'Fin (optionnel)'), ends),
        h('div', { style: { flex: '0 0 auto' } }, h('button', { class: 'btn', onclick: create }, 'Créer'))),
      paymentHint),
    h('div', { class: 'card' },
      rows.length
        ? h('div', { class: 'table-wrap' }, h('table', {},
            h('thead', {}, h('tr', {},
              h('th', {}, 'Soirée'), h('th', {}, 'Pays'), h('th', {}, 'Entrée'), h('th', {}, 'Présents'),
              h('th', {}, 'Fin'), h('th', {}, 'Accès'))),
            h('tbody', {}, ...rows)))
        : empty('Aucune soirée pour le moment.')));
}

async function openEventDetail(ev, count) {
  state.currentEvent = ev;

  // Affiche de la soirée : nom de l'endroit, info d'entrée, code QR en bas.
  // Les deux textes se modifient ici sans toucher à la soirée elle-même.
  const defaultInfo = () => {
    const e = state.currentEvent;
    const entry = e.price_cdf > 0 ? `Entrée ${num(e.price_cdf)} ${evCur(e)}` : 'Entrée libre';
    return e.ends_at ? `${entry} · Jusqu'au ${fmtFull(e.ends_at)}` : entry;
  };
  const poster = h('canvas', { class: 'poster-preview', 'aria-label': "Aperçu de l'affiche" });
  const posterTitle = h('input', { type: 'text', maxlength: '60', value: ev.name });
  const posterInfo = h('input', { type: 'text', maxlength: '80', value: defaultInfo() });
  let posterTimer = 0;
  const paintPoster = () => drawEventPoster(poster, {
    title: posterTitle.value.trim() || ev.name,
    info: posterInfo.value.trim(),
    token: ev.qr_token,
  });
  for (const input of [posterTitle, posterInfo]) {
    input.addEventListener('input', () => {
      clearTimeout(posterTimer);
      posterTimer = setTimeout(paintPoster, 200);
    });
  }
  await paintPoster();

  const saveCanvas = (canvas, filename) => canvas.toBlob((blob) => {
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: filename });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }, 'image/png');
  const downloadPoster = async () => {
    await paintPoster();
    saveCanvas(poster, `affiche-${posterFileName(posterTitle.value || ev.name)}.png`);
  };
  const downloadQr = async () => {
    const qr = document.createElement('canvas');
    await drawQrOnly(qr, ev.qr_token);
    saveCanvas(qr, `qr-${posterFileName(ev.name)}.png`);
  };
  // Impression : l'affiche seule, pleine page A5 (ou A4, elle garde ses
  // proportions).
  const printPoster = async () => {
    await paintPoster();
    const win = window.open('', '_blank');
    if (!win) { toast("Autorisez l'ouverture d'une fenêtre pour imprimer.", true); return; }
    win.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Affiche ${posterTitle.value.replace(/</g, '')}</title>
<style>@page{size:A5;margin:0}html,body{margin:0;height:100%}body{display:flex;align-items:center;justify-content:center;background:#fff}
img{max-width:100%;max-height:100vh}</style></head><body><img src="${poster.toDataURL('image/png')}" alt=""></body></html>`);
    win.document.close();
    const img = win.document.querySelector('img');
    const go = () => { win.focus(); win.print(); };
    if (img.complete) go(); else img.addEventListener('load', go);
  };

  const endsInput = h('input', { type: 'datetime-local', value: toLocalInput(ev.ends_at) });
  const priceInput = h('input', { type: 'number', min: '0', step: '100', value: String(ev.price_cdf ?? 0) });
  const countryInput = countrySelect(evCur(ev));
  const countryLine = h('p', { class: 'hint', style: { margin: '0' } });
  const priceFieldLabel = h('label', { class: 'field' });
  const priceLine = h('p', { class: 'hint', style: { margin: '0' } });
  const stateLine = h('p', { style: { fontWeight: '700', margin: '0 0 4px' } });
  const accessBtn = h('button', { class: 'btn danger sm' });

  // Bilan de la soirée : ce qu'on montre à un partenaire. Entrées, likes et
  // matchs nés sur place, recettes. Les recalages ne sont comptés que tant
  // que la soirée est ouverte : ils s'effacent avec elle (migration 056).
  const statsBox = h('div', { class: 'grid k2', style: { marginTop: '12px', gap: '10px' } });
  const attendeesBox = h('div', { style: { marginTop: '12px' } });
  const paintStats = async () => {
    let s;
    try { s = await rpc('admin_event_stats', { p_event: state.currentEvent.id }); }
    catch { statsBox.replaceChildren(empty('Bilan indisponible.')); return; }
    statsBox.replaceChildren(
      statCard('Entrées', num(s.entries), `${num(s.verified)} profil(s) vérifié(s)`),
      statCard('Matchs sur place', num(s.matches), `${num(s.likes)} like(s) échangé(s)`),
      statCard('Encaissé', `${num(s.revenue_cdf)} ${evCur(state.currentEvent)}`, 'Entrées réglées en ligne'),
      statCard('Recalages en cours', s.open ? num(s.passes_live) : '—',
        s.open ? 'Effacés à la fin de la soirée' : 'Soirée terminée : historique effacé'));
    const rows = (s.attendees || []).map((a) => h('tr', { class: 'clickable', onclick: () => openUser(a.user_id) },
      h('td', { 'data-l': 'Participant' }, h('div', { class: 'who-cell' }, avatar(a.photo),
        h('div', {}, h('b', { text: a.display_name || '—' }),
          h('div', { class: 'hint', text: a.public_id || '' })))),
      h('td', { 'data-l': 'Vérifié' }, a.is_verified ? pill('Vérifié', 'green') : pill('Non vérifié', 'grey')),
      h('td', { 'data-l': 'Entrée', class: 'hint', text: fmtFull(a.joined_at) })));
    attendeesBox.replaceChildren(rows.length
      ? h('div', { class: 'table-wrap' }, h('table', {},
          h('thead', {}, h('tr', {}, h('th', {}, 'Participant'), h('th', {}, 'Vérifié'), h('th', {}, 'Entrée'))),
          h('tbody', {}, ...rows)))
      : empty('Personne n’est encore entré.'));
  };

  const paint = () => {
    const open = accessOpen(state.currentEvent);
    stateLine.textContent = open ? 'Accès ouvert : le code QR fonctionne.' : 'Accès fermé : le code QR ne fonctionne plus.';
    stateLine.style.color = open ? '#16a34a' : '#dc2626';
    accessBtn.textContent = open ? "Mettre fin à l'accès" : "Rouvrir l'accès";
    accessBtn.className = open ? 'btn danger sm' : 'btn sm';
    endsInput.value = toLocalInput(state.currentEvent.ends_at);
    priceInput.value = String(state.currentEvent.price_cdf ?? 0);
    priceFieldLabel.textContent = `Prix en ${evCur(state.currentEvent)} (0 = libre)`;
    countryInput.value = evCur(state.currentEvent);
    countryLine.textContent = `${countryOf(state.currentEvent).label}. ${paymentSentence(evCur(state.currentEvent))}`;
    priceLine.textContent = state.currentEvent.price_cdf > 0
      ? `Entrée à ${num(state.currentEvent.price_cdf)} ${evCur(state.currentEvent)}, réglée sur le portail de paiement.`
      : 'Entrée libre : le scan donne accès sans passer par le paiement.';
  };

  // Le prix ne vaut que pour les entrées à venir : celles déjà payées le sont
  // au tarif du moment, on ne rembourse ni ne réclame après coup.
  const savePrice = async () => {
    const p = parseInt(priceInput.value, 10);
    const cur = evCur(state.currentEvent);
    if (!Number.isFinite(p) || p < 0) { toast(`Indiquez un prix en ${cur} (0 = entrée libre).`, true); return; }
    if (!priceAccepted(p, cur)) return;
    const patch = { price_cdf: p };
    const { error } = await supabase.from('events').update(patch).eq('id', state.currentEvent.id);
    if (error) { toast('Enregistrement impossible.', true); return; }
    Object.assign(state.currentEvent, patch);
    paint();
    toast(p > 0 ? `Entrée fixée à ${num(p)} ${evCur(state.currentEvent)}.` : 'Entrée passée en accès libre.');
  };

  // Changer de pays change la monnaie. La base refuse ce changement dès
  // qu'une entrée a été payée (event_currency_locked, migration 076).
  const saveCountry = async () => {
    const next = countryInput.value === 'XAF' ? 'XAF' : 'CDF';
    if (next === evCur(state.currentEvent)) { toast('Rien à changer.'); return; }
    if (state.currentEvent.price_cdf > 0
      && !confirm(`La soirée passe en ${next}. Le prix actuel (${num(state.currentEvent.price_cdf)}) sera lu en ${next}. Vérifie-le juste après. Continuer ?`)) {
      countryInput.value = evCur(state.currentEvent);
      return;
    }
    const { data, error } = await supabase.from('events').update({ currency: next })
      .eq('id', state.currentEvent.id).select('currency').single();
    if (error) {
      toast(String(error.message || '').includes('event_currency_locked')
        ? "Des entrées ont déjà été payées. Le pays ne peut plus changer."
        : 'Enregistrement impossible.', true);
      countryInput.value = evCur(state.currentEvent);
      return;
    }
    Object.assign(state.currentEvent, data);
    paint();
    toast(`Pays enregistré, ${EVENT_COUNTRIES[next].label}.`);
  };

  accessBtn.addEventListener('click', async () => {
    const ev2 = state.currentEvent;
    const close = accessOpen(ev2);
    if (close && !confirm("Mettre fin à l'accès maintenant ? Le code QR cessera immédiatement de fonctionner, le paquet de la soirée disparaîtra de l'application et les recalages faits ce soir seront effacés. Les matchs restent.")) return;
    // Fermer : désactiver ET dater la fin, sinon une fin future rouvrirait.
    // Rouvrir : réactiver et effacer une fin déjà passée.
    const patch = close
      ? { is_active: false, ends_at: new Date().toISOString() }
      : {
          is_active: true,
          ends_at: ev2.ends_at && new Date(ev2.ends_at) <= new Date() ? null : ev2.ends_at,
        };
    const { error } = await supabase.from('events').update(patch).eq('id', ev2.id);
    if (error) { toast('Modification impossible.', true); return; }
    Object.assign(state.currentEvent, patch);
    paint();
    paintStats();
    toast(close ? "Accès fermé." : "Accès rouvert.");
  });

  const saveEnds = async () => {
    const iso = endsInput.value ? new Date(endsInput.value).toISOString() : null;
    const patch = { ends_at: iso };
    if (iso && new Date(iso) > new Date()) patch.is_active = true;
    const { error } = await supabase.from('events').update(patch).eq('id', state.currentEvent.id);
    if (error) { toast('Enregistrement impossible.', true); return; }
    Object.assign(state.currentEvent, patch);
    paint();
    paintStats();
    toast(iso ? 'Fin programmée.' : 'Date de fin retirée.');
  };

  paint();
  paintStats();

  // Partenaire : la soirée rattachée apparaît dans son espace, avec son
  // affiche et ses chiffres (jamais les participants).
  const partnerSelect = h('select', {}, h('option', { value: '' }, 'Aucun partenaire'));
  const partnerLine = h('p', { class: 'hint', style: { margin: '0' } });
  const paintPartner = (items) => {
    const cur = state.currentEvent.partner_id || '';
    const found = items.find((p) => p.user_id === cur);
    partnerLine.textContent = cur
      ? `Rattachée à ${found ? found.venue_name : 'un partenaire'} : il la voit dans son espace partenaire.`
      : "Soirée de l'équipe, rattachée à aucun partenaire.";
  };
  let partnerItems = [];
  if (!PREVIEW) {
    rpc('admin_list_partners', { p_status: 'approved' }).then((d) => {
      partnerItems = d.items || [];
      for (const p of partnerItems) partnerSelect.append(h('option', { value: p.user_id }, `${p.venue_name} (${p.city})`));
      partnerSelect.value = state.currentEvent.partner_id || '';
      paintPartner(partnerItems);
    }).catch(() => { partnerLine.textContent = 'Liste des partenaires indisponible.'; });
  }
  const savePartner = async () => {
    const next = partnerSelect.value || null;
    if (next === (state.currentEvent.partner_id || null)) { toast('Rien à changer.'); return; }
    try { await rpc('admin_set_event_partner', { p_event: state.currentEvent.id, p_partner: next }); }
    catch (e) { toast(errText(e), true); return; }
    state.currentEvent.partner_id = next;
    paintPartner(partnerItems);
    toast(next ? 'Soirée rattachée au partenaire.' : 'Soirée détachée du partenaire.');
  };

  openDrawer(
    [h('div', {}, h('div', { style: { fontWeight: '700', fontSize: '1.02rem' }, text: ev.name }),
      h('div', {
        class: 'hint',
        text: `${countryOf(ev).short} · ${ev.price_cdf > 0 ? `${num(ev.price_cdf)} ${evCur(ev)} par entrée` : 'Entrée libre'} · ${count} participant(s)`,
      }))],
    [
      h('div', { class: 'card' },
        h('h2', { text: 'Bilan' }),
        h('p', { class: 'hint' }, "Ce que la soirée a produit : les entrées, les likes et les matchs nés entre participants pendant la soirée, et ce qui a été encaissé. Les matchs survivent à la soirée, les recalages non."),
        statsBox,
        attendeesBox),
      h('div', { class: 'card' },
        h('h2', { text: 'Partenaire' }),
        partnerLine,
        h('div', { class: 'form-row', style: { marginTop: '12px', marginBottom: '0' } },
          h('div', { style: { maxWidth: '320px' } }, h('label', { class: 'field' }, 'Partenaire validé'), partnerSelect),
          h('div', { style: { flex: '0 0 auto' } }, h('button', { class: 'btn ghost sm', onclick: savePartner }, 'Enregistrer')))),
      h('div', { class: 'card' },
        h('h2', { text: 'Pays' }),
        countryLine,
        h('p', { class: 'hint' }, "Le pays décide de la monnaie et des opérateurs Mobile Money que le client voit à l'entrée. Toutes les villes du pays sont couvertes."),
        h('div', { class: 'form-row', style: { marginTop: '12px', marginBottom: '0' } },
          h('div', { style: { maxWidth: '240px' } }, h('label', { class: 'field' }, 'Pays'), countryInput),
          h('div', { style: { flex: '0 0 auto' } }, h('button', { class: 'btn ghost sm', onclick: saveCountry }, 'Enregistrer')))),
      h('div', { class: 'card' },
        h('h2', { text: "Prix d'entrée" }),
        priceLine,
        h('p', { class: 'hint' }, "Le montant est encaissé par Mobile Money juste après le scan. Un changement de prix ne vaut que pour les entrées suivantes."),
        h('p', { class: 'hint' }, `Plafond du service de paiement : ${num(MAX_ENTRY_CDF)} par transaction. Au-dessus, le paiement est refusé à l'entrée.`),
        h('div', { class: 'form-row', style: { marginTop: '12px', marginBottom: '0' } },
          h('div', { style: { maxWidth: '200px' } }, priceFieldLabel, priceInput),
          h('div', { style: { flex: '0 0 auto' } }, h('button', { class: 'btn ghost sm', onclick: savePrice }, 'Enregistrer')))),
      h('div', { class: 'card' },
        h('h2', { text: 'Affiche et code QR' }),
        h('p', { class: 'hint' }, "L'affiche à poser à l'entrée : le nom de l'endroit, l'info d'entrée, et le code QR en bas. Les participants le scannent depuis l'app Zola."),
        h('div', { class: 'poster-layout' },
          poster,
          h('div', { class: 'poster-form' },
            h('label', { class: 'field' }, "Nom sur l'affiche"), posterTitle,
            h('label', { class: 'field', style: { marginTop: '12px' } }, "Ligne d'info"), posterInfo,
            h('p', { class: 'hint', style: { marginTop: '6px' } }, "Prix, horaires, adresse. Ces textes ne servent qu'à l'affiche."),
            h('div', { class: 'btn-row', style: { marginTop: '14px' } },
              h('button', { class: 'btn sm', onclick: downloadPoster }, "Télécharger l'affiche"),
              h('button', { class: 'btn ghost sm', onclick: printPoster }, 'Imprimer'),
              h('button', { class: 'btn ghost sm', onclick: downloadQr }, 'QR seul'))))),
      h('div', { class: 'card' },
        h('h2', { text: "Accès" }),
        stateLine,
        h('p', { class: 'hint' }, "La soirée se termine à l'heure programmée, ou plus tôt avec le bouton ci-dessous ; prolonger une soirée encore ouverte ne change rien pour les participants. À la fin, personne ne peut plus entrer, le paquet de la soirée disparaît de l'application et les recalages faits ce soir s'effacent. Les matchs et les conversations restent."),
        h('div', { class: 'form-row', style: { marginTop: '12px', marginBottom: '0' } },
          h('div', { style: { maxWidth: '240px' } }, h('label', { class: 'field' }, 'Fin programmée'), endsInput),
          h('div', { style: { flex: '0 0 auto' } }, h('button', { class: 'btn ghost sm', onclick: saveEnds }, 'Enregistrer'))),
        h('div', { class: 'btn-row', style: { marginTop: '12px' } }, accessBtn)),
      h('div', { class: 'card' },
        h('h2', { text: 'Supprimer' }),
        h('p', { class: 'hint' }, 'Les entrées déjà payées ne sont pas remboursées.'),
        h('div', { class: 'btn-row', style: { marginTop: '10px' } },
          h('button', {
            class: 'btn danger sm',
            onclick: async () => {
              if (!confirm('Supprimer définitivement cette soirée ?')) return;
              const { error } = await supabase.from('events').delete().eq('id', state.currentEvent.id);
              if (error) { toast('Suppression impossible.', true); return; }
              closeDrawer();
              toast('Soirée supprimée.');
              go('events');
            },
          }, 'Supprimer la soirée'))),
    ]);
}

// ---------------------------------------------------------------------------
// Blog
// ---------------------------------------------------------------------------

function slugify(text) {
  return text.toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

async function pageBlog(root) {
  const { data: posts, error } = await supabase
    .from('posts')
    .select('id, slug, title, published, published_at, updated_at')
    .order('updated_at', { ascending: false });

  root.append(
    h('p', { class: 'page-intro' }, "Les articles publiés apparaissent sur zola-rdc.com/blog. Lien à partager pour un article : zola-rdc.com/article/son-identifiant. Le site les affiche aussitôt, et les rend plus rapides à la prochaine construction."),
    h('div', { class: 'card' },
      h('div', { style: { display: 'flex', alignItems: 'center', gap: '12px' } },
        h('h2', { text: 'Articles', style: { flex: '1' } }),
        h('button', { class: 'btn sm', onclick: () => openPostEditor(null) }, 'Nouvel article')),
      error
        ? empty('Erreur de chargement.')
        : (posts || []).length
          ? h('div', { class: 'table-wrap', style: { marginTop: '12px' } }, h('table', {},
              h('tbody', {}, ...posts.map((p) => h('tr', { class: 'clickable', onclick: () => openPostEditor(p.id) },
                h('td', { 'data-l': 'Article' }, h('b', { text: p.title }), h('div', { class: 'hint', text: `/${p.slug}` })),
                h('td', { 'data-l': 'Modifié', class: 'hint', text: ago(p.updated_at) }),
                h('td', { 'data-l': 'État' }, pill(p.published ? 'Publié' : 'Brouillon', p.published ? 'green' : 'grey')))))))
          : empty('Aucun article. Créez le premier.')));
}

async function openPostEditor(postId) {
  let post = null;
  if (postId) {
    const { data, error } = await supabase.from('posts').select('*').eq('id', postId).single();
    if (error) { toast('Chargement impossible.', true); return; }
    post = data;
  }
  state.currentPost = post;

  const fTitle = h('input', { type: 'text', maxlength: '200', value: post?.title || '' });
  const fSlug = h('input', { type: 'text', maxlength: '200', value: post?.slug || '' });
  const fExcerpt = h('input', { type: 'text', maxlength: '400', value: post?.excerpt || '' });
  const fCover = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp' });
  const fContent = h('textarea', { style: { minHeight: '320px', fontFamily: 'Consolas, monospace', fontSize: '.85rem' } });
  fContent.value = post?.content || '';
  const fPublished = h('input', { type: 'checkbox' });
  fPublished.checked = !!post?.published;

  fTitle.addEventListener('input', () => { if (!post) fSlug.value = slugify(fTitle.value); });

  const save = async () => {
    const title = fTitle.value.trim();
    const slug = fSlug.value.trim();
    if (!title) { toast('Le titre est obligatoire.', true); return; }
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) { toast("Adresse invalide : minuscules, chiffres et tirets seulement.", true); return; }
    let cover_url = post?.cover_url ?? null;
    let savedNote = '';
    try {
      const file = fCover.files[0];
      if (file) {
        const cover = await prepareCover(file);
        const path = `covers/${Date.now()}.${cover.ext}`;
        const { error } = await supabase.storage.from('blog').upload(path, cover.blob, {
          contentType: cover.type,
          cacheControl: COVER_CACHE_SECONDS,
        });
        if (error) throw error;
        cover_url = supabase.storage.from('blog').getPublicUrl(path).data.publicUrl;
        savedNote = cover.note;
      }
      const published = fPublished.checked;
      const payload = {
        title, slug, excerpt: fExcerpt.value.trim(), content: fContent.value, cover_url, published,
        published_at: published ? (post?.published_at ?? new Date().toISOString()) : null,
      };
      let error;
      if (post) ({ error } = await supabase.from('posts').update(payload).eq('id', post.id));
      else {
        const res = await supabase.from('posts').insert(payload).select('*').single();
        error = res.error;
        if (!error) post = res.data;
      }
      if (error) throw error;
      toast('Enregistré.' + savedNote);
      go('blog');
      closeDrawer();
    } catch (e) {
      toast(e?.code === '23505' ? 'Cette adresse est déjà utilisée par un autre article.' : "Erreur lors de l'enregistrement.", true);
    }
  };

  openDrawer(
    [h('div', {}, h('div', { style: { fontWeight: '700', fontSize: '1.02rem' } }, post ? "Modifier l'article" : 'Nouvel article'))],
    [h('div', { class: 'card' },
      h('label', { class: 'field' }, 'Titre'), fTitle,
      h('label', { class: 'field', style: { marginTop: '12px' } }, "Adresse de l'article dans le lien"), fSlug,
      h('p', { class: 'hint' }, 'Minuscules, chiffres et tirets. Exemple : reussir-son-premier-rendez-vous'),
      h('label', { class: 'field', style: { marginTop: '12px' } }, 'Extrait'), fExcerpt,
      h('label', { class: 'field', style: { marginTop: '12px' } }, 'Image de couverture'), fCover,
      post?.cover_url ? h('img', { src: post.cover_url, style: { maxWidth: '220px', borderRadius: '10px', marginTop: '8px', display: 'block' } }) : null,
      h('label', { class: 'field', style: { marginTop: '12px' } }, "Texte de l'article"), fContent,
      h('label', { style: { display: 'flex', gap: '8px', alignItems: 'center', marginTop: '12px', fontWeight: '600' } },
        fPublished, 'Publié (visible sur le site)'),
      h('div', { class: 'btn-row', style: { marginTop: '16px' } },
        h('button', { class: 'btn', onclick: save }, 'Enregistrer'),
        post ? h('button', {
          class: 'btn danger sm',
          onclick: async () => {
            if (!confirm('Supprimer définitivement cet article ?')) return;
            const { error } = await supabase.from('posts').delete().eq('id', post.id);
            if (error) { toast('Suppression impossible.', true); return; }
            closeDrawer();
            toast('Article supprimé.');
            go('blog');
          },
        }, "Supprimer l'article") : null))]);
}

// ---------------------------------------------------------------------------
// Guide de modération
// ---------------------------------------------------------------------------

function pageGuide(root) {
  const rule = (motif, delai, quoi) => h('tr', {},
    h('td', {}, h('b', { text: motif })),
    h('td', {}, pill(delai, delai === '1 heure' ? 'red' : delai === '24 heures' ? 'orange' : 'grey')),
    h('td', { text: quoi }));

  root.append(
    h('p', { class: 'page-intro' },
      "Ce que l'équipe doit faire, dans quel ordre, et avec quel délai. À lire une fois en entier avant de traiter son premier signalement."),

    h('div', { class: 'card doc' },
      h('h3', {}, 'Le principe'),
      h('p', {}, "Un signalement n'est pas une preuve. Votre travail est de vérifier, puis de choisir la mesure la plus légère qui règle réellement le problème. Une sanction trop lourde fait fuir un utilisateur honnête, une sanction trop faible laisse un prédateur en place."),
      h('p', {}, "Une seule exception à cette règle de proportionnalité : les mineurs. Là, on suspend d'abord, on vérifie ensuite."),

      h('h3', {}, 'Délais à respecter'),
      h('div', { class: 'table-wrap' }, h('table', {},
        h('thead', {}, h('tr', {}, h('th', {}, 'Motif'), h('th', {}, 'Délai'), h('th', {}, 'Première réaction'))),
        h('tbody', {},
          rule('Mineur suspecté', '1 heure', 'Suspendre immédiatement, conserver les preuves, transmettre aux autorités.'),
          rule('Harcèlement', '24 heures', "Lire la conversation, avertir au premier écart, suspendre en cas de menace ou d'insistance après blocage."),
          rule('Contenu inapproprié', '24 heures', 'Supprimer la photo, avertir. Nudité ou violence : suspension directe.'),
          rule('Arnaque', '24 heures', "Vérifier les messages (demande d'argent, lien externe, numéro). Bannir si confirmé, sans avertissement."),
          rule('Faux profil', '72 heures', 'Comparer photos et incohérences. Masquer le compte si doute, bannir si preuve.'),
          rule('Autre', '72 heures', 'Lire, qualifier, reclasser dans un des motifs ci-dessus.')))),

      h('h3', {}, "L'échelle des sanctions"),
      h('ol', {},
        h('li', {}, h('b', {}, 'Avertissement. '), "Premier écart sans gravité. Reste au dossier : trois avertissements valent une suspension."),
        h('li', {}, h('b', {}, 'Masquage du compte. '), "Le compte fonctionne normalement pour son propriétaire mais les autres ne le voient plus, ni dans Rencontres, ni dans J'aime, ni dans les soirées. À utiliser quand vous avez un doute sérieux sans preuve : la personne arrête de nuire sans savoir qu'elle est repérée, et donc sans recréer un compte dans la foulée."),
        h('li', {}, h('b', {}, 'Suspension 7 ou 30 jours. '), "Faute réelle mais isolée. Le compte est déconnecté, ses conversations coupées, il ne peut plus écrire. La levée est automatique à l'échéance."),
        h('li', {}, h('b', {}, 'Bannissement définitif. '), "Arnaque, violence, récidive, refus manifeste des règles. Les données sont conservées : c'est ce qui permet de prouver la décision si la personne conteste ou revient."),
        h('li', {}, h('b', {}, 'Suppression du compte. '), "Uniquement quand le compte ne doit pas exister : mineur avéré après transmission aux autorités, ou demande légale. Irréversible, et cela efface les preuves : ne le faites jamais avant d'avoir clos le volet judiciaire.")),

      h('h3', {}, 'Ce que vous ne devez pas faire'),
      h('ul', {},
        h('li', {}, "Ouvrir une conversation sans signalement en cours. Chaque lecture est tracée avec votre nom, et une consultation injustifiée est une faute."),
        h('li', {}, "Sanctionner sans motif écrit. Le motif est ce que vous pourrez relire dans six mois, ou montrer à un juge."),
        h('li', {}, "Répondre à un utilisateur depuis votre compte personnel. Tout passe par support@zola-rdc.com."),
        h('li', {}, "Supprimer des photos ou des messages dans un dossier « mineur » avant transmission aux autorités.")),

      h('h3', {}, 'Protection des enfants, en détail'),
      h('p', {}, "Zola est interdit aux moins de 18 ans, la date de naissance est contrôlée à l'inscription. Un mineur qui passe malgré tout est une urgence, pas un dossier ordinaire."),
      h('ol', {},
        h('li', {}, "Suspendez le compte visé dès le doute sérieux. Une suspension injuste se lève en trente secondes, un mineur laissé en ligne ne se rattrape pas."),
        h('li', {}, "Ne supprimez rien. Photos, messages et profil sont les éléments que les autorités demanderont."),
        h('li', {}, "Transmettez : NCMEC pour les contenus d'exploitation sexuelle d'enfants, et les autorités congolaises compétentes. Notez la référence du dépôt dans le dossier, elle prouve que Zola a rempli son obligation."),
        h('li', {}, "Prévenez le référent, Martin Bitha, à securite@zola-rdc.com, le jour même."),
        h('li', {}, "Une fois la transmission enregistrée, supprimez le compte.")),
      h('p', {}, h('a', { href: 'securite-enfants.html', target: '_blank', rel: 'noopener' }, 'Politique publique de sécurité des enfants'), ' · ',
        h('a', { href: 'conditions.html', target: '_blank', rel: 'noopener' }, "Conditions d'utilisation")),

      h('h3', {}, 'Vérifications de profil'),
      h('p', {}, "L'application demande un selfie avec un geste tiré au sort, impossible à reproduire avec une photo volée. Votre travail tient en deux questions : est-ce le même visage que sur les photos du profil, et le geste demandé est-il bien fait ?"),
      h('ul', {},
        h('li', {}, h('b', {}, 'Validez '), "quand les deux réponses sont oui, même si la photo n'est pas belle."),
        h('li', {}, h('b', {}, 'Refusez '), "si le visage est masqué, la photo floue, le geste absent, ou si ce n'est visiblement pas la même personne. Le motif est lu par la personne : écrivez ce qu'elle doit corriger."),
        h('li', {}, "Un visage manifestement mineur sur un selfie de vérification n'est pas un refus ordinaire : ouvrez la fiche et traitez-le comme un dossier mineur."),
        h('li', {}, "Le selfie est supprimé dès votre décision. Si vous hésitez, tranchez maintenant : vous ne pourrez pas le revoir plus tard.")),

      h('h3', {}, 'Signalements abusifs'),
      h('p', {}, "Un utilisateur qui signale en masse des profils irréprochables cherche à faire retirer ses concurrents. Ouvrez sa fiche : le compteur « signalements déposés » le trahit. Avertissez, puis suspendez en cas de récidive."),

      h('h3', {}, "Qui fait quoi"),
      h('ul', {},
        h('li', {}, h('b', {}, 'Modérateur. '), 'Signalements, sanctions, photos, conversations, notes.'),
        h('li', {}, h('b', {}, 'Administrateur. '), "Tout cela, plus l'économie (ajustement de pièces) et la suppression définitive de comptes."),
        h('li', {}, h('b', {}, 'Propriétaire. '), "Tout cela, plus la gestion de l'équipe et des rôles.")),

      h('h3', {}, 'Votre propre compte'),
      h('p', {}, "Vous modérez des gens qui peuvent vous croiser dans l'application. Demandez l'abonnement Incognito offert (page Administrateurs) : votre profil n'apparaît plus chez les autres, vous continuez de voir tout le monde. Et ne répondez jamais à un utilisateur depuis votre compte personnel, même pour rendre service.")));
}

// ---------------------------------------------------------------------------
// Liste d'attente (adresses laissées sur le site avant la sortie)
// ---------------------------------------------------------------------------

const PLATFORM_LABEL = { ios: 'iPhone', android: 'Android' };

function csvCell(v) {
  const s = v === null || v === undefined ? '' : String(v);
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function downloadText(filename, text, mime) {
  const blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------------------------------------------------------------------------
// Messages de l'équipe Zola (migrations 092 et 099)
// ---------------------------------------------------------------------------
// Une conversation « Équipe Zola » dans l'app, en lecture seule. On y écrit
// d'ici à tout le monde ; pour une seule personne, depuis sa fiche
// (Utilisateurs, bouton « Écrire au nom de l'équipe »).
//
// Un message peut porter un bouton (« J'en profite ») qui ouvre un écran de
// l'app ou une page web, et une date de fin après laquelle il disparaît de
// l'app. Les nouveaux comptes ne voient la conversation qu'après un délai.

// Écrans de l'app qu'un bouton peut ouvrir (routes expo-router).
const TEAM_CTA_SCREENS = [
  { value: '/(tabs)', label: 'Rencontres' },
  { value: '/(tabs)/likes', label: 'Activité (likes reçus)' },
  { value: '/(tabs)/matches', label: 'Discussions' },
  { value: '/scan', label: 'Scanner une soirée' },
  { value: '/verify-profile', label: 'Vérifier mon profil' },
  { value: '/(tabs)/profile/edit', label: 'Modifier mon profil' },
  { value: '/preferences', label: 'Préférences de recherche' },
  { value: '/privacy', label: 'Gérer ma confidentialité' },
  { value: '/feedback', label: 'Signaler un problème' },
];

// Champs « type de message », « bouton » et « date de fin », partagés entre
// l'envoi à tout le monde et l'envoi à une personne.
//   Message simple : le bouton (facultatif) mène directement à sa destination.
//   Offre (migration 100) : titre et image ; dans l'app, la bulle ouvre un
//   écran dédié à l'offre, où se trouve le bouton d'action.
// read() valide et renvoie { params, image } ; image est le fichier à déposer
// (uploadOfferImage) une fois l'envoi confirmé. Lève une erreur lisible
// (errText) si un champ est mal rempli.
function teamCtaFields() {
  const mode = h('select', {},
    h('option', { value: 'simple' }, 'Message simple'),
    h('option', { value: 'offer' }, 'Offre : ouvre un écran dédié dans l’app'));
  const offerTitle = h('input', { type: 'text', maxlength: 80, placeholder: 'Ex. Entrée offerte ce samedi' });
  const offerImage = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp' });
  const kind = h('select', {},
    h('option', { value: '' }, 'Pas de bouton'),
    ...TEAM_CTA_SCREENS.map((s) => h('option', { value: s.value }, `Écran de l’app : ${s.label}`)),
    h('option', { value: 'web' }, 'Une page web (lien https://)'));
  const label = h('input', { type: 'text', maxlength: 40, placeholder: 'Texte du bouton, ex. J’en profite' });
  const url = h('input', { type: 'url', placeholder: 'https://zola-rdc.com/...' });
  const until = h('input', { type: 'datetime-local' });

  const row = (title, input) => h('div', { style: { marginTop: '10px' } }, h('label', { class: 'field', text: title }), input);
  const offerRows = h('div', {},
    row('Titre de l’offre', offerTitle),
    row('Image de l’offre (facultatif, JPEG, PNG ou WebP)', offerImage));
  const kindLabel = h('label', { class: 'field', text: '' });
  const labelRow = row('Texte du bouton', label);
  const urlRow = row('Lien de la page', url);
  const sync = () => {
    const offer = mode.value === 'offer';
    offerRows.style.display = offer ? '' : 'none';
    kindLabel.textContent = offer
      ? 'Bouton d’action sur l’écran de l’offre (facultatif)'
      : 'Bouton sous le message (facultatif)';
    labelRow.style.display = kind.value ? '' : 'none';
    urlRow.style.display = kind.value === 'web' ? '' : 'none';
  };
  mode.addEventListener('change', sync);
  kind.addEventListener('change', () => {
    if (kind.value && !label.value.trim()) label.value = 'J’en profite';
    sync();
  });
  sync();

  const node = h('div', { style: { marginTop: '14px' } },
    row('Type de message', mode),
    offerRows,
    h('div', { style: { marginTop: '10px' } }, kindLabel, kind),
    labelRow, urlRow,
    row('Retirer de l’app après le (facultatif, pour une promo)', until));

  const read = () => {
    const offer = mode.value === 'offer';
    const title = offerTitle.value.trim();
    if (offer && !title) throw new Error('offer_title_required');
    let ctaUrl = null;
    let ctaLabel = null;
    if (kind.value) {
      ctaLabel = label.value.trim();
      ctaUrl = kind.value === 'web' ? url.value.trim() : kind.value;
      if (!ctaLabel) throw new Error('cta_incomplete');
      if (kind.value === 'web' && !/^https:\/\/\S+/.test(ctaUrl)) throw new Error('cta_url_invalid');
    }
    const expires = until.value ? new Date(until.value) : null;
    if (expires && expires.getTime() <= Date.now()) throw new Error('expires_in_past');
    return {
      params: {
        p_cta_label: ctaLabel,
        p_cta_url: ctaUrl,
        p_expires_at: expires ? expires.toISOString() : null,
        p_offer_title: offer ? title : null,
        p_offer_image_url: null,
      },
      image: offer ? offerImage.files[0] || null : null,
    };
  };
  return { node, read };
}

// Dépose l'image d'une offre dans le stockage public « blog » (dossier
// offers/), allégée comme une couverture d'article. Renvoie son URL publique.
async function uploadOfferImage(file) {
  if (!file) return null;
  const img = await prepareCover(file);
  const path = `offers/${Date.now()}.${img.ext}`;
  const { error } = await supabase.storage.from('blog').upload(path, img.blob, {
    contentType: img.type,
    cacheControl: COVER_CACHE_SECONDS,
  });
  if (error) throw error;
  return supabase.storage.from('blog').getPublicUrl(path).data.publicUrl;
}

// Bouton et date de fin d'un message, dans les listes du backoffice.
function teamMessageExtras(m) {
  const out = [];
  if (m.offer_title) {
    out.unshift(h('div', { style: { marginTop: '6px', display: 'flex', alignItems: 'center', gap: '8px' } },
      m.offer_image_url
        ? h('img', { src: m.offer_image_url, alt: '', style: { width: '64px', height: '40px', objectFit: 'cover', borderRadius: '6px' } })
        : null,
      pill('Offre', 'orange'), h('b', { text: m.offer_title })));
  }
  if (m.cta_label) {
    out.push(h('div', { style: { marginTop: '6px' } },
      pill(`Bouton : ${m.cta_label}`, 'lime'), ' ',
      h('span', { class: 'hint', text: m.cta_url })));
  }
  if (m.expires_at) {
    const over = new Date(m.expires_at).getTime() <= Date.now();
    out.push(h('div', {
      class: 'hint', style: { marginTop: '4px' },
      text: `${over ? 'Retiré de l’app depuis le' : 'Retiré de l’app le'} ${fmtFull(m.expires_at)}`,
    }));
  }
  return out;
}

async function pageTeamMessages(root) {
  const [items, delay] = await Promise.all([
    rpc('admin_list_team_messages', { p_limit: 200 }),
    rpc('admin_get_team_inbox_delay').catch(() => null),
  ]);

  const body = h('textarea', { placeholder: 'Ton message à toute la communauté Zola', rows: 5, maxlength: 2000 });
  const push = h('select', {},
    h('option', { value: 'yes' }, 'Avec une notification sur les téléphones'),
    h('option', { value: 'no' }, 'Sans notification, juste dans l’app'));
  const audience = h('select', {},
    h('option', { value: 'now' }, 'Les personnes déjà inscrites'),
    h('option', { value: 'all' }, 'Déjà inscrites, et aussi chaque futur inscrit'));
  const count = h('span', { class: 'hint', text: '0 / 2000' });
  body.addEventListener('input', () => { count.textContent = `${body.value.length} / 2000`; });
  const cta = teamCtaFields();

  const send = async () => {
    const text = body.value.trim();
    if (!text) { toast('Écris un message avant d’envoyer.', true); return; }
    let form;
    try { form = cta.read(); } catch (e) { toast(errText(e), true); return; }
    const extra = form.params;
    const v = await ask({
      title: 'Envoyer à tout le monde',
      text: (push.value === 'yes'
        ? 'Le message arrive chez toutes les personnes inscrites, avec une notification. Impossible de l’annuler une fois les notifications parties.'
        : 'Le message arrive chez toutes les personnes inscrites, sans notification.')
        + (extra.p_offer_title ? ` Offre « ${extra.p_offer_title} », sur un écran dédié dans l’app.` : '')
        + (extra.p_cta_url ? ` Avec le bouton « ${extra.p_cta_label} ».` : '')
        + (audience.value === 'all' ? ' Les futurs inscrits le recevront aussi, après leur délai d’accueil.' : ''),
      confirmLabel: 'Envoyer à tout le monde',
    });
    if (!v) return;
    try {
      if (form.image) extra.p_offer_image_url = await uploadOfferImage(form.image);
      const r = await rpc('admin_send_team_message', {
        p_user_id: null,
        p_body: text,
        p_push: push.value === 'yes',
        p_for_newcomers: audience.value === 'all',
        ...extra,
      });
      toast(push.value === 'yes' ? `Message envoyé, ${num(r.pushed)} notification(s).` : 'Message envoyé.');
      go('messages');
    } catch (e) { toast(errText(e), true); }
  };

  const remove = async (m) => {
    const v = await ask({
      title: 'Supprimer ce message',
      text: 'Il disparaît de la conversation « Équipe Zola » de ses destinataires. Les notifications déjà reçues restent sur les téléphones.',
      confirmLabel: 'Supprimer', danger: true,
    });
    if (!v) return;
    try { await rpc('admin_delete_team_message', { p_id: m.id }); toast('Message supprimé.'); go('messages'); }
    catch (e) { toast(errText(e), true); }
  };

  const changeDelay = async () => {
    const v = await ask({
      title: 'Délai avant le premier message',
      text: 'Après son inscription, une personne ne voit la conversation « Équipe Zola » qu’au bout de ce délai. Avant, ni message ni notification. 0 = dès l’inscription.',
      confirmLabel: 'Enregistrer',
      fields: [{ name: 'hours', label: 'Délai en heures (0 à 720)', type: 'number', value: String(delay ?? 24), required: true }],
    });
    if (!v) return;
    try {
      await rpc('admin_set_team_inbox_delay', { p_hours: Number.parseInt(v.hours, 10) });
      toast('Délai enregistré.');
      go('messages');
    } catch (e) { toast(errText(e), true); }
  };

  const delayText = delay === null
    ? 'Délai d’accueil indisponible : la base n’est pas encore à jour (migration 099).'
    : delay === 0
      ? 'Les nouveaux comptes voient la conversation dès l’inscription.'
      : `Les nouveaux comptes voient la conversation ${delay} heure(s) après leur inscription. Avant, ni message ni notification.`;

  const rows = (items || []).map((m) => h('tr', {},
    h('td', { 'data-l': 'Envoyé le', class: 'hint', text: fmtFull(m.created_at) }),
    h('td', { 'data-l': 'À' },
      m.user_id
        ? h('b', { text: m.recipient_name || 'Compte supprimé' })
        : pill(m.for_newcomers ? 'Tout le monde + futurs inscrits' : 'Tout le monde', 'green')),
    h('td', { 'data-l': 'Message' },
      h('div', { style: { whiteSpace: 'pre-wrap' }, text: m.body }), ...teamMessageExtras(m)),
    h('td', { 'data-l': 'Par', class: 'hint', text: m.author_email || 'Zola' }),
    h('td', {}, isAdminPlus() ? h('button', { class: 'btn danger sm', onclick: () => remove(m) }, 'Supprimer') : '')));

  root.append(
    h('p', { class: 'page-intro' },
      "La conversation « Équipe Zola » de l'app. Les personnes la lisent sans pouvoir y répondre ; pour nous écrire, elles passent par « Signaler un problème ». Un message peut porter un bouton (« J’en profite ») vers un écran de l’app ou une page web, et une date de fin pour une promo. Ici, on écrit à tout le monde. Pour une seule personne, ouvre sa fiche dans Utilisateurs."),
    h('div', { class: 'card' },
      h('div', { class: 'btn-row', style: { alignItems: 'center', justifyContent: 'space-between' } },
        h('span', { text: delayText }),
        isAdminPlus() && delay !== null ? h('button', { class: 'btn ghost sm', onclick: changeDelay }, 'Modifier le délai') : '')),
    isAdminPlus()
      ? h('div', { class: 'card' },
          h('label', { class: 'field', text: 'Nouveau message à tout le monde' }), body,
          h('div', { style: { marginTop: '10px' } }, h('label', { class: 'field', text: 'Qui le reçoit' }), audience),
          cta.node,
          h('div', { class: 'btn-row', style: { marginTop: '14px', alignItems: 'center' } },
            push, count,
            h('button', { class: 'btn sm', onclick: send }, 'Envoyer')))
      : h('p', { class: 'hint', text: 'Seuls les administrateurs peuvent envoyer un message.' }),
    h('div', { class: 'card' },
      rows.length
        ? h('div', { class: 'table-wrap' }, h('table', {},
            h('thead', {}, h('tr', {},
              h('th', {}, 'Envoyé le'), h('th', {}, 'À'), h('th', {}, 'Message'), h('th', {}, 'Par'), h('th', {}))),
            h('tbody', {}, ...rows)))
        : empty('Aucun message pour le moment.')));
}

async function pageWaitlist(root) {
  const data = await rpc('admin_list_waitlist', { p_limit: 5000, p_offset: 0 });
  const items = data.items || [];
  const ios = items.filter((w) => w.platform === 'ios').length;
  const android = items.filter((w) => w.platform === 'android').length;

  const stamp = new Date().toISOString().slice(0, 10);

  const exportCsv = () => {
    // Point-virgule : Excel en français l'ouvre en colonnes sans assistant.
    // Le BOM force l'UTF-8, sinon les accents ressortent en caractères cassés.
    const lines = [['email', 'telephone', 'inscrit_le', 'source'].join(';')];
    for (const w of items) {
      lines.push([w.email, PLATFORM_LABEL[w.platform] || '', w.created_at, w.source].map(csvCell).join(';'));
    }
    downloadText(`zola-liste-attente-${stamp}.csv`, '﻿' + lines.join('\r\n'), 'text/csv;charset=utf-8');
  };

  const copyEmails = async () => {
    try {
      await navigator.clipboard.writeText(items.map((w) => w.email).join(', '));
      toast(`${items.length} adresse(s) copiée(s).`);
    } catch {
      toast('Copie impossible dans ce navigateur : utilisez le CSV.', true);
    }
  };

  const remove = async (w) => {
    const v = await ask({
      title: 'Retirer cette adresse',
      text: `${w.email} ne sera plus prévenue de la sortie. À faire uniquement si la personne le demande ou si l'adresse est manifestement fausse.`,
      confirmLabel: 'Retirer', danger: true,
    });
    if (!v) return;
    try { await rpc('admin_remove_waitlist', { p_id: w.id }); toast('Adresse retirée.'); go('waitlist'); }
    catch (e) { toast(errText(e), true); }
  };

  const rows = items.map((w) => h('tr', {},
    h('td', { 'data-l': 'Adresse' }, h('b', { text: w.email })),
    h('td', { 'data-l': 'Téléphone' }, w.platform ? pill(PLATFORM_LABEL[w.platform], 'grey') : h('span', { class: 'hint', text: 'Non précisé' })),
    h('td', { 'data-l': 'Inscrit le', class: 'hint', text: fmtFull(w.created_at) }),
    h('td', { 'data-l': 'Confirmation' }, w.welcome_sent_at ? pill('Envoyée', 'green') : pill('Non envoyée', 'grey')),
    h('td', { 'data-l': 'Prévenu' }, w.notified_at ? pill(`le ${fmtDate(w.notified_at)}`, 'green') : pill('Pas encore', 'orange')),
    h('td', {}, isAdminPlus()
      ? h('button', { class: 'btn danger sm', onclick: () => remove(w) }, 'Retirer')
      : '')));

  root.append(
    h('p', { class: 'page-intro' },
      "Les personnes qui ont laissé leur adresse sur le site pour être prévenues de la sortie de l'application. Une adresse par personne, jamais de doublon. Chacune reçoit un e-mail de confirmation à l'inscription (Brevo). Le jour du lancement : exporter la liste, envoyer un seul e-mail avec les liens des stores, puis supprimer les adresses, comme promis sur le site."),
    h('div', { class: 'grid k4' },
      h('div', { class: 'stat' }, h('div', { class: 'label kicker', text: 'Inscrits' }), h('div', { class: 'value', text: num(data.total) })),
      h('div', { class: 'stat' }, h('div', { class: 'label kicker', text: '7 derniers jours' }), h('div', { class: 'value', text: num(data.week) })),
      h('div', { class: 'stat' }, h('div', { class: 'label kicker', text: 'iPhone' }), h('div', { class: 'value', text: num(ios) })),
      h('div', { class: 'stat' }, h('div', { class: 'label kicker', text: 'Android' }), h('div', { class: 'value', text: num(android) }))),
    h('div', { class: 'card' },
      h('div', { class: 'btn-row', style: { marginBottom: items.length ? '16px' : '0' } },
        h('button', { class: 'btn sm', onclick: exportCsv, disabled: !items.length }, 'Exporter en CSV'),
        h('button', { class: 'btn ghost sm', onclick: copyEmails, disabled: !items.length }, 'Copier les adresses')),
      items.length
        ? h('div', { class: 'table-wrap' }, h('table', {},
            h('thead', {}, h('tr', {},
              h('th', {}, 'Adresse'), h('th', {}, 'Téléphone'), h('th', {}, 'Inscrit le'),
              h('th', {}, 'Confirmation'), h('th', {}, 'Prévenu'), h('th', {}))),
            h('tbody', {}, ...rows)))
        : empty("Personne pour le moment. Le formulaire est en bas de la page d'accueil du site.")));
}

// ---------------------------------------------------------------------------
// Courrier : une messagerie, comme un client mail (migrations 057, 062, 081)
// ---------------------------------------------------------------------------
// Trois colonnes sur grand écran : les dossiers, la liste, le message ouvert.
// Sur téléphone : les dossiers en pastilles, la liste, et le message en plein
// écran avec un retour. Les non lus sont en gras ; ouvrir un message le marque
// lu. On répond sans quitter le backoffice : la réponse part de
// support@zola-rdc.com par Brevo (fonction admin-mail-reply), dans le même
// fil chez le destinataire, et reste visible sous le message.

const MAIL_CATEGORY = {
  securite: ['Sécurité des enfants', 'red'],
  partenaires: ['Partenariat', 'orange'],
  contact: ['Contact', 'blue'],
  support: ['Support', 'grey'],
  waitlist_reply: ["Réponse liste d'attente", 'green'],
  other: ['Autre', 'grey'],
};

// Couleur de la pastille d'initiales, par catégorie.
const MAIL_TINT = {
  securite: ['#fef2f2', '#dc2626'],
  partenaires: ['#fff7ed', '#c2410c'],
  contact: ['#eff6ff', '#2563eb'],
  support: ['#f3f4f6', '#374151'],
  waitlist_reply: ['#f0fdf4', '#15803d'],
  other: ['#f3f4f6', '#374151'],
};

const MAIL_FOLDERS = [
  { key: 'inbox', label: 'À traiter', icon: '<path d="M4 4h16v12H8l-4 4z"/>', test: (m) => m.status === 'new' },
  { key: 'unread', label: 'Non lus', icon: '<circle cx="12" cy="12" r="4"/>', test: (m) => !m.read_at },
  { key: 'all', label: 'Tous les messages', icon: '<path d="M3 7l9 6 9-6"/><rect x="3" y="5" width="18" height="14" rx="2"/>', test: () => true },
  { sep: 'Par sujet' },
  { key: 'securite', label: 'Sécurité des enfants', test: (m) => m.category === 'securite' },
  { key: 'partenaires', label: 'Partenariats', test: (m) => m.category === 'partenaires' },
  { key: 'contact', label: 'Contact', test: (m) => m.category === 'contact' },
  { key: 'support', label: 'Support', test: (m) => m.category === 'support' },
  { key: 'waitlist_reply', label: "Liste d'attente", test: (m) => m.category === 'waitlist_reply' },
  { key: 'site', label: 'Formulaire du site', test: (m) => m.source === 'site' },
  { key: 'app', label: "Depuis l'application", test: (m) => m.source === 'app' },
  { sep: 'Archives' },
  { key: 'done', label: 'Traités', icon: '<path d="M5 12l4 4 10-10"/>', test: (m) => m.status !== 'new' },
  // La corbeille (migration 086) : on y restaure ou on supprime pour de bon.
  { key: 'trash', label: 'Corbeille', test: (m) => !!m.deleted_at },
];

// Chaque adresse ouvre le bon client mail, avec la réponse déjà adressée.
function mailReplyHref(m) {
  const subject = /^re:/i.test(m.subject || '') ? m.subject : `Re: ${m.subject || ''}`;
  return `mailto:${encodeURIComponent(m.from_address || '')}?subject=${encodeURIComponent(subject)}`;
}

const mailSender = (m) => m.from_name || m.from_address || 'Expéditeur inconnu';
const mailInitials = (m) => {
  const base = (m.from_name || m.from_address || '?').replace(/[<>"]/g, '').trim();
  const parts = base.split(/[\s._@-]+/).filter(Boolean);
  return ((parts[0]?.[0] || '?') + (parts[1]?.[0] || '')).toUpperCase();
};
const replySubject = (s) => (/^re\s*:/i.test(s || '') ? s : `Re: ${s || '(sans objet)'}`);

// Heure si c'est aujourd'hui, « hier », sinon la date courte.
function mailWhen(v) {
  if (!v) return '';
  const d = new Date(v);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' }).format(d);
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return 'hier';
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) }).format(d);
}

function mailAvatar(m, big) {
  const [bg, fg] = MAIL_TINT[m.category] || MAIL_TINT.other;
  return h('div', { class: `mx-avatar${big ? ' lg' : ''}`, style: { background: bg, color: fg }, text: mailInitials(m) });
}

const FORM_FIELDS = { phone: 'Téléphone', topic: 'Sujet choisi' };

async function pageMail(root) {
  const data = await rpc('admin_list_inbound_mail', { p_status: null, p_limit: 1000 });
  const all = data.items || [];
  // Hors corbeille, chaque dossier ne voit que les messages non supprimés.
  const live = all.filter((m) => !m.deleted_at);
  const pool = (f) => (f.key === 'trash' ? all : live);
  const items = live;
  const folder = MAIL_FOLDERS.find((f) => f.key === state.mailFolder) || MAIL_FOLDERS[0];
  state.mailFolder = folder.key;

  const shell = h('div', { class: `mx${state.mailOpen ? ' reading' : ''}` });

  // --- Dossiers ---------------------------------------------------------------
  const folders = h('nav', { class: 'mx-folders', 'aria-label': 'Dossiers' },
    ...MAIL_FOLDERS.map((f) => {
      if (f.sep) return h('div', { class: 'mx-sep', text: f.sep });
      const count = f.key === 'done' || f.key === 'all' || f.key === 'trash'
        ? pool(f).filter(f.test).length
        : items.filter((m) => f.test(m) && (f.key === 'unread' ? true : m.status === 'new')).length;
      const urgent = f.key === 'securite' && count > 0;
      return h('button', {
        class: `mx-folder${f.key === folder.key ? ' on' : ''}`,
        onclick: () => { state.mailFolder = f.key; state.mailOpen = null; go('mail'); },
      },
        h('span', { class: 'mx-folder-label', text: f.label }),
        count ? h('span', { class: `mx-folder-count${urgent ? ' alert' : ''}`, text: String(count) }) : null);
    }));

  // --- Liste ------------------------------------------------------------------
  const list = pool(folder).filter(folder.test);

  // Corbeille : on y envoie, on en sort, on la vide. Supprimer pour de bon
  // demande toujours une confirmation et n'est pas réversible.
  const trash = async (ids, deleted) => {
    try {
      await rpc('admin_trash_inbound_mail', { p_ids: ids, p_deleted: deleted });
      toast(deleted
        ? (ids.length > 1 ? `${ids.length} messages mis à la corbeille.` : 'Message mis à la corbeille.')
        : 'Message restauré.');
      state.mailOpen = null;
      paintMailCount();
      go('mail');
    } catch (e) { toast(errText(e), true); }
  };
  const purge = async (ids) => {
    const ok = await ask({
      title: ids.length > 1 ? 'Vider la corbeille' : 'Supprimer pour de bon',
      text: ids.length > 1
        ? `Les ${ids.length} messages de la corbeille et leurs réponses seront effacés. Ce n’est pas réversible.`
        : 'Ce message et ses réponses seront effacés. Ce n’est pas réversible.',
      confirmLabel: 'Supprimer',
      danger: true,
    });
    if (!ok) return;
    try {
      const n = await rpc('admin_purge_inbound_mail', { p_ids: ids });
      toast(n > 1 ? `${n} messages supprimés.` : 'Message supprimé.');
      state.mailOpen = null;
      go('mail');
    } catch (e) { toast(errText(e), true); }
  };
  const listEl = h('div', { class: 'mx-list', role: 'list' },
    ...list.map((m) => {
      const cat = MAIL_CATEGORY[m.category] || MAIL_CATEGORY.other;
      const unread = !m.read_at;
      return h('button', {
        class: `mx-item${unread ? ' unread' : ''}${state.mailOpen === m.id ? ' on' : ''}${m.category === 'securite' && m.status === 'new' ? ' urgent' : ''}`,
        role: 'listitem',
        onclick: () => openMail(m.id),
      },
        mailAvatar(m),
        h('div', { class: 'mx-item-main' },
          h('div', { class: 'mx-item-top' },
            h('span', { class: 'mx-item-from', text: mailSender(m) }),
            h('span', { class: 'mx-item-when', text: mailWhen(m.received_at) })),
          h('div', { class: 'mx-item-subject', text: m.subject || '(sans objet)' }),
          h('div', { class: 'mx-item-snippet', text: (m.body_preview || '').replace(/\s+/g, ' ').slice(0, 160) }),
          h('div', { class: 'mx-item-tags' },
            h('span', { class: `mx-tag ${cat[1]}`, text: cat[0] }),
            m.source === 'site' ? h('span', { class: 'mx-tag grey', text: 'Site' }) : null,
            m.source === 'app' ? h('span', { class: 'mx-tag grey', text: 'App' }) : null,
            m.replies ? h('span', { class: 'mx-tag ok', text: `Répondu${m.replies > 1 ? ` ×${m.replies}` : ''}` }) : null,
            m.status !== 'new' && !m.replies ? h('span', { class: 'mx-tag ok', text: 'Traité' }) : null)));
    }));

  const listPane = h('section', { class: 'mx-list-pane' },
    h('div', { class: 'mx-list-head' },
      h('div', {},
        h('h2', { text: folder.label }),
        h('div', { class: 'hint', text: `${num(list.length)} message${list.length > 1 ? 's' : ''}${list.filter((m) => !m.read_at).length ? `, ${num(list.filter((m) => !m.read_at).length)} non lu(s)` : ''}` })),
      folder.key === 'trash' && list.length
        ? h('button', { class: 'btn ghost sm danger', onclick: () => purge(list.map((m) => m.id)) }, 'Vider la corbeille')
        : null),
    list.length ? listEl : h('div', { class: 'mx-empty' },
      h('b', { text: folder.key === 'inbox' ? 'Tout est traité.' : folder.key === 'trash' ? 'La corbeille est vide.' : 'Aucun message ici.' }),
      h('span', { text: folder.key === 'trash'
        ? 'Un message supprimé arrive ici. Tu peux encore le restaurer, ou le supprimer pour de bon.'
        : 'Les nouveaux messages arrivent ici dès leur réception, sur les boîtes du domaine ou par le formulaire du site.' })));

  // --- Lecture ----------------------------------------------------------------
  const reader = h('section', { class: 'mx-reader' },
    h('div', { class: 'mx-empty center' },
      h('span', { class: 'mx-empty-icon', svg: '<svg viewBox="0 0 24 24" width="44" height="44" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>' }),
      h('b', { text: 'Choisis un message' }),
      h('span', { text: 'Il s’affiche ici, avec ses réponses et de quoi y répondre.' })));

  async function openMail(id) {
    state.mailOpen = id;
    shell.classList.add('reading');
    for (const el of listEl.querySelectorAll('.mx-item')) el.classList.remove('on');
    const idx = list.findIndex((m) => m.id === id);
    listEl.children[idx]?.classList.add('on');
    listEl.children[idx]?.classList.remove('unread');
    reader.replaceChildren(h('div', { class: 'mx-loading', text: 'Ouverture…' }));
    let m;
    try { m = await rpc('admin_get_inbound_mail', { p_id: id }); }
    catch (e) { reader.replaceChildren(h('div', { class: 'mx-empty center' }, h('b', { text: 'Message indisponible.' }), h('span', { text: errText(e) }))); return; }
    const item = all.find((x) => x.id === id);
    m.deleted_at = item?.deleted_at || null;
    if (item && !item.read_at) { item.read_at = new Date().toISOString(); paintMailCount(); }
    paintReader(m);
  }

  function paintReader(m) {
    const cat = MAIL_CATEGORY[m.category] || MAIL_CATEGORY.other;
    const isNew = m.status === 'new';

    const act = async (fn, ok) => {
      try { await fn(); toast(ok); go('mail'); } catch (e) { toast(errText(e), true); }
    };
    const markDone = async () => {
      const v = await ask({
        title: 'Marquer comme traité',
        text: `« ${m.subject || '(sans objet)'} » de ${mailSender(m)}. Une note courte aide à retrouver ce qui a été fait.`,
        confirmLabel: 'Traité',
        fields: [{ name: 'note', label: 'Note (facultative)', type: 'text', placeholder: 'Ex. Rappelé par téléphone' }],
      });
      if (!v) return;
      act(() => rpc('admin_handle_inbound_mail', { p_id: m.id, p_handled: true, p_note: v.note || null }), 'Message marqué comme traité.');
    };

    const toolbar = h('div', { class: 'mx-toolbar' },
      h('button', { class: 'mx-back', onclick: () => { state.mailOpen = null; shell.classList.remove('reading'); }, 'aria-label': 'Retour à la liste' },
        h('span', { svg: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 18l-6-6 6-6"/></svg>' })),
      h('div', { class: 'mx-toolbar-actions' },
        h('button', { class: 'btn sm', onclick: () => composer.scrollIntoView({ behavior: 'smooth', block: 'center' }) || bodyInput.focus() }, 'Répondre'),
        isNew
          ? h('button', { class: 'btn ghost sm', onclick: markDone }, 'Marquer traité')
          : h('button', { class: 'btn ghost sm', onclick: () => act(() => rpc('admin_handle_inbound_mail', { p_id: m.id, p_handled: false, p_note: null }), 'Message remis à traiter.') }, 'Remettre à traiter'),
        h('button', { class: 'btn ghost sm', onclick: () => act(() => rpc('admin_mark_inbound_mail_unread', { p_id: m.id }), 'Marqué non lu.') }, 'Non lu'),
        h('button', {
          class: 'btn ghost sm',
          onclick: async () => {
            try { await navigator.clipboard.writeText(m.from_address || ''); toast('Adresse copiée.'); }
            catch { toast('Copie impossible dans ce navigateur.', true); }
          },
        }, 'Copier l’adresse'),
        ...(m.deleted_at
          ? [
              h('button', { class: 'btn ghost sm', onclick: () => trash([m.id], false) }, 'Restaurer'),
              h('button', { class: 'btn ghost sm danger', onclick: () => purge([m.id]) }, 'Supprimer pour de bon'),
            ]
          : [h('button', { class: 'btn ghost sm danger', onclick: () => trash([m.id], true), title: 'Mettre à la corbeille' }, 'Supprimer')])));

    const meta = h('div', { class: 'mx-meta' },
      mailAvatar(m, true),
      h('div', { class: 'mx-meta-text' },
        h('div', { class: 'mx-meta-from' }, h('b', { text: mailSender(m) }),
          m.from_name ? h('span', { class: 'hint', text: ` <${m.from_address}>` }) : null),
        h('div', { class: 'hint', text: `À ${(m.to_addresses || []).join(', ') || m.mailbox || 'support@zola-rdc.com'}${m.source === 'site' ? ', via le formulaire du site' : m.source === 'app' ? ", depuis l'application" : ''}` }),
        h('div', { class: 'hint', text: fmtFull(m.received_at) })));

    const form = m.form
      ? h('dl', { class: 'kv mx-form' },
          ...Object.entries(FORM_FIELDS).flatMap(([k, label]) => (m.form[k] ? [h('dt', { text: label }), h('dd', { text: m.form[k] })] : [])),
          ...(m.form.details && typeof m.form.details === 'object'
            ? Object.entries(m.form.details).flatMap(([k, v]) => (v ? [h('dt', { text: k }), h('dd', { text: String(v) })] : []))
            : []))
      : null;

    const status = m.deleted_at
      ? h('div', { class: 'mx-banner' },
          h('b', { text: 'Dans la corbeille' }),
          h('span', { text: ` depuis le ${fmtFull(m.deleted_at)}. Restaure-le pour le remettre dans les dossiers.` }))
      : !isNew
      ? h('div', { class: 'mx-banner ok' },
          h('b', { text: 'Traité' }),
          h('span', { text: ` ${m.handled_at ? `le ${fmtFull(m.handled_at)}` : ''}${m.handled_by_email ? ` par ${m.handled_by_email}` : ''}${m.note ? `. ${m.note}` : ''}` }))
      : m.category === 'securite'
        ? h('div', { class: 'mx-banner alert' }, h('b', { text: 'Sécurité des enfants.' }), h('span', { text: ' À traiter en priorité, chaque action reste dans l’historique.' }))
        : null;

    const thread = (m.replies || []).map((r) => h('div', { class: 'mx-reply' },
      h('div', { class: 'mx-reply-head' },
        h('b', { text: 'Réponse envoyée' }),
        h('span', { class: 'hint', text: ` ${fmtFull(r.created_at)}${r.sent_by_email ? ` par ${r.sent_by_email}` : ''}` })),
      h('div', { class: 'hint', text: `À ${r.to_address}, objet « ${r.subject} »` }),
      h('div', { class: 'mx-body', text: r.body })));

    // --- Réponse ------------------------------------------------------------
    const subjectInput = h('input', { type: 'text', value: replySubject(m.subject), maxlength: '300' });
    const bodyInput = h('textarea', { rows: '7', placeholder: `Écris ta réponse à ${mailSender(m)}…` });
    const keepOpen = h('input', { type: 'checkbox' });
    const sendBtn = h('button', { class: 'btn' }, 'Envoyer');
    const canReply = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(m.from_address || '');

    sendBtn.addEventListener('click', async () => {
      const body = bodyInput.value.trim();
      if (body.length < 2) { toast('La réponse est vide.', true); return; }
      sendBtn.disabled = true; sendBtn.textContent = 'Envoi…';
      try {
        const { data: res, error } = await supabase.functions.invoke('admin-mail-reply', {
          body: { mailId: m.id, subject: subjectInput.value.trim(), body, markHandled: !keepOpen.checked },
        });
        if (error || !res?.ok) throw error || new Error('Envoi refusé.');
        toast(`Réponse envoyée à ${m.from_address}.`);
        go('mail');
      } catch (e) {
        toast(`Envoi impossible. ${errText(e)}`, true);
        sendBtn.disabled = false; sendBtn.textContent = 'Envoyer';
      }
    });

    const composer = h('div', { class: 'mx-composer' },
      h('div', { class: 'mx-composer-head' },
        h('b', { text: 'Répondre' }),
        h('span', { class: 'hint', text: `De support@zola-rdc.com à ${m.from_address || '—'}` })),
      canReply
        ? h('div', {},
            h('label', { class: 'field' }, 'Objet'), subjectInput,
            h('label', { class: 'field', style: { marginTop: '10px' } }, 'Message'), bodyInput,
            h('div', { class: 'mx-composer-foot' },
              h('label', { class: 'mx-check' }, keepOpen, h('span', { text: 'Laisser à traiter après l’envoi' })),
              h('div', { class: 'btn-row' },
                h('a', { class: 'btn ghost sm', href: mailReplyHref(m) }, 'Ouvrir dans ma messagerie'),
                sendBtn)))
        : h('p', { class: 'hint', text: 'Pas d’adresse valide pour répondre à ce message.' }));

    reader.replaceChildren(
      toolbar,
      h('div', { class: 'mx-reader-scroll' },
        h('div', { class: 'mx-subject' },
          h('h1', { text: m.subject || '(sans objet)' }),
          h('div', { class: 'mx-item-tags' },
            h('span', { class: `mx-tag ${cat[1]}`, text: cat[0] }),
            isNew ? h('span', { class: `mx-tag ${m.category === 'securite' ? 'red' : 'orange'}`, text: 'À traiter' }) : h('span', { class: 'mx-tag ok', text: 'Traité' }))),
        status,
        meta,
        form,
        h('div', { class: 'mx-body', text: m.body || '(Ce message n’a pas de texte. Ouvre la boîte support@zola-rdc.com pour le voir en entier.)' }),
        (m.attachments || []).length
          ? h('div', { class: 'hint', style: { marginTop: '10px' }, text: `${m.attachments.length} pièce(s) jointe(s), à consulter dans la boîte mail.` })
          : null,
        ...thread,
        composer));
  }

  shell.append(folders, listPane, reader);
  root.append(shell);

  if (state.mailOpen && list.some((m) => m.id === state.mailOpen)) openMail(state.mailOpen);
  else state.mailOpen = null;
}

// Compteur de la barre latérale, comme pour les vérifications.
async function paintMailCount() {
  try {
    const c = await rpc('admin_inbound_mail_counts');
    const el = $('nav-count-mail');
    el.textContent = String(c.new);
    el.classList.toggle('hidden', !c.new);
    el.classList.toggle('alert', !!c.securite_new);
  } catch { /* file indisponible : pas de compteur */ }
}

// ---------------------------------------------------------------------------
// Partenaires (migration 103)
// ---------------------------------------------------------------------------

// Un partenaire (bar, restaurant, marque) crée son compte sur /partenaires et
// dépose un dossier. L'équipe le valide ici. Un partenaire validé voit ses
// soirées, leur affiche et leurs chiffres agrégés, jamais les participants.
// Ses demandes de soirée arrivent ici : « Créer la soirée » crée la ligne
// dans Soirées, déjà rattachée au partenaire.

const PARTNER_STATUS = {
  pending: ['En attente', 'orange'],
  approved: ['Validé', 'green'],
  rejected: ['Refusé', 'red'],
  suspended: ['Suspendu', 'red'],
};
const PARTNER_TYPES = {
  bar: 'Bar, lounge', restaurant: 'Restaurant', club: 'Boîte de nuit', hotel: 'Hôtel',
  salle: 'Salle de fêtes', marque: 'Marque, entreprise', organisateur: "Organisateur d'événements", autre: 'Autre',
};
const PARTNER_COUNTRY = { CD: 'RDC', CG: 'Congo-Brazzaville' };

async function paintPartnerCount() {
  try {
    const d = await rpc('admin_list_partners', { p_status: 'pending' });
    const n = (d.counts?.pending || 0) + (d.counts?.requests || 0);
    const el = $('nav-count-partners');
    el.textContent = String(n);
    el.classList.toggle('hidden', !n);
  } catch { /* pas de compteur */ }
}

async function handleRequest(r, action) {
  if (action === 'decline') {
    const v = await ask({
      title: 'Refuser cette demande',
      text: 'Le partenaire lira ce motif dans son espace.',
      confirmLabel: 'Refuser', danger: true,
      fields: [{ name: 'note', label: 'Motif', type: 'textarea', required: true, placeholder: 'Date déjà prise, lieu à confirmer…' }],
    });
    if (!v) return false;
    try { await rpc('admin_handle_partner_request', { p_id: r.id, p_action: 'decline', p_note: v.note }); }
    catch (e) { toast(errText(e), true); return false; }
    toast('Demande refusée.');
    return true;
  }
  const v = await ask({
    title: 'Créer la soirée',
    text: `La soirée est créée tout de suite, rattachée à ${r.venue_name}, avec l'accès ouvert. Le partenaire la voit aussitôt dans son espace avec son affiche.`,
    confirmLabel: 'Créer la soirée',
    fields: [
      { name: 'name', label: 'Nom de la soirée', value: r.name, required: true },
      { name: 'price', label: `Prix d'entrée en ${r.currency} (0 = libre)`, type: 'number', value: String(r.price ?? 0) },
      { name: 'ends', label: 'Fin', type: 'datetime-local', value: toLocalInput(r.ends_at) },
      { name: 'note', label: 'Mot pour le partenaire (facultatif)', type: 'textarea' },
    ],
  });
  if (!v) return false;
  const price = parseInt(v.price || '0', 10);
  if (!Number.isFinite(price) || price < 0) { toast('Prix invalide.', true); return false; }
  if (!priceAccepted(price, r.currency)) return false;
  try {
    await rpc('admin_handle_partner_request', {
      p_id: r.id, p_action: 'create', p_note: v.note || null, p_name: v.name, p_price: price,
      p_ends_at: v.ends ? new Date(v.ends).toISOString() : null,
    });
  } catch (e) { toast(errText(e), true); return false; }
  toast('Soirée créée. Elle est dans Soirées et dans l’espace du partenaire.');
  return true;
}

function requestRow(r, after) {
  const when = `${fmtFull(r.starts_at)}${r.ends_at ? ` → ${fmtFull(r.ends_at)}` : ''}`;
  return h('tr', {},
    h('td', { 'data-l': 'Soirée' }, h('b', { text: r.name }),
      r.notes ? h('div', { class: 'hint', text: r.notes }) : null),
    h('td', { 'data-l': 'Partenaire' }, h('b', { text: r.venue_name }),
      h('div', { class: 'hint', text: `${r.city} · ${r.contact_name} · ${r.phone}` })),
    h('td', { 'data-l': 'Date', class: 'hint', text: when }),
    h('td', { 'data-l': 'Entrée', text: r.price > 0 ? `${num(r.price)} ${r.currency}` : 'Libre' }),
    h('td', { 'data-l': 'Attendus', text: r.expected_guests ? num(r.expected_guests) : '—' }),
    h('td', { 'data-l': 'Action' },
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn sm', onclick: async () => { if (await handleRequest(r, 'create')) after(); } }, 'Créer la soirée'),
        h('button', { class: 'btn ghost sm', onclick: async () => { if (await handleRequest(r, 'decline')) after(); } }, 'Refuser'))));
}

async function pagePartners(root) {
  state.partnerFilter = state.partnerFilter ?? 'pending';
  const [d, requests] = await Promise.all([
    rpc('admin_list_partners', { p_status: state.partnerFilter === 'all' ? null : state.partnerFilter }),
    rpc('admin_list_partner_requests', { p_status: 'pending' }),
  ]);
  const c = d.counts || {};
  const reload = () => go('partners');

  const chips = [
    ['pending', `En attente (${num(c.pending)})`], ['approved', `Validés (${num(c.approved)})`],
    ['rejected', `Refusés (${num(c.rejected)})`], ['suspended', `Suspendus (${num(c.suspended)})`], ['all', 'Tous'],
  ].map(([value, label]) => h('button', {
    class: `chip${state.partnerFilter === value ? ' on' : ''}`,
    onclick: () => { state.partnerFilter = value; go('partners'); },
  }, label));

  const rows = (d.items || []).map((p) => h('tr', { class: 'clickable', onclick: () => openPartner(p) },
    h('td', { 'data-l': 'Partenaire' }, h('b', { text: p.venue_name }),
      h('div', { class: 'hint', text: PARTNER_TYPES[p.venue_type] || p.venue_type })),
    h('td', { 'data-l': 'Ville', text: `${p.city}, ${PARTNER_COUNTRY[p.country] || p.country}` }),
    h('td', { 'data-l': 'Contact' }, p.contact_name, h('div', { class: 'hint', text: `${p.phone} · ${p.email}` })),
    h('td', { 'data-l': 'Soirées', text: `${num(p.events)}${p.pending_requests ? ` (+${p.pending_requests} demandée${p.pending_requests > 1 ? 's' : ''})` : ''}` }),
    h('td', { 'data-l': 'Dossier', class: 'hint', text: fmtFull(p.created_at) }),
    h('td', { 'data-l': 'Statut' }, pill(...(PARTNER_STATUS[p.status] || [p.status, 'grey'])))));

  root.append(
    h('p', { class: 'page-intro' },
      "Les partenaires créent leur compte sur zola-rdc.com/partenaires et déposent un dossier. Une fois validé ici, le partenaire voit dans son espace ses soirées, leur affiche avec le code QR, et leurs chiffres (entrées, likes, matchs, profils vérifiés), jamais l'identité des participants. Il y demande aussi ses soirées : elles arrivent ci-dessous."),
    h('div', { class: 'grid k4' },
      statCard('Dossiers en attente', num(c.pending), 'à valider ou refuser', c.pending ? 'alert' : null),
      statCard('Demandes de soirée', num(c.requests), 'à créer ou refuser', c.requests ? 'alert' : null),
      statCard('Partenaires validés', num(c.approved), 'accès à leur espace'),
      statCard('Refusés ou suspendus', num((c.rejected || 0) + (c.suspended || 0)), 'sans accès')),
    h('div', { class: 'card' },
      h('h2', { text: 'Demandes de soirée' }),
      requests.length
        ? h('div', { class: 'table-wrap' }, h('table', {},
            h('thead', {}, h('tr', {}, h('th', {}, 'Soirée'), h('th', {}, 'Partenaire'), h('th', {}, 'Date'),
              h('th', {}, 'Entrée'), h('th', {}, 'Attendus'), h('th', {}, 'Action'))),
            h('tbody', {}, ...requests.map((r) => requestRow(r, reload)))))
        : empty('Aucune demande en attente.')),
    h('div', { class: 'card' },
      h('h2', { text: 'Dossiers' }),
      h('div', { class: 'chips', style: { margin: '8px 0 12px' } }, ...chips),
      rows.length
        ? h('div', { class: 'table-wrap' }, h('table', {},
            h('thead', {}, h('tr', {}, h('th', {}, 'Partenaire'), h('th', {}, 'Ville'), h('th', {}, 'Contact'),
              h('th', {}, 'Soirées'), h('th', {}, 'Dossier'), h('th', {}, 'Statut'))),
            h('tbody', {}, ...rows)))
        : empty('Aucun dossier dans cette liste.')));
  paintPartnerCount();
}

async function reviewPartner(p, status) {
  const labels = {
    approved: ['Valider ce partenaire', "Il accède tout de suite à son espace : ses soirées, leurs affiches et leurs chiffres. Pensez à le prévenir par téléphone ou WhatsApp.", 'Valider'],
    rejected: ['Refuser ce dossier', 'Le partenaire lira ce motif et pourra corriger puis renvoyer son dossier.', 'Refuser'],
    suspended: ['Suspendre ce partenaire', "Il perd l'accès à son espace. Ses soirées continuent de fonctionner : fermez-les dans Soirées si besoin.", 'Suspendre'],
    pending: ['Remettre en attente', 'Le dossier repasse en examen et le partenaire perd l’accès à son espace en attendant.', 'Remettre en attente'],
  }[status];
  const needNote = status === 'rejected' || status === 'suspended';
  const v = await ask({
    title: labels[0], text: labels[1], confirmLabel: labels[2], danger: needNote,
    fields: [{ name: 'note', label: needNote ? 'Motif (lu par le partenaire)' : 'Note (facultatif, lue par le partenaire)', type: 'textarea', required: needNote }],
  });
  if (!v) return;
  try { await rpc('admin_review_partner', { p_user: p.user_id, p_status: status, p_note: v.note || null }); }
  catch (e) { toast(errText(e), true); return; }
  toast({ approved: 'Partenaire validé.', rejected: 'Dossier refusé.', suspended: 'Partenaire suspendu.', pending: 'Dossier remis en attente.' }[status]);
  closeDrawer();
  go('partners');
}

async function openPartner(p) {
  const line = (k, v) => (v ? h('p', {}, h('b', { text: `${k} : ` }), String(v)) : null);
  const { data: evs } = PREVIEW ? { data: [] } : await supabase
    .from('events').select('id, name, price_cdf, currency, qr_token, is_active, ends_at, created_at')
    .eq('partner_id', p.user_id).order('created_at', { ascending: false });

  const actions = {
    pending: ['approved', 'rejected'],
    approved: ['suspended', 'pending'],
    rejected: ['approved', 'pending'],
    suspended: ['approved'],
  }[p.status] || [];
  const btnLabel = { approved: 'Valider', rejected: 'Refuser', suspended: 'Suspendre', pending: 'Remettre en attente' };
  const btnClass = { approved: 'btn sm', rejected: 'btn danger sm', suspended: 'btn danger sm', pending: 'btn ghost sm' };

  openDrawer(
    [h('div', {}, h('div', { style: { fontWeight: '700', fontSize: '1.02rem' }, text: p.venue_name }),
      h('div', { class: 'hint', text: `${PARTNER_TYPES[p.venue_type] || p.venue_type} · ${p.city}, ${PARTNER_COUNTRY[p.country] || p.country}` }))],
    [
      h('div', { class: 'card' },
        h('h2', {}, 'Dossier ', pill(...(PARTNER_STATUS[p.status] || [p.status, 'grey']))),
        line('Compte', p.email),
        line('Responsable', p.contact_name),
        line('Téléphone', p.phone),
        line('Adresse', p.address),
        line('Site', p.website),
        line('Public habituel', p.expected_guests ? `${num(p.expected_guests)} personnes` : null),
        line('Présentation', p.description),
        line('Déposé le', fmtFull(p.created_at)),
        p.reviewed_at ? line('Dernière décision', `${fmtFull(p.reviewed_at)}${p.reviewer_email ? ` par ${p.reviewer_email}` : ''}`) : null,
        line('Motif ou note', p.review_note),
        h('div', { class: 'btn-row', style: { marginTop: '12px' } },
          ...actions.map((st) => h('button', { class: btnClass[st], onclick: () => reviewPartner(p, st) }, btnLabel[st])))),
      h('div', { class: 'card' },
        h('h2', { text: 'Soirées rattachées' }),
        h('p', { class: 'hint' }, 'Une soirée existante se rattache depuis sa fiche, dans Soirées.'),
        (evs || []).length
          ? h('div', { class: 'table-wrap' }, h('table', {},
              h('tbody', {}, ...(evs || []).map((ev) => h('tr', { class: 'clickable', onclick: () => openEventDetail(ev, 0) },
                h('td', {}, h('b', { text: ev.name })),
                h('td', { class: 'hint', text: fmtFull(ev.created_at) }),
                h('td', {}, pill(accessOpen(ev) ? 'Accès ouvert' : 'Accès fermé', accessOpen(ev) ? 'green' : 'grey')))))))
          : empty('Aucune soirée pour ce partenaire.')),
    ]);
}

// ---------------------------------------------------------------------------
// Navigation
// ---------------------------------------------------------------------------


// --- Programme testeur (migration 078, suivi 080) ---------------------------
// Une ligne par personne invitée ou inscrite au programme : ses jours
// confirmés, jour par jour, sa dernière activité et sa récompense. Les jours
// sont comptés au fuseau de Kinshasa, comme dans l'app.
const DAY_MS = 86400000;
const isoDay = (d) => d.toISOString().slice(0, 10);
const addDays = (iso, n) => isoDay(new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY_MS));
const dayLabel = (iso) => new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' })
  .format(new Date(`${iso}T00:00:00Z`));

async function pageTesters(root) {
  const data = await rpc('admin_tester_overview');
  const program = data.program || {};
  const required = program.required_days || 14;
  const today = data.today;
  const people = data.people || [];

  // Le calendrier montre le programme depuis son premier jour : au moins les
  // 14 premières cases, puis chaque jour écoulé, 28 au plus (les plus récents).
  const start = program.starts_on || today;
  const elapsed = Math.max(0, Math.round((Date.parse(today) - Date.parse(start)) / DAY_MS)) + 1;
  const span = Math.min(Math.max(required, elapsed), 28);
  const first = elapsed > 28 ? addDays(today, -27) : start;
  const calendar = Array.from({ length: span }, (_, i) => addDays(first, i));

  const inApp = people.filter((p) => p.user_id).length;
  const offList = people.filter((p) => p.user_id && p.invited === false).length;
  const activeToday = people.filter((p) => p.last_checkin === today).length;
  const done = people.filter((p) => p.completed_at).length;
  const toGrant = people.filter((p) => p.completed_at && !p.granted_at).length;

  const strip = (p) => {
    const set = new Set(p.dates || []);
    return h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '3px', maxWidth: '260px' } },
      ...calendar.map((d) => {
        const on = set.has(d);
        const future = d > today;
        return h('span', {
          title: `${dayLabel(d)}${on ? ', confirmé' : future ? ', à venir' : ', pas confirmé'}`,
          style: {
            width: '14px', height: '14px', borderRadius: '4px', display: 'inline-block',
            background: on ? '#fd267a' : future ? 'transparent' : '#e7e9ee',
            border: d === today ? '2px solid #101113' : future ? '1px dashed #c9ccd4' : '0',
            boxSizing: 'border-box',
          },
        });
      }));
  };

  const grant = async (p) => {
    const v = await ask({
      title: 'Récompense remise',
      text: `Confirme que la récompense de ${p.display_name || p.email} lui a bien été remise.`,
      confirmLabel: 'Marquer remise',
      fields: [{ name: 'note', label: 'Note (facultatif)', placeholder: 'Ex. 3 mois Incognito offerts' }],
    });
    if (!v) return;
    try {
      await rpc('admin_mark_tester_reward', { p_user: p.user_id, p_note: (v.note || '').trim() || null });
      toast('Récompense marquée comme remise.');
      go('testers');
    } catch (e) { toast(errText(e), true); }
  };

  const rewardCell = (p) => {
    if (p.granted_at) return pill(`Remise le ${fmtDate(p.granted_at)}`, 'green');
    if (p.completed_at) {
      return h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' } },
        pill('À remettre', 'orange'),
        h('button', { class: 'btn sm', onclick: (e) => { e.stopPropagation(); grant(p); } }, 'Marquer remise'));
    }
    if (!p.user_id) return pill('Pas encore dans l’app', 'grey');
    return pill(`Encore ${Math.max(required - p.days, 0)} jour(s)`, 'grey');
  };

  const rows = people.map((p) => h('tr', {
    class: p.user_id ? 'clickable' : null,
    onclick: p.user_id ? () => openUser(p.user_id) : null,
  },
    h('td', { 'data-l': 'Testeur' },
      h('b', { text: p.display_name || '—' }),
      h('div', { class: 'hint', text: p.email || p.phone || 'sans adresse' }),
      p.public_id ? h('div', { class: 'hint', text: p.public_id }) : null,
      // Inscrit pendant le programme sans être sur la liste d'invitation.
      p.user_id && p.invited === false
        ? h('div', { style: { marginTop: '4px' } }, pill('Hors liste', 'grey'))
        : null),
    h('td', { 'data-l': 'Jours' },
      h('b', { text: `${p.days} / ${required}` }),
      h('div', { class: 'hint', text: p.last_checkin ? `dernier jour ${dayLabel(p.last_checkin)}` : 'aucun jour confirmé' })),
    h('td', { 'data-l': 'Calendrier' }, strip(p)),
    h('td', { 'data-l': 'Activité', class: 'hint', text: p.last_active_at ? `vu ${ago(p.last_active_at)}` : (p.user_id ? '—' : 'pas de compte') }),
    h('td', { 'data-l': 'Récompense' }, rewardCell(p))));

  const stamp = new Date().toISOString().slice(0, 10);
  const exportCsv = () => {
    const lines = [['email', 'telephone', 'invite', 'pseudo', 'id_public', 'jours', 'dernier_jour', 'derniere_activite', 'termine_le', 'remise_le', 'dates'].join(';')];
    for (const p of people) {
      lines.push([p.email, p.phone, p.invited ? 'oui' : 'non', p.display_name, p.public_id, p.days, p.last_checkin, p.last_active_at,
        p.completed_at, p.granted_at, (p.dates || []).join(' ')].map(csvCell).join(';'));
    }
    downloadText(`zola-testeurs-${stamp}.csv`, '﻿' + lines.join('\r\n'), 'text/csv;charset=utf-8');
  };

  root.append(
    h('p', { class: 'page-intro' },
      `Le défi des ${required} jours. Tout compte créé depuis le début du programme apparaît ici, même si son adresse n’était pas sur la liste d’invitation. Chaque jour où un testeur ouvre Zola, il confirme sa présence d’un appui. Les cases roses sont les jours confirmés, la case encadrée est aujourd’hui. Au ${required}e jour, sa récompense passe « À remettre ». Les jours n’ont pas besoin de se suivre.`),
    h('div', { class: 'grid k4' },
      statCard('Testeurs', num(people.length),
        `${num(inApp)} déjà dans l’app${offList ? `, dont ${num(offList)} hors liste` : ''}`),
      statCard('Actifs aujourd’hui', num(activeToday), 'jour confirmé aujourd’hui', activeToday ? 'good' : null),
      statCard(`${required} jours terminés`, num(done), 'récompense débloquée'),
      statCard('À remettre', num(toGrant), 'récompenses en attente', toGrant ? 'alert' : null)),
    h('div', { class: 'card' },
      h('div', { class: 'btn-row', style: { marginBottom: '12px' } },
        h('button', { class: 'btn ghost sm', onclick: exportCsv }, 'Exporter en CSV')),
      rows.length
        ? h('div', { class: 'table-wrap' }, h('table', {},
            h('thead', {}, h('tr', {},
              h('th', {}, 'Testeur'), h('th', {}, 'Jours'), h('th', {}, 'Calendrier'),
              h('th', {}, 'Activité'), h('th', {}, 'Récompense'))),
            h('tbody', {}, ...rows)))
        : empty('Aucun testeur pour le moment.')));
}

const PAGES = {
  dashboard: ['Tableau de bord', pageDashboard],
  reports: ['Signalements', pageReports],
  verifications: ['Vérifications de profil', pageVerifications],
  safety: ['Sécurité des enfants', pageSafety],
  users: ['Utilisateurs', pageUsers],
  photos: ['Photos', pagePhotos],
  conversation: ['Conversations', pageConversation],
  events: ['Soirées', pageEvents],
  partners: ['Partenaires', pagePartners],
  blog: ['Blog', pageBlog],
  economy: ['Économie', pageEconomy],
  audit: ['Historique des actions', pageAudit],
  team: ['Administrateurs', pageTeam],
  waitlist: ["Liste d'attente", pageWaitlist],
  testers: ['Testeurs', pageTesters],
  messages: ['Messages Zola', pageTeamMessages],
  mail: ['Courrier', pageMail],
  guide: ['Guide de modération', pageGuide],
};

// Rubrique de chaque page, affichée au-dessus du titre dans l'en-tête. Même
// découpage que le menu latéral.
const GROUPS = {
  dashboard: 'Pilotage',
  safety: 'Modération', reports: 'Modération', verifications: 'Modération', photos: 'Modération',
  users: 'Communauté', conversation: 'Communauté', testers: 'Communauté', messages: 'Communauté',
  events: 'Contenu', partners: 'Contenu', blog: 'Contenu',
  mail: 'Contacts', waitlist: 'Contacts',
  team: 'Équipe et réglages', audit: 'Équipe et réglages', guide: 'Équipe et réglages', economy: 'Équipe et réglages',
};

// Recherche de l'en-tête : elle cherche toujours dans la page ouverte.
//   server : la liste vient de la base, limitée à 100 lignes. La recherche
//            repart donc vers la base (Utilisateurs, Signalements).
//   items  : sinon on filtre ce qui est affiché. Par défaut les lignes des
//            tableaux ; certaines pages listent des cartes ou du texte.
// Pas de recherche sur le tableau de bord : il n'y a rien à y chercher.
const SEARCH = {
  dashboard: null,
  safety: { placeholder: 'Chercher un dossier (pseudo, motif)' },
  reports: {
    placeholder: 'Chercher un signalement (pseudo)',
    value: () => state.reportFilter.search,
    server: (q) => { state.reportFilter.search = q; },
  },
  verifications: { placeholder: 'Chercher une vérification (pseudo)', items: '.grid > .card' },
  photos: { placeholder: 'Chercher une photo (pseudo)', items: '.grid > .card' },
  users: {
    placeholder: 'Chercher un membre (pseudo, e-mail, DW-…)',
    value: () => state.userFilter.search,
    server: (q) => { state.userFilter.search = q; },
  },
  conversation: { placeholder: 'Chercher dans les signalements avec conversation' },
  events: { placeholder: 'Chercher une soirée (nom, lieu)' },
  partners: { placeholder: 'Chercher un partenaire (lieu, ville, contact)' },
  blog: { placeholder: 'Chercher un article' },
  mail: { placeholder: 'Chercher un message (expéditeur, objet, texte)', items: '.mx-item' },
  waitlist: { placeholder: 'Chercher une adresse e-mail' },
  messages: { placeholder: 'Chercher un message' },
  team: { placeholder: 'Chercher un administrateur' },
  audit: { placeholder: "Chercher une action (auteur, compte, motif)" },
  guide: { placeholder: 'Chercher dans le guide', items: '.doc > p, .doc li, .doc tbody tr' },
  economy: { placeholder: 'Chercher un réglage ou une opération' },
};

const fold = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// Filtre ce qui est affiché dans la page. Un message remplace la liste quand
// plus rien ne correspond.
function applyLocalSearch() {
  const cfg = SEARCH[state.page];
  const root = $('page-root');
  root.querySelector('.search-empty')?.remove();
  if (!cfg || cfg.server) return;
  const q = fold($('tb-search-input').value.trim());
  const items = [...root.querySelectorAll(cfg.items || 'tbody tr')];
  let shown = 0;
  for (const el of items) {
    const hit = !q || fold(el.textContent).includes(q);
    el.classList.toggle('search-hidden', !hit);
    if (hit) shown += 1;
  }
  // Un tableau dont toutes les lignes sont masquées ne garde pas ses titres
  // de colonnes à vide.
  for (const table of root.querySelectorAll('table')) {
    const visible = table.querySelector('tbody tr:not(.search-hidden)');
    table.querySelector('thead')?.classList.toggle('search-hidden', !!q && !visible);
  }
  if (q && items.length && !shown) {
    root.prepend(h('div', { class: 'search-empty' },
      `Aucun résultat pour « ${$('tb-search-input').value.trim()} » dans cette page.`));
  }
}

// Prépare la barre pour la page ouverte : texte d'aide, valeur, visibilité.
function setupSearch(page, keepQuery) {
  const cfg = SEARCH[page];
  const form = $('tb-search');
  const input = $('tb-search-input');
  form.classList.toggle('hidden', !cfg);
  document.body.classList.toggle('has-search', !!cfg);
  if (!cfg) return;
  input.placeholder = cfg.placeholder;
  input.setAttribute('aria-label', cfg.placeholder);
  if (cfg.server) input.value = cfg.value() || '';
  else if (!keepQuery) input.value = '';
}

function paintCounts(d) {
  const open = d.reports.pending + d.reports.in_review;
  const setCount = (id, value, alert) => {
    const el = $(id);
    el.textContent = String(value);
    el.classList.toggle('hidden', !value);
    el.classList.toggle('alert', !!alert);
  };
  setCount('nav-count-reports', open, false);
  setCount('nav-count-safety', d.safety.csae_open, true);
  setCount('nav-count-photos', d.safety.photos_flagged, false);

  // Pastille rouge dans l'en-tête : les dossiers « mineur suspecté » passent
  // avant tout, quelle que soit la page ouverte.
  const urgent = $('tb-urgent');
  const n = d.safety.csae_open || 0;
  urgent.textContent = n > 1 ? `${n} urgents` : '1 urgent';
  urgent.classList.toggle('hidden', !n);
}

// Le nombre de vérifications en attente ne vient pas du tableau de bord : un
// compte indexé séparé coûte moins cher que de refaire toute l'agrégation.
async function paintVerifCount() {
  try {
    const v = await rpc('admin_list_verifications', { p_status: 'pending', p_limit: 1, p_offset: 0 });
    const el = $('nav-count-verif');
    el.textContent = String(v.pending);
    el.classList.toggle('hidden', !v.pending);
  } catch { /* file indisponible : on n'affiche simplement pas de compteur */ }
}

const closeNav = () => document.body.classList.remove('nav-open');

async function go(page) {
  if (!PAGES[page]) page = 'dashboard';
  const samePage = state.page === page;
  state.page = page;
  setupSearch(page, samePage);
  location.hash = `#/${page}`;
  closeNav();
  window.scrollTo(0, 0);

  closeAccountMenu();

  for (const btn of document.querySelectorAll('.nav-item')) {
    btn.classList.toggle('active', btn.dataset.page === page);
  }
  $('page-title').textContent = PAGES[page][0];
  $('page-crumb').textContent = GROUPS[page] || 'Pilotage';
  document.title = `${PAGES[page][0]} | Backoffice Zola`;

  const root = $('page-root');
  root.replaceChildren(h('p', { class: 'hint', text: 'Chargement…' }));

  try {
    const fresh = h('div');
    await PAGES[page][1](fresh);
    root.replaceChildren(...fresh.childNodes);
    applyLocalSearch();
  } catch (e) {
    root.replaceChildren(h('div', { class: 'card' },
      h('h2', { text: 'Chargement impossible' }),
      h('p', { class: 'hint', text: errText(e) })));
  }
  const stamp = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  $('btn-refresh').title = `Actualiser (dernière mise à jour à ${stamp})`;

  // Le tableau de bord rafraîchit déjà les compteurs ; ailleurs on les
  // recharge en arrière-plan pour que la file reste juste.
  if (page !== 'dashboard') {
    rpc('admin_dashboard').then((d) => { state.dashboard = d; paintCounts(d); }).catch(() => {});
    paintMailCount();
  }
  paintVerifCount();
  if (page !== 'partners') paintPartnerCount();
}

// ---------------------------------------------------------------------------
// Session
// ---------------------------------------------------------------------------

function showView(id) {
  for (const v of ['view-gate', 'view-denied', 'view-app']) $(v).classList.toggle('hidden', v !== id);
}

async function boot() {
  const { data: { session } } = PREVIEW
    ? { data: { session: { user: { id: 'apercu', email: 'equipe@zola-rdc.com' } } } }
    : await supabase.auth.getSession();
  if (!session) { showView('view-gate'); return; }

  let role = null;
  try {
    role = await rpc('my_admin_role');
  } catch (e) { /* traité comme non autorisé */ }

  if (!role) {
    $('denied-email').textContent = session.user.email ?? '';
    showView('view-denied');
    return;
  }

  state.me = {
    user_id: session.user.id,
    email: session.user.email,
    role,
  };
  const roleLabel = { owner: 'Propriétaire', admin: 'Administrateur', moderator: 'Modérateur' }[role] || role;
  const email = session.user.email ?? '';
  $('who-email').textContent = email;
  $('who-role').textContent = roleLabel;
  $('menu-email').textContent = email;
  $('menu-role').textContent = roleLabel;
  $('who-initials').textContent = (email.trim()[0] || '·').toUpperCase();
  showView('view-app');

  const fromHash = location.hash.replace('#/', '');
  await go(PAGES[fromHash] ? fromHash : 'dashboard');
}

$('btn-login').addEventListener('click', async () => {
  const email = $('l-email').value.trim();
  const password = $('l-password').value;
  const msg = $('login-msg');
  msg.classList.add('hidden');
  $('btn-login').disabled = true;
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  $('btn-login').disabled = false;
  if (error) {
    msg.textContent = "Connexion impossible : vérifiez l'adresse et le mot de passe.";
    msg.classList.remove('hidden');
    return;
  }
  await boot();
});

$('l-password').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btn-login').click(); });

const logout = async () => {
  await supabase.auth.signOut();
  state.me = null;
  showView('view-gate');
};

$('btn-logout').addEventListener('click', () => { closeAccountMenu(); logout(); });
$('btn-denied-logout').addEventListener('click', logout);
$('btn-refresh').addEventListener('click', async () => {
  const btn = $('btn-refresh');
  btn.classList.add('spin');
  await go(state.page);
  btn.classList.remove('spin');
});

// Menu du compte (en-tête)
function closeAccountMenu() {
  $('account-menu').classList.add('hidden');
  $('account-btn').setAttribute('aria-expanded', 'false');
}
$('account-btn').addEventListener('click', (e) => {
  e.stopPropagation();
  const open = $('account-menu').classList.toggle('hidden') === false;
  $('account-btn').setAttribute('aria-expanded', String(open));
});
document.addEventListener('click', (e) => {
  if (!e.target.closest('.account')) closeAccountMenu();
});
$('btn-menu-guide').addEventListener('click', () => go('guide'));
$('btn-menu-audit').addEventListener('click', () => go('audit'));

// Recherche de l'en-tête, liée à la page ouverte (voir SEARCH).
let searchTimer = 0;
function runSearch(now) {
  const cfg = SEARCH[state.page];
  if (!cfg) return;
  if (!cfg.server) { applyLocalSearch(); return; }
  clearTimeout(searchTimer);
  const q = $('tb-search-input').value.trim();
  if (q === (cfg.value() || '')) return;
  searchTimer = setTimeout(() => { cfg.server(q); go(state.page); }, now ? 0 : 400);
}
$('tb-search').addEventListener('submit', (e) => { e.preventDefault(); runSearch(true); });
$('tb-search-input').addEventListener('input', () => runSearch(false));
$('tb-urgent').addEventListener('click', () => go('safety'));

// Bouton Retour du navigateur : l'adresse #/page ramène à la bonne page.
window.addEventListener('hashchange', () => {
  const page = location.hash.replace('#/', '');
  if (state.me && PAGES[page] && page !== state.page) go(page);
});

for (const btn of document.querySelectorAll('.nav-item')) {
  btn.addEventListener('click', () => go(btn.dataset.page));
}

$('btn-burger').addEventListener('click', () => document.body.classList.toggle('nav-open'));
$('nav-backdrop').addEventListener('click', closeNav);

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (drawerEl) closeDrawer();
  else { closeNav(); closeAccountMenu(); }
});

boot();
