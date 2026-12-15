// Backoffice Zola : pages (tableau de bord, modération, communauté,
// équipe, partenaires, testeurs, guide). Chaque page est une fonction
// asynchrone qui charge ses données puis ajoute ses éléments à `root`.
import { useEffect, useState } from 'react';
import {
  h, rpc, ask, toast, errText, fmtDate, fmtFull, ago, num, pill, avatar, sharpImg, photoUrl, empty,
  actionGroup, openDrawer, closeDrawer, go, state, set, isOwner, isAdminPlus, supabase, isPreview,
  statCard, sectionHead, ICONS, iconSvg, csvCell, downloadText, toLocalInput,
  REASONS, STATUSES, SEVERITIES, RESOLUTIONS, AUDIT_LABELS,
} from './core.jsx';
import {
  openUser, openConversation, openReport, actDeletePhoto, actGrantIncognito, incognitoActive,
} from './actions.jsx';
import { paintCounts, paintVerifCount, paintMailCount, paintPartnerCount } from './counts.jsx';
import { openEventDetail, accessOpen, priceAccepted } from './events.jsx';
import { openPhotoViewer, photoButton } from './photo-viewer.jsx';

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

export async function pageSafety(root) {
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

// Tranches d'âge du filtre Utilisateurs : [âge min, âge max], bornes incluses.
// Les clés doivent rester celles que renvoie by_age (migration 109).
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

  const cards = data.items.map((p, i) => h('div', { class: 'card', style: { padding: '10px' } },
    photoButton(photoUrl(p.path), 280, 190, () => openPhotoViewer(viewerItems, i), {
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
      h('button', { class: 'btn ghost sm', onclick: () => toggleFlag(p) }, p.status === 'flagged' ? 'Valider' : 'Signaler'),
      h('button', { class: 'btn danger sm', onclick: () => actDeletePhoto(p.id, () => go('photos')) }, 'Supprimer'))));

  root.append(
    h('p', { class: 'page-intro' },
      "Les photos les plus récentes en premier. Cliquez sur une photo pour la voir entière, en grand. Marquez « signalée » ce qui demande un deuxième avis, supprimez ce qui viole les règles. La suppression retire aussi le fichier du stockage."),
    h('div', { class: 'chips' }, ...chips),
    h('p', { class: 'hint', style: { marginBottom: '12px' } }, `${data.total} photo(s)`),
    data.items.length
      ? h('div', { class: 'grid k4' }, ...cards)
      : h('div', { class: 'card' }, empty('Aucune photo.')));
}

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

export async function pageEconomy(root) {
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

export async function pageAudit(root) {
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

export async function pageTeam(root) {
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
// Guide de modération
// ---------------------------------------------------------------------------

export function pageGuide(root) {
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

export async function pagePartners(root) {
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
  const { data: evs } = isPreview() ? { data: [] } : await supabase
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

// --- Programme testeur (migration 078, suivi 080) ---------------------------
// Une ligne par personne invitée ou inscrite au programme : ses jours
// confirmés, jour par jour, sa dernière activité et sa récompense. Les jours
// sont comptés au fuseau de Kinshasa, comme dans l'app.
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
