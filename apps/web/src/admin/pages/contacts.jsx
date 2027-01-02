// Backoffice Zola : Contacts : liste d'attente.
import { useEffect, useState } from 'react';
import {
  h, rpc, ask, toast, errText, fmtDate, fmtFull, ago, num, pill, avatar, sharpImg, photoUrl, empty,
  actionGroup, openDrawer, closeDrawer, go, state, set, isOwner, isAdminPlus, supabase, isPreview,
  statCard, sectionHead, ICONS, iconSvg, csvCell, downloadText, toLocalInput,
  REASONS, STATUSES, SEVERITIES, RESOLUTIONS, AUDIT_LABELS, pageActions,
} from '../core.jsx';
import { kpiStrip, listFoot } from '../ui.jsx';
import {
  openUser, openConversation, openReport, actDeletePhoto, actGrantIncognito, incognitoActive,
} from '../actions.jsx';
import { paintCounts, paintVerifCount, paintMailCount, paintPartnerCount } from '../counts.jsx';
import { openEventDetail, accessOpen, priceAccepted } from '../events.jsx';
import { openPhotoViewer, photoButton } from '../photo-viewer.jsx';

const $ = (id) => document.getElementById(id);

const PLATFORM_LABEL = { ios: 'iPhone', android: 'Android' };

// Finitions de la Liste d'attente, aux couleurs de Zola, posées PAR-DESSUS
// admin-css/mail.css. Injecté une seule fois, scopé à .zx-waitlist : la note
// de rappel devient un encart, les lignes réagissent au survol. Le passage du
// tableau en cartes sur téléphone est déjà géré par admin.css (attributs
// data-l).
const STYLE_ID = 'zola-waitlist-style';
const CSS = `
.zx-waitlist .wl-rule {
  background: var(--subtle); border: 1px solid var(--line);
  border-left: 3px solid var(--accent-line); border-radius: var(--radius-sm);
  padding: 10px 14px; color: var(--muted);
}
.zx-waitlist .wl-table tbody tr:hover td { background: var(--subtle); }
@media (max-width: 760px) {
  .zx-waitlist .wl-table tbody tr:hover td { background: none; }
}
`;

function ensureStyle() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ID)) return;
  const el = document.createElement('style');
  el.id = STYLE_ID;
  el.textContent = CSS;
  document.head.append(el);
}

export async function pageWaitlist(root) {
  ensureStyle();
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
    h('td', { 'data-l': 'Adresse' }, h('span', { class: 'wl-mail', text: w.email })),
    h('td', { 'data-l': 'Téléphone' }, w.platform ? PLATFORM_LABEL[w.platform] : h('span', { class: 'hint', text: 'Non précisé' })),
    h('td', { 'data-l': 'Inscrit le', class: 'hint nowrap', text: fmtFull(w.created_at) }),
    h('td', { 'data-l': 'Confirmation' }, w.welcome_sent_at ? pill('Envoyée', 'green') : pill('Non envoyée', 'grey')),
    h('td', { 'data-l': 'Prévenu' }, w.notified_at ? pill(`le ${fmtDate(w.notified_at)}`, 'green') : pill('Pas encore', 'orange')),
    h('td', { class: 'row-act' }, isAdminPlus()
      ? h('button', { class: 'btn danger sm', onclick: () => remove(w) }, 'Retirer')
      : '')));

  pageActions(
    h('button', { class: 'btn ghost', onclick: copyEmails, disabled: !items.length }, 'Copier les adresses'),
    h('button', { class: 'btn', onclick: exportCsv, disabled: !items.length }, 'Exporter CSV'));

  root.append(h('div', { class: 'zx-waitlist' },
    kpiStrip([
      { label: 'Inscrits', value: num(data.total) },
      { label: '7 derniers jours', value: num(data.week) },
      { label: 'iPhone', value: num(ios) },
      { label: 'Android', value: num(android) },
    ]),
    h('p', { class: 'hint wl-rule', text: 'Jour du lancement : un seul e-mail avec les liens des stores, puis suppression des adresses, comme promis sur le site.' }),
    items.length
      ? h('div', { class: 'table-wrap' }, h('table', { class: 'wl-table' },
          h('thead', {}, h('tr', {},
            h('th', {}, 'Adresse'), h('th', {}, 'Téléphone'), h('th', {}, 'Inscrit le'),
            h('th', {}, 'Confirmation'), h('th', {}, 'Prévenu'), h('th', {}))),
          h('tbody', {}, ...rows)))
      : h('div', { class: 'card' }, empty("Personne pour le moment. Le formulaire est en bas de la page d'accueil du site.")),
    items.length ? listFoot(`${num(items.length)} adresse${items.length > 1 ? 's' : ''}`) : null));
}

// ---------------------------------------------------------------------------
// Partenaires (migration 103)
// ---------------------------------------------------------------------------

// Un partenaire (bar, restaurant, marque) crée son compte sur /partenaires et
// dépose un dossier. L'équipe le valide ici. Un partenaire validé voit ses
// soirées, leur affiche et leurs chiffres agrégés, jamais les participants.
// Ses demandes de soirée arrivent ici : « Créer la soirée » crée la ligne
// dans Soirées, déjà rattachée au partenaire.
