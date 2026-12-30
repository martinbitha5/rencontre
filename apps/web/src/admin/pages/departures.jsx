// Backoffice Zola : Départs (migration 120) : comptes en pause, suppressions
// demandées, comptes effacés et retours.
import { h, rpc, fmtDate, num, pill, avatar, empty, go, state } from '../core.jsx';
import { kpiStrip, listFoot } from '../ui.jsx';
import { openUser } from '../actions.jsx';

const PAGE_SIZE = 100;
const DAY_MS = 864e5;

const VIEWS = {
  deleting: { label: 'Suppression demandée', empty: 'Aucune suppression en attente.' },
  paused: { label: 'En pause', empty: 'Aucun compte en pause.' },
  purged: { label: 'Effacés', empty: 'Aucun compte effacé depuis la mise en place du suivi.' },
  restored: { label: 'Revenus', empty: "Personne n'est encore revenu." },
};

// Temps restant avant l'effacement ; rouge dans les trois derniers jours.
function deadline(d) {
  const days = Math.ceil((new Date(d.purge_at) - Date.now()) / DAY_MS);
  const left = days > 1 ? `${days} jours` : days === 1 ? '1 jour' : 'cette nuit';
  return h('div', {}, pill(left, days <= 3 ? 'red' : 'orange'),
    h('div', { class: 'hint', text: `le ${fmtDate(d.purge_at)}` }),
    d.reminder_sent_at ? h('div', { class: 'hint', text: 'Rappel envoyé par e-mail' }) : null);
}

const KIND = { deleted: 'Suppression', paused: 'Pause' };

export async function pageDepartures(root) {
  const view = VIEWS[state.departureView] ? state.departureView : 'deleting';
  const offset = state.departureOffset || 0;
  const data = await rpc('admin_list_departures', { p_view: view, p_limit: PAGE_SIZE, p_offset: offset });
  const show = (v, o = 0) => { state.departureView = v; state.departureOffset = o; go('departures'); };

  const last = {
    deleting: ['Effacement dans', deadline],
    purged: ['Effacé le', (d) => fmtDate(d.closed_at)],
    restored: ['Revenu le', (d) => `${fmtDate(d.closed_at)} (${KIND[d.kind].toLowerCase()})`],
  }[view]; // la pause n'a pas d'échéance : pas de dernière colonne

  const rows = data.items.map((d) => h('tr', {
    class: d.user_id ? 'clickable' : null,
    onclick: d.user_id ? () => openUser(d.user_id) : null,
  },
    h('td', { 'data-l': 'Membre' }, h('div', { class: 'who-cell' }, avatar(d.photo),
      h('div', {},
        h('div', { class: 'nm', text: d.user_id ? d.display_name || 'Sans nom' : 'Compte effacé' }),
        h('div', { class: 'meta', text: [d.public_id, d.email].filter(Boolean).join(' · ') })))),
    h('td', { 'data-l': 'Sexe', text: d.gender || '—' }),
    h('td', { 'data-l': 'Ville', text: d.city || '—' }),
    h('td', { 'data-l': 'Inscrit', class: 'hint', text: fmtDate(d.signed_up_at) }),
    h('td', { 'data-l': 'Demande', class: 'hint', text: fmtDate(d.created_at) }),
    last ? h('td', { 'data-l': last[0] }, last[1](d)) : null));

  const c = data.counts;
  const total = Number(c[view]) || 0;
  const shown = data.items.length;

  root.append(
    h('div', { class: 'chips' }, ...Object.entries(VIEWS).map(([v, { label }]) => h('button', {
      class: `chip${view === v ? ' on' : ''}`, onclick: () => show(v),
    }, `${label} (${num(c[v])})`))),
    kpiStrip([
      { label: 'Suppressions sur 30 jours', value: num(data.deletions_30d), sub: 'demandes reçues' },
      { label: 'En attente', value: num(c.deleting), sub: `récupérables ${data.grace_days} jours`, onclick: () => show('deleting') },
      { label: 'En pause', value: num(c.paused), sub: 'sans limite de durée', onclick: () => show('paused') },
      { label: 'Revenus', value: num(c.restored), sub: 'pauses et suppressions annulées', onclick: () => show('restored') },
    ]),
    shown
      ? h('div', { class: 'table-wrap' }, h('table', {},
          h('thead', {}, h('tr', {},
            h('th', {}, 'Membre'), h('th', {}, 'Sexe'), h('th', {}, 'Ville'), h('th', {}, 'Inscrit'),
            h('th', {}, view === 'paused' ? 'En pause depuis' : 'Demande'),
            last ? h('th', {}, last[0]) : null)),
          h('tbody', {}, ...rows)))
      : h('div', { class: 'card' }, empty(VIEWS[view].empty)),
    listFoot(shown ? `${num(offset + 1)}–${num(offset + shown)} sur ${num(total)}` : '0 compte',
      total > PAGE_SIZE || offset > 0 ? {
        prev: offset > 0 ? () => show(view, Math.max(0, offset - PAGE_SIZE)) : null,
        next: offset + shown < total ? () => show(view, offset + PAGE_SIZE) : null,
      } : {}),
    view === 'purged'
      ? h('p', { class: 'hint', text: "Nom, e-mail, photos et messages n'existent plus : il ne reste que le numéro du compte, le sexe, la ville et les dates." })
      : null);
}
