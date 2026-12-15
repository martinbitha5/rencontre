// Backoffice Zola : Accueil (tableau de bord).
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

function barChart(series, key, label) {
  const max = Math.max(1, ...series.map((d) => d[key]));
  const total = series.reduce((t, d) => t + (Number(d[key]) || 0), 0);
  return h('div', { class: 'card' },
    h('div', { class: 'chart-head' },
      h('div', {},
        h('h2', { text: label }),
        h('p', { class: 'hint' }, '14 derniers jours')),
      h('div', { class: 'chart-total' }, num(total), h('small', {}, 'au total'))),
    h('div', { class: 'bars' }, ...series.map((d) => h('div', {
      class: 'b',
      title: `${d.day} : ${d[key]}`,
      style: { height: `${Math.round((d[key] / max) * 100)}%` },
    }, d[key] ? h('span', { text: String(d[key]) }) : null))),
    h('div', { class: 'bars-x' }, ...series.map((d, i) => h('div', {
      text: i % 3 === 0 ? d.day.slice(8) + '/' + d.day.slice(5, 7) : '',
    }))));
}

// Une file de travail : son nombre, ce qu'il veut dire, et un clic pour
// l'ouvrir. Une file vide passe au vert et ne réclame plus d'attention.
const QUEUE_ICONS = { safety: 'shield', reports: 'flag', verifications: 'check', photos: 'photo', mail: 'mail' };

function queueTile({ label, value, sub, page, tone }) {
  const n = Number(value) || 0;
  return h('button', {
    type: 'button',
    class: `queue${n ? ` ${tone || 'blue'}` : ' done'}`,
    onclick: () => go(page),
  },
    h('span', { class: 'q-icon', svg: iconSvg(ICONS[QUEUE_ICONS[page]] || ICONS.list) }),
    h('span', { class: 'q-label', text: label }),
    h('span', { class: 'q-value', text: num(n) }),
    h('span', { class: 'q-sub', text: n ? sub : 'Rien en attente' }));
}

export async function pageDashboard(root) {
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
      statCard('Comptes', num(d.users.total), `${num(d.users.onboarded)} profils complets`, null, 'users'),
      statCard('Actifs sur 24 h', num(d.users.active_24h), `${num(d.users.new_24h)} inscription(s) aujourd'hui`, null, 'pulse'),
      statCard("Liste d'attente", wait ? num(wait.total) : '…', wait ? `${num(wait.week)} cette semaine` : 'Indisponible', null, 'list'),
      statCard('Soirées ouvertes', num(d.activity.events_active), 'En ce moment', null, 'calendar')),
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
