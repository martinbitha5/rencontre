// Backoffice Zola : Contacts : liste d'attente.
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

const $ = (id) => document.getElementById(id);

const PLATFORM_LABEL = { ios: 'iPhone', android: 'Android' };

export async function pageWaitlist(root) {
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
// Partenaires (migration 103)
// ---------------------------------------------------------------------------

// Un partenaire (bar, restaurant, marque) crée son compte sur /partenaires et
// dépose un dossier. L'équipe le valide ici. Un partenaire validé voit ses
// soirées, leur affiche et leurs chiffres agrégés, jamais les participants.
// Ses demandes de soirée arrivent ici : « Créer la soirée » crée la ligne
// dans Soirées, déjà rattachée au partenaire.
