// Backoffice Zola : Membres : utilisateurs, conversations, testeurs.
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

export async function pageUsers(root) {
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

  const [ageMin, ageMax] = AGE_BANDS[f.age] || [null, null];
  const data = await rpc('admin_list_users', {
    p_search: f.search || null, p_filter: f.filter, p_limit: 100, p_offset: 0,
    p_gender: f.gender, p_country: f.country, p_city_id: f.cityId,
    p_age_min: ageMin, p_age_max: ageMax, p_goal: f.goal, p_verified: f.verified,
  });

  // Un changement de filtre recharge la page : la base refait le compte.
  const setF = (patch) => { Object.assign(f, patch); go('users'); };
  const sel = (label, value, options, onPick) => h('div', {},
    h('label', { class: 'field', text: label }),
    h('select', { onchange: (e) => onPick(e.target.value === '' ? null : e.target.value) },
      ...options.map(([v, l]) => h('option', { value: v ?? '', selected: String(value ?? '') === String(v ?? '') }, l))));

  const cities = (data.cities || []).filter((c) => !f.country || c.country === f.country);
  const filtersOn = f.gender || f.country || f.cityId != null || f.age || f.goal || f.verified != null;
  const filters = h('div', { class: 'card users-filters' },
    h('div', { class: 'form-row', style: { marginBottom: '0' } },
      sel('Sexe', f.gender, [[null, 'Tous'], ['homme', 'Hommes'], ['femme', 'Femmes'], ['none', 'Non renseigné']],
        (v) => setF({ gender: v })),
      sel('Pays', f.country, [[null, 'Tous'], ['CD', 'RDC'], ['CG', 'Congo-Brazzaville']],
        (v) => setF({ country: v, cityId: null })),
      sel('Ville', f.cityId, [[null, 'Toutes'], ...cities.map((c) => [c.id, c.name]), [-1, 'Non renseignée']],
        (v) => setF({ cityId: v == null ? null : Number(v) })),
      sel('Âge', f.age, [[null, 'Tous'], ...Object.keys(AGE_BANDS).map((k) => [k, `${k} ans`])],
        (v) => setF({ age: v })),
      sel('Intention', f.goal, [[null, 'Toutes'], ...Object.entries(GOAL_LABELS)],
        (v) => setF({ goal: v })),
      sel('Vérifié', f.verified == null ? null : String(f.verified), [[null, 'Tous'], ['true', 'Vérifiés'], ['false', 'Non vérifiés']],
        (v) => setF({ verified: v == null ? null : v === 'true' })),
      filtersOn ? h('div', { style: { flex: '0 0 auto', minWidth: '0' } },
        h('button', {
          class: 'btn ghost',
          onclick: () => setF({ gender: null, country: null, cityId: null, age: null, goal: null, verified: null }),
        }, 'Effacer les filtres')) : null));

  // Répartition des comptes filtrés : un clic sur une ligne applique le filtre.
  const g = data.by_gender || {};
  const total = Number(data.total) || 0;
  const pct = (n) => (total ? `${Math.round((n / total) * 100)} % des comptes` : null);
  const stats = h('div', { class: 'grid k4', style: { marginBottom: '14px' } },
    statCard('Comptes', num(total), filtersOn || f.filter !== 'all' || f.search ? 'avec ces filtres' : 'au total', null, 'users'),
    statCard('Hommes', num(g.homme || 0), pct(g.homme || 0)),
    statCard('Femmes', num(g.femme || 0), pct(g.femme || 0)),
    statCard('Sexe non renseigné', num(g.none || 0)));

  const breakdown = (title, rows, onPick) => h('div', { class: 'card' },
    h('h2', { text: title }),
    rows.length
      ? h('div', { class: 'breakdown' }, ...rows.map((r) => h('button', {
          type: 'button', class: 'bd-row', onclick: () => onPick(r.key),
        },
          h('span', { class: 'bd-label', text: r.label }),
          h('span', { class: 'bd-bar' }, h('i', { style: { width: `${total ? Math.max(2, Math.round((r.n / total) * 100)) : 0}%` } })),
          h('span', { class: 'bd-n', text: num(r.n) }))))
      : empty('Aucun compte.'));

  const COUNTRY = { CD: 'RDC', CG: 'Congo' };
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

  const charts = h('div', { class: 'grid k3', style: { marginBottom: '14px' } },
    breakdown('Par ville', cityRows, (k) => setF({ cityId: k })),
    breakdown("Par tranche d'âge", ageRows, (k) => setF({ age: k })),
    breakdown('Par intention', goalRows, (k) => setF({ goal: k })));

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
    filters,
    stats,
    charts,
    h('div', { class: 'form-row' },
      h('div', { class: 'hint', style: { flex: '1', textAlign: 'right' } },
        (f.search ? `${data.total} compte(s) pour « ${f.search} »` : `${data.total} compte(s)`)
        + (data.total > data.items.length ? ` · les ${data.items.length} plus récents affichés` : ''))),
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
export async function pageConversation(root) {
  const input = h('input', { type: 'text', id: 'conv-id', placeholder: 'Numéro de la conversation' });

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
              const v = $('conv-id').value.trim();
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
