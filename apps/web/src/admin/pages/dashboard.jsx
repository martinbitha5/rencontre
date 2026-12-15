// Backoffice Zola : Accueil (tableau de bord).
import { useState } from 'react';
import { h, rpc, num, go, state, pageActions } from '../core.jsx';
import { kpiStrip, blockHead } from '../ui.jsx';
import { paintCounts, paintVerifCount, paintMailCount } from '../counts.jsx';

const dayLong = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
const asDate = (day) => new Date(`${day}T12:00:00`);
const dayShort = (day) => `${day.slice(8)}/${day.slice(5, 7)}`;
const plural = (n, one, many) => `${num(n)} ${n > 1 ? many : one}`;

// Ancienneté en heures, lisible : « 5 h », « 3 j ».
const hoursLabel = (hrs) => (hrs >= 48 ? `${Math.round(hrs / 24)} j` : `${hrs} h`);

// ---------------------------------------------------------------------------
// Courbes des 14 derniers jours : inscriptions (accent) et signalements (gris)
// sur un même axe. Le survol d'un jour affiche ses deux valeurs.
// ---------------------------------------------------------------------------

const LINES = [
  { key: 'signups', label: 'Inscriptions', one: 'inscription', many: 'inscriptions' },
  { key: 'reports', label: 'Signalements', one: 'signalement', many: 'signalements' },
];

function niceMax(v) {
  if (v <= 4) return 4;
  const step = 10 ** Math.floor(Math.log10(v));
  return Math.ceil(v / step) * step;
}

function LineChart({ series }) {
  const [hover, setHover] = useState(null);
  const n = series.length;
  const top = niceMax(Math.max(0, ...series.flatMap((d) => LINES.map((l) => Number(d[l.key]) || 0))));
  const x = (i) => (n > 1 ? (i / (n - 1)) * 100 : 50);
  const y = (v) => 100 - ((Number(v) || 0) / top) * 100;
  const paths = LINES.map((l) => `<path class="ln ln-${l.key}" vector-effect="non-scaling-stroke" d="${
    series.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(2)} ${y(d[l.key]).toFixed(2)}`).join(' ')}"/>`).join('');
  const svg = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${paths}</svg>`;
  const tip = (d) => `${dayLong.format(asDate(d.day))} : ${LINES.map((l) => plural(Number(d[l.key]) || 0, l.one, l.many)).join(', ')}`;
  const cur = hover !== null ? series[hover] : null;

  return h('div', { class: 'lc' },
    h('div', { class: 'lc-plot' },
      h('div', { class: 'lc-grid' },
        ...[top, top / 2, 0].map((v) => h('div', { class: 'lc-gl' }, h('span', { text: num(v) })))),
      h('div', { class: 'lc-svg', svg }),
      cur ? h('div', { class: 'lc-rule', style: { left: `${x(hover)}%` } }) : null,
      cur ? LINES.map((l) => h('span', {
        key: l.key, class: `lc-dot lc-${l.key}`, style: { left: `${x(hover)}%`, top: `${y(cur[l.key])}%` },
      })) : null,
      cur ? h('div', {
        class: `lc-tip${x(hover) > 60 ? ' left' : ''}`, style: { left: `${x(hover)}%` },
      },
      h('div', { class: 'lc-tip-d', text: dayLong.format(asDate(cur.day)) }),
      ...LINES.map((l) => h('div', { class: 'lc-tip-r' },
        h('i', { class: `lc-sw lc-${l.key}` }), h('span', { text: l.label }), h('b', { text: num(cur[l.key]) })))) : null,
      h('div', { class: 'lc-hit', onMouseLeave: () => setHover(null) },
        ...series.map((d, i) => h('div', {
          key: d.day, title: tip(d), 'aria-label': tip(d), tabIndex: 0, role: 'img',
          onMouseEnter: () => setHover(i), onFocus: () => setHover(i), onBlur: () => setHover(null),
        })))),
    h('div', { class: 'lc-x' },
      ...series.map((d, i) => (i % 3 === (n - 1) % 3 ? h('span', {
        key: d.day, style: { left: `${x(i)}%` }, class: i === n - 1 ? 'last' : (i === 0 ? 'first' : undefined), text: dayShort(d.day),
      }) : null))));
}

function chartCard(series) {
  const totals = LINES.map((l) => series.reduce((t, d) => t + (Number(d[l.key]) || 0), 0));
  return h('div', { class: 'card chart' },
    blockHead('14 derniers jours', h('div', { class: 'lc-legend' },
      ...LINES.map((l, i) => h('span', {},
        h('i', { class: `lc-sw lc-${l.key}` }), `${l.label} `, h('b', { text: num(totals[i]) }))))),
    series.length ? h(LineChart, { series }) : h('div', { class: 'empty', text: 'Pas encore de données.' }));
}

// ---------------------------------------------------------------------------
// « À traiter » : une ligne par file, de la plus urgente à la moins urgente.
// ---------------------------------------------------------------------------

function queueRow({ id, label, count, tone, oldest, detail }) {
  const n = Number(count) || 0;
  return h('tr', {
    key: id, class: `clickable${n ? '' : ' zero'}`, tabIndex: 0, role: 'link',
    onclick: () => go(id), onkeydown: (e) => { if (e.key === 'Enter') go(id); },
  },
  h('td', { class: 'q-name' },
    h('span', { class: `q-dot ${n ? tone : 'none'}` }),
    h('span', { text: label })),
  h('td', { class: 'num q-count', 'data-l': 'Ouverts', text: num(n) }),
  h('td', { class: 'num q-old', 'data-l': 'Plus ancien', text: n && oldest ? oldest : '' }),
  h('td', { class: 'q-detail', 'data-l': 'Détail', title: n ? detail : undefined, text: n ? detail : 'Rien en attente' }),
  h('td', { class: 'q-go', 'aria-hidden': 'true', text: '›' }));
}

function todoCard(rows, waiting) {
  return h('div', { class: 'card todo' },
    blockHead('À traiter', waiting
      ? h('span', { class: 'hint', text: plural(waiting, 'dossier ouvert', 'dossiers ouverts') })
      : null),
    waiting
      ? h('div', { class: 'table-wrap' },
        h('table', {},
          h('thead', {}, h('tr', {},
            h('th', { text: 'File' }), h('th', { class: 'num', text: 'Ouverts' }),
            h('th', { class: 'num', text: 'Plus ancien' }), h('th', { text: 'Détail' }), h('th', {}))),
          h('tbody', {}, ...rows.map(queueRow))))
      : h('p', { class: 'todo-none' }, h('span', { class: 'q-dot ok' }), 'Rien à traiter : toutes les files sont vides.'));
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

  pageActions(h('button', { key: 'audit', class: 'btn ghost sm', type: 'button', onclick: () => go('audit') }, 'Journal des actions'));

  const open = d.reports.pending + d.reports.in_review;
  const waiting = d.safety.csae_open + open + (verif?.pending || 0) + d.safety.photos_flagged + (mail?.new || 0);
  const critical = d.reports.critical_open || 0;

  // Le dossier mineur passe toujours en tête ; ensuite les files non vides.
  const queues = [
    { id: 'safety', label: 'Sécurité des enfants', count: d.safety.csae_open, tone: 'red', detail: "Mineur suspecté : à traiter dans l'heure" },
    {
      id: 'reports', label: 'Signalements', count: open, tone: critical ? 'red' : 'orange',
      oldest: d.reports.oldest_pending_hours ? hoursLabel(d.reports.oldest_pending_hours) : null,
      detail: [
        critical ? plural(critical, 'critique', 'critiques') : null,
        `${num(d.reports.pending)} en attente`,
        d.reports.in_review ? `${num(d.reports.in_review)} en cours` : null,
      ].filter(Boolean).join(' · '),
    },
    { id: 'verifications', label: 'Vérifications', count: verif?.pending, tone: 'orange', detail: 'Selfies à comparer aux photos' },
    { id: 'photos', label: 'Photos', count: d.safety.photos_flagged, tone: 'orange', detail: 'Signalées par des membres' },
    {
      id: 'mail', label: 'Courrier', count: mail?.new, tone: mail?.securite_new ? 'red' : 'orange',
      detail: mail?.securite_new ? `Dont ${num(mail.securite_new)} sur securite@` : 'Messages non traités',
    },
  ];
  const [first, ...rest] = queues;
  const rows = [first, ...rest.filter((q) => Number(q.count) > 0), ...rest.filter((q) => !(Number(q.count) > 0))];

  root.append(h('div', { class: 'dash' },
    kpiStrip([
      { label: 'Comptes', value: num(d.users.total), sub: `${num(d.users.onboarded)} profils complets`, onclick: () => go('users') },
      {
        label: "Inscrits aujourd'hui", value: num(d.users.new_24h),
        sub: d.users.new_7d !== undefined ? `${num(d.users.new_7d)} sur 7 jours` : null,
      },
      { label: 'Actifs sur 24 h', value: num(d.users.active_24h) },
      { label: 'Matchs sur 24 h', value: num(d.activity.matches_24h) },
      { label: 'Messages sur 24 h', value: num(d.activity.messages_24h) },
      {
        label: "Liste d'attente", value: wait ? num(wait.total) : '—',
        sub: wait ? `${num(wait.week)} cette semaine` : 'Indisponible', onclick: () => go('waitlist'),
      },
      { label: 'Soirées ouvertes', value: num(d.activity.events_active), onclick: () => go('events') },
    ]),

    h('div', { class: 'dash-row' },
      todoCard(rows, waiting),
      chartCard(d.series || [])),

    h('div', { class: 'grid k2 dash-row' },
      h('div', { class: 'card' },
        blockHead('Activité'),
        h('dl', { class: 'kv stats' },
          h('dt', {}, 'Swipes sur 24 h'), h('dd', { text: num(d.activity.swipes_24h) }),
          h('dt', {}, 'Photos en ligne'), h('dd', { text: num(d.activity.photos_total) }),
          d.reports.actioned_7d !== undefined ? h('dt', {}, 'Signalements traités sur 7 jours') : null,
          d.reports.actioned_7d !== undefined ? h('dd', { text: num(d.reports.actioned_7d) }) : null)),
      h('div', { class: 'card' },
        blockHead('Sanctions'),
        h('dl', { class: 'kv stats' },
          h('dt', {}, 'Bannissements sur 7 jours'), h('dd', { text: num(d.safety.bans_7d) }),
          h('dt', {}, 'Avertissements sur 7 jours'), h('dd', { text: num(d.safety.warnings_7d) }),
          h('dt', {}, 'Blocages entre membres sur 7 jours'), h('dd', { text: num(d.safety.blocks_7d) }),
          h('dt', {}, 'Comptes bannis'), h('dd', { text: num(d.users.banned) }),
          h('dt', {}, 'Comptes masqués'), h('dd', { text: num(d.users.shadowbanned) }))))));
}
