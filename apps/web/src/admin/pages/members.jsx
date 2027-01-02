// Backoffice Zola : Membres : utilisateurs, conversations, testeurs.
import { useEffect, useState } from 'react';
import {
  h, rpc, ask, toast, errText, fmtDate, fmtFull, ago, num, pill, avatar, sharpImg, photoUrl, empty,
  actionGroup, openDrawer, closeDrawer, go, state, set, isOwner, isAdminPlus, supabase, isPreview,
  statCard, sectionHead, ICONS, iconSvg, csvCell, downloadText, toLocalInput,
  REASONS, STATUSES, SEVERITIES, RESOLUTIONS, AUDIT_LABELS,
  pageActions,
} from '../core.jsx';
import { kpiStrip, filterBar, listFoot, blockHead } from '../ui.jsx';
import {
  openUser, openConversation, openReport, actDeletePhoto, actGrantIncognito, incognitoActive,
} from '../actions.jsx';
import { paintCounts, paintVerifCount, paintMailCount, paintPartnerCount } from '../counts.jsx';
import { openEventDetail, accessOpen, priceAccepted } from '../events.jsx';
import { openPhotoViewer, photoButton } from '../photo-viewer.jsx';

const $ = (id) => document.getElementById(id);

const AGE_BANDS = {
  '18-24': [18, 24], '25-34': [25, 34], '35-44': [35, 44], '45-54': [45, 54], '55+': [55, null],
};
// Mêmes intentions que l'app (apps/mobile/src/profileOptions.ts).
const GOAL_LABELS = {
  relation_serieuse: 'Relation sérieuse',
  mariage: 'Mariage',
  amitie: 'Amitié',
  rien_de_serieux: 'Rien de sérieux',
  je_me_laisse_surprendre: 'Je me laisse surprendre',
  none: 'Non renseignée',
};

const PAGE_SIZE = 100;

export async function pageUsers(root) {
  const f = state.userFilter;

  // Pagination : la position repart de zéro dès que la vue, la recherche ou
  // un filtre change (la recherche de l'en-tête écrit directement dans f).
  const key = JSON.stringify([f.filter, f.search, f.gender, f.country, f.cityId, f.age, f.goal, f.verified]);
  if (f.pageKey !== key) { f.pageKey = key; f.offset = 0; }
  const offset = f.offset || 0;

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

  const [ageMin, ageMax] = AGE_BANDS[f.age] || [null, null];
  const data = await rpc('admin_list_users', {
    p_search: f.search || null, p_filter: f.filter, p_limit: PAGE_SIZE, p_offset: offset,
    p_gender: f.gender, p_country: f.country, p_city_id: f.cityId,
    p_age_min: ageMin, p_age_max: ageMax, p_goal: f.goal, p_verified: f.verified,
  });

  // Un changement de filtre recharge la page : la base refait le compte.
  const setF = (patch) => { Object.assign(f, patch); go('users'); };

  const COUNTRY = { CD: 'RDC', CG: 'Congo' };
  const cities = (data.cities || []).filter((c) => !f.country || c.country === f.country);
  const filtersOn = f.gender || f.country || f.cityId != null || f.age || f.goal || f.verified != null;
  const filters = filterBar([
    {
      key: 'gender', label: 'Sexe', value: f.gender,
      options: [{ value: 'femme', label: 'Femme' }, { value: 'homme', label: 'Homme' }, { value: 'none', label: 'Non renseigné' }],
      onchange: (v) => setF({ gender: v }),
    },
    {
      key: 'country', label: 'Pays', value: f.country,
      options: [{ value: 'CD', label: 'RDC' }, { value: 'CG', label: 'Congo-Brazzaville' }],
      onchange: (v) => setF({ country: v, cityId: null }),
    },
    {
      key: 'city', label: 'Ville', value: f.cityId,
      options: [...cities.map((c) => ({ value: c.id, label: c.name })), { value: -1, label: 'Non renseignée' }],
      onchange: (v) => setF({ cityId: v == null ? null : Number(v) }),
    },
    {
      key: 'age', label: 'Âge', value: f.age,
      options: Object.keys(AGE_BANDS).map((k) => ({ value: k, label: `${k} ans` })),
      onchange: (v) => setF({ age: v }),
    },
    {
      key: 'goal', label: 'Intention', value: f.goal,
      options: Object.entries(GOAL_LABELS).map(([value, label]) => ({ value, label })),
      onchange: (v) => setF({ goal: v }),
    },
    {
      key: 'verified', label: 'Vérifié', value: f.verified == null ? null : String(f.verified),
      options: [{ value: 'true', label: 'Oui' }, { value: 'false', label: 'Non' }],
      onchange: (v) => setF({ verified: v == null ? null : v === 'true' }),
    },
  ], {
    onclear: () => setF({ gender: null, country: null, cityId: null, age: null, goal: null, verified: null }),
  });

  // Chiffres des comptes filtrés.
  const g = data.by_gender || {};
  const total = Number(data.total) || 0;
  const pct = (n) => (total ? `${Math.round((n / total) * 100)} %` : null);
  const strip = kpiStrip([
    { label: 'Comptes', value: num(total), sub: filtersOn || f.filter !== 'all' || f.search ? 'avec ces filtres' : 'au total' },
    { label: 'Hommes', value: num(g.homme || 0), sub: pct(g.homme || 0), onclick: () => setF({ gender: 'homme' }) },
    { label: 'Femmes', value: num(g.femme || 0), sub: pct(g.femme || 0), onclick: () => setF({ gender: 'femme' }) },
    { label: 'Sexe non renseigné', value: num(g.none || 0), sub: pct(g.none || 0), onclick: () => setF({ gender: 'none' }) },
  ]);

  // Répartitions : un clic sur une ligne applique le filtre.
  const breakdown = (title, rows, onPick) => h('div', { class: 'bd-block' },
    h('h3', { text: title }),
    rows.length
      ? h('div', { class: 'breakdown' }, ...rows.map((r) => h('button', {
          type: 'button', class: 'bd-row', onclick: () => onPick(r.key),
        },
          h('span', { class: 'bd-label', text: r.label }),
          h('span', { class: 'bd-bar' }, h('i', { style: { width: `${total ? Math.max(2, Math.round((r.n / total) * 100)) : 0}%` } })),
          h('span', { class: 'bd-n', text: num(r.n) }))))
      : h('p', { class: 'hint', text: 'Aucun compte.' }));

  const cityRows = (data.by_city || []).map((c) => ({
    key: c.city_id ?? -1,
    label: c.name ? `${c.name}${f.country ? '' : ` (${COUNTRY[c.country] || c.country})`}` : 'Non renseignée',
    n: c.n,
  }));
  const ageOrder = [...Object.keys(AGE_BANDS), 'none'];
  const ageRows = ageOrder.filter((k) => data.by_age?.[k])
    .map((k) => ({ key: k === 'none' ? null : k, label: k === 'none' ? 'Non renseigné' : `${k} ans`, n: data.by_age[k] }));
  const goalRows = Object.entries(data.by_goal || {}).sort((a, b) => b[1] - a[1])
    .map(([k, n]) => ({ key: k, label: GOAL_LABELS[k] || (k === 'none' ? 'Non renseignée' : k), n }));

  const charts = h('details', { class: 'card members-bd', open: !!f.showBreakdown || undefined,
    onToggle: (e) => { f.showBreakdown = e.currentTarget.open; } },
    h('summary', {}, h('span', { text: 'Répartition des comptes' }),
      h('span', { class: 'hint', text: 'par ville, âge et intention' })),
    h('div', { class: 'bd-grid' },
      breakdown('Par ville', cityRows, (k) => setF({ cityId: k })),
      breakdown("Par tranche d'âge", ageRows, (k) => setF({ age: k })),
      breakdown('Par intention', goalRows, (k) => setF({ goal: k }))));

  const stateCell = (u) => {
    if (u.is_banned) return pill('Banni', 'red');
    if (u.account_status === 'deleting') return pill(`Suppression le ${fmtDate(u.purge_at)}`, 'red');
    if (u.account_status === 'paused') return pill('En pause', 'orange');
    if (u.shadowbanned) return pill('Masqué', 'orange');
    if (u.warnings_count) return pill(u.warnings_count > 1 ? `${u.warnings_count} avertissements` : 'Averti', 'orange');
    return pill('Actif', 'grey');
  };

  const rows = data.items.map((u) => h('tr', { class: 'clickable', onclick: () => openUser(u.user_id) },
    h('td', { 'data-l': 'Membre' }, h('div', { class: 'who-cell' }, avatar(u.photo),
      h('div', {},
        h('div', { class: 'nm', text: u.display_name || 'Sans nom' }),
        h('div', { class: 'meta', text: [u.public_id, u.age ? `${u.age} ans` : null, u.gender].filter(Boolean).join(' · ') || 'Profil incomplet' })))),
    h('td', { 'data-l': 'État' }, stateCell(u)),
    h('td', { 'data-l': 'Vérifié' }, u.is_verified ? pill('Vérifié', 'green') : h('span', { class: 'hint', text: 'Non' })),
    h('td', { 'data-l': 'Ville', text: u.city || '—' }),
    h('td', { 'data-l': 'Signalements', class: 'num' },
      u.open_reports ? h('span', { class: 'm-alert', text: num(u.open_reports) }) : h('span', { class: 'hint', text: '0' })),
    h('td', { 'data-l': 'Vu', class: 'hint', text: ago(u.last_active_at) }),
    h('td', { 'data-l': 'Inscrit', class: 'hint', text: fmtDate(u.created_at) })));

  const shown = data.items.length;
  const footText = shown
    ? `${num(offset + 1)}–${num(offset + shown)} sur ${num(total)}${f.search ? ` pour « ${f.search} »` : ''}`
    : `0 compte${f.search ? ` pour « ${f.search} »` : ''}`;
  const page = (o) => () => { f.offset = o; go('users'); };

  root.append(
    h('div', { class: 'chips' }, ...chips),
    filters,
    strip,
    shown
        ? h('div', { class: 'table-wrap members-table' }, h('table', {},
            h('thead', {}, h('tr', {},
              h('th', {}, 'Membre'), h('th', {}, 'État'), h('th', {}, 'Vérifié'), h('th', {}, 'Ville'),
              h('th', { class: 'num' }, 'Signalements'), h('th', {}, 'Vu'), h('th', {}, 'Inscrit'))),
            h('tbody', {}, ...rows)))
        : h('div', { class: 'card members-table' }, empty('Aucun compte ne correspond.')),
    listFoot(footText, total > PAGE_SIZE || offset > 0 ? {
      prev: offset > 0 ? page(Math.max(0, offset - PAGE_SIZE)) : null,
      next: offset + shown < total ? page(offset + PAGE_SIZE) : null,
    } : {}),
    charts);
}

// Doit rester aligné sur draw_gesture() (migration 031). Un code inconnu
// s'affiche tel quel plutôt que de disparaître : le modérateur doit toujours
// savoir quel geste il était censé voir.
export async function pageConversation(root) {
  const recent = await rpc('admin_list_reports', {
    p_status: null, p_severity: null, p_reason: null, p_search: null, p_limit: 60, p_offset: 0,
  });
  const withConv = recent.items.filter((r) => r.match_id);

  const openTyped = () => {
    const v = $('conv-id').value.trim();
    if (v) openConversation(v);
  };

  root.append(
    h('div', { class: 'conv-open' },
      h('input', {
        type: 'text', id: 'conv-id', placeholder: 'Numéro de la conversation',
        'aria-label': 'Numéro de la conversation',
        onkeydown: (e) => { if (e.key === 'Enter') openTyped(); },
      }),
      h('button', { class: 'btn', onclick: openTyped }, 'Ouvrir'),
      h('span', { class: 'hint', text: 'Chaque ouverture est enregistrée à votre nom. Le propriétaire lit toute conversation ; un admin ou un modérateur seulement une conversation signalée, et seulement ses 5 derniers messages (conversation entière pour un signalement « mineur »).' })),
    blockHead(`Signalements avec conversation jointe (${withConv.length})`),
    withConv.length
      ? h('div', { class: 'table-wrap' }, h('table', {},
          h('thead', {}, h('tr', {},
            h('th', {}, 'Motif'), h('th', {}, 'Compte visé'), h('th', {}, 'Signalé par'),
            h('th', {}, 'Statut'), h('th', {}, 'Date'))),
          h('tbody', {}, ...withConv.map((r) => h('tr', { class: 'clickable', onclick: () => openConversation(r.match_id) },
            h('td', { 'data-l': 'Motif' }, pill(REASONS[r.reason] || r.reason, SEVERITIES[r.severity]?.[1])),
            h('td', { 'data-l': 'Compte visé' }, h('div', { class: 'who-cell' }, avatar(r.reported.photo),
              h('div', {},
                h('div', { class: 'nm', text: r.reported.display_name || 'Sans nom' }),
                r.reported.public_id ? h('div', { class: 'meta', text: r.reported.public_id }) : null))),
            h('td', { 'data-l': 'Signalé par', text: r.reporter?.display_name || 'Compte supprimé' }),
            h('td', { 'data-l': 'Statut' }, pill(STATUSES[r.status]?.[0] || r.status, STATUSES[r.status]?.[1])),
            h('td', { 'data-l': 'Date', class: 'hint', text: ago(r.created_at) }))))))
      : h('div', { class: 'card' }, empty('Aucun signalement avec conversation jointe.')));
}

const DAY_MS = 86400000;
const isoDay = (d) => d.toISOString().slice(0, 10);
const addDays = (iso, n) => isoDay(new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY_MS));
const dayLabel = (iso) => new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' })
  .format(new Date(`${iso}T00:00:00Z`));

export async function pageTesters(root) {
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
    return h('div', { class: 'tcal' },
      ...calendar.map((d) => {
        const on = set.has(d);
        const future = d > today;
        return h('span', {
          class: `tday${on ? ' on' : ''}${future ? ' future' : ''}${d === today ? ' today' : ''}`,
          title: `${dayLabel(d)}${on ? ', confirmé' : future ? ', à venir' : ', pas confirmé'}`,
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
      h('div', { class: 'nm-line' },
        h('b', { text: p.display_name || p.email || p.phone || '—' }),
        // Inscrit pendant le programme sans être sur la liste d'invitation.
        p.user_id && p.invited === false ? pill('Hors liste', 'grey') : null),
      h('div', { class: 'hint', text: [p.public_id, p.display_name ? (p.email || p.phone) : null].filter(Boolean).join(' · ') || (p.display_name ? 'sans adresse' : '') })),
    h('td', { 'data-l': 'Jours', class: 'num' }, h('b', { text: `${p.days} / ${required}` })),
    h('td', { 'data-l': 'Calendrier' }, strip(p)),
    h('td', { 'data-l': 'Dernier jour', class: 'hint', text: p.last_checkin ? dayLabel(p.last_checkin) : 'aucun' }),
    h('td', { 'data-l': 'Vu', class: 'hint', text: p.last_active_at ? ago(p.last_active_at) : (p.user_id ? '—' : 'pas de compte') }),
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

  pageActions(h('button', { class: 'btn ghost', onclick: exportCsv, disabled: !people.length }, 'Exporter CSV'));

  root.append(
    kpiStrip([
      { label: 'Testeurs', value: num(people.length), sub: `${num(inApp)} dans l’app${offList ? `, ${num(offList)} hors liste` : ''}` },
      { label: 'Actifs aujourd’hui', value: num(activeToday), sub: 'jour confirmé aujourd’hui' },
      { label: `${required} jours terminés`, value: num(done), sub: 'récompense débloquée' },
      { label: 'À remettre', value: num(toGrant), sub: 'récompenses en attente', alert: toGrant > 0 },
    ]),
    h('p', { class: 'tester-legend hint' },
      h('span', { class: 'tday on' }), ' jour confirmé ',
      h('span', { class: 'tday today' }), ' aujourd’hui · ',
      `récompense « À remettre » au ${required}e jour confirmé, les jours n’ont pas besoin de se suivre.`),
    rows.length
      ? h('div', { class: 'table-wrap' }, h('table', {},
          h('thead', {}, h('tr', {},
            h('th', {}, 'Testeur'), h('th', { class: 'num' }, 'Jours'), h('th', {}, 'Calendrier'),
            h('th', {}, 'Dernier jour'), h('th', {}, 'Vu'), h('th', {}, 'Récompense'))),
          h('tbody', {}, ...rows)))
      : h('div', { class: 'card' }, empty('Aucun testeur pour le moment.')));
}
