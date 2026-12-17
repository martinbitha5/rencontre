// Backoffice Zola : Paramètres : économie, journal d'audit, administrateurs, guide.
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

export async function pageEconomy(root) {
  const d = await rpc('admin_economy', { p_limit: 60, p_offset: 0, p_kind: null });

  const KINDS = {
    welcome: 'Bonus de bienvenue', recharge: 'Recharge', like_back: 'Like retour',
    dm: 'Message direct', event: 'Entrée soirée', admin: 'Ajustement admin', filter: 'Filtre payant',
    reward: 'Récompense', expire: 'Pièces expirées',
  };

  const CONFIG_LABELS = {
    free_mode: 'Mode gratuit (paiement en pause)',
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
  const CONFIG_UNITS = { free_mode: '', free_dm_quota: 'messages', pack_prestige_days: 'jours' };
  // Mode gratuit (migration 052) : la monétisation est en pause, pas supprimée.
  const freeMode = Number(d.config.free_mode) === 1;
  const configValue = (k, v) => (k === 'free_mode'
    ? (Number(v) === 1 ? 'Actif' : 'Inactif')
    : `${num(v)} ${CONFIG_UNITS[k] ?? 'pièces'}`);

  root.append(
    kpiStrip([
      { label: 'En circulation', value: num(d.totals.circulating), sub: `${num(d.totals.wallets)} portefeuille(s)` },
      { label: 'Dépensées (30 j)', value: num(d.totals.spent_30d) },
      { label: 'Créditées (30 j)', value: num(d.totals.granted_30d) },
      { label: 'Prix du like retour', value: num(d.config.like_back_cost || 0), sub: 'pièces' },
    ]),
    freeMode
      ? h('p', { class: 'eco-pause' }, pill('Mode gratuit', 'orange'),
          h('span', { text: 'Monétisation en pause : tous les coûts sont à 0 pièce.' }))
      : null,
    h('div', { class: 'grid k2 eco-grid' },
      h('div', { class: 'card' },
        h('h2', { text: 'Répartition sur 30 jours' }),
        d.by_kind.length
          ? h('div', { class: 'table-wrap' }, h('table', { class: 'st-table' },
              h('thead', {}, h('tr', {}, h('th', {}, 'Type'), h('th', { class: 'num' }, 'Opérations'), h('th', { class: 'num' }, 'Volume'))),
              h('tbody', {}, ...d.by_kind.map((k) => h('tr', {},
                h('td', { 'data-l': 'Type', text: KINDS[k.kind] || k.kind }),
                h('td', { 'data-l': 'Opérations', class: 'num', text: num(k.count) }),
                h('td', { 'data-l': 'Volume', class: 'num', text: num(k.volume) }))))))
          : empty('Aucune opération récente.')),
      h('div', { class: 'card' },
        h('h2', { text: 'Plus gros dépensiers (30 j)' }),
        d.top_spenders.length
          ? h('div', { class: 'table-wrap' }, h('table', { class: 'st-table' },
              h('thead', {}, h('tr', {}, h('th', {}, 'Compte'), h('th', { class: 'num' }, 'Dépensé'))),
              h('tbody', {}, ...d.top_spenders.map((s) => h('tr', { class: 'clickable', onclick: () => openUser(s.user_id) },
                h('td', { 'data-l': 'Compte', text: s.display_name || 'Sans nom' }),
                h('td', { 'data-l': 'Dépensé', class: 'num', text: `${num(s.spent)} pièces` }))))))
          : empty('Aucune dépense.'))),
    h('div', { class: 'card' },
      h('h2', { text: 'Tarifs en vigueur' }),
      h('p', { class: 'hint' }, 'Modifiables seulement par le responsable technique, pour éviter toute erreur de prix.'),
      h('div', { class: 'table-wrap' }, h('table', { class: 'st-table' },
        h('thead', {}, h('tr', {}, h('th', {}, 'Réglage'), h('th', { class: 'num' }, 'Valeur'))),
        h('tbody', {}, ...Object.entries(d.config).map(([k, v]) => h('tr', {},
          h('td', { 'data-l': 'Réglage', text: CONFIG_LABELS[k] || k }),
          h('td', { 'data-l': 'Valeur', class: 'num', text: configValue(k, v) }))))))),
    h('div', { class: 'card' },
      h('h2', { text: 'Dernières transactions' }),
      d.items.length
        ? h('div', { class: 'table-wrap' }, h('table', { class: 'st-table' },
            h('thead', {}, h('tr', {},
              h('th', {}, 'Quand'), h('th', {}, 'Compte'), h('th', {}, 'Type'),
              h('th', { class: 'num' }, 'Montant'), h('th', { class: 'num' }, 'Solde'))),
            h('tbody', {}, ...d.items.map((t) => h('tr', { class: 'clickable', onclick: () => openUser(t.user_id) },
              h('td', { 'data-l': 'Quand', class: 'hint st-when', text: fmtFull(t.created_at) }),
              h('td', { 'data-l': 'Compte', text: t.display_name || 'Sans nom' }),
              h('td', { 'data-l': 'Type', text: KINDS[t.kind] || t.kind }),
              h('td', { 'data-l': 'Montant', class: `num st-amount ${t.amount < 0 ? 'neg' : 'pos'}`, text: `${t.amount > 0 ? '+' : ''}${num(t.amount)}` }),
              h('td', { 'data-l': 'Solde', class: 'num hint', text: num(t.balance) }))))))
        : empty('Aucune transaction.')));
}

// Appels audio et vidéo (migrations 110 et 111) : consommation du quota
// mensuel Agora et interrupteur des appels. Le quota se compte en unités :
// audio 1, vidéo HD 4, par minute et par participant. Quand il ne reste plus
// de quoi réserver un appel, ou que les appels sont coupés ici, l'appel sonne
// chez l'appelant puis s'arrête comme un appel sans réponse ; l'autre personne
// ne reçoit rien.
export async function pageCalls(root) {
  const d = await rpc('admin_call_quota');
  const s = d.settings;
  const c = d.current;
  const monthLabel = (m) => {
    const t = new Date(`${m}T12:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    return t.charAt(0).toUpperCase() + t.slice(1);
  };
  const pct = s.monthly_units ? Math.min(100, Math.round((c.units_used / s.monthly_units) * 100)) : 100;
  const exhausted = c.units_available <= 0;

  const toggle = async () => {
    const on = !s.calls_enabled;
    const v = await ask({
      title: on ? 'Activer les appels' : 'Couper les appels',
      text: on
        ? 'Les membres pourront de nouveau s’appeler, dans la limite du quota du mois.'
        : 'Les nouveaux appels sonneront chez l’appelant puis s’arrêteront comme un appel sans réponse. L’autre personne ne reçoit rien. Les appels en cours se terminent à la fin de leur bloc de minutes.',
      confirmLabel: on ? 'Activer' : 'Couper les appels',
      danger: !on,
    });
    if (!v) return;
    try {
      await rpc('admin_set_calls_enabled', { p_on: on });
      toast(on ? 'Appels activés.' : 'Appels coupés.');
      go('calls');
    } catch (e) { toast(errText(e), true); }
  };

  const editQuota = async () => {
    const v = await ask({
      title: 'Quota mensuel',
      text: 'En unités Agora standard. La marge est gardée de côté : aucun appel ne la consomme.',
      confirmLabel: 'Enregistrer',
      fields: [
        { name: 'monthly', label: 'Quota par mois (unités)', type: 'number', value: String(s.monthly_units) },
        { name: 'safety', label: 'Marge de sécurité (unités)', type: 'number', value: String(s.safety_units) },
      ],
    });
    if (!v) return;
    try {
      await rpc('admin_set_call_quota', { p_monthly_units: Number(v.monthly), p_safety_units: Number(v.safety) });
      toast('Quota enregistré.');
      go('calls');
    } catch (e) { toast(errText(e), true); }
  };

  const syncAgora = async () => {
    if (isPreview()) { toast('Aperçu : pas de relecture Agora.'); return; }
    try {
      const { data, error } = await supabase.functions.invoke('agora-token', { body: { action: 'sync_usage' } });
      if (error || !data?.ok) { toast('Relecture impossible : clé API Agora absente ou refusée.', true); return; }
      toast('Consommation Agora relue.');
      go('calls');
    } catch (e) { toast(errText(e), true); }
  };

  if (isAdminPlus()) {
    pageActions(
      h('button', { class: 'btn ghost', type: 'button', onclick: syncAgora }, 'Relire chez Agora'),
      isOwner() ? h('button', { class: 'btn ghost', type: 'button', onclick: editQuota }, 'Modifier le quota') : null,
      h('button', { class: s.calls_enabled ? 'btn danger' : 'btn', type: 'button', onclick: toggle },
        s.calls_enabled ? 'Couper les appels' : 'Activer les appels'),
    );
  }

  root.append(
    h('p', { class: 'eco-pause' },
      s.calls_enabled
        ? (exhausted ? pill('Quota atteint', 'red') : pill('Appels ouverts', 'green'))
        : pill('Appels coupés', 'orange'),
      h('span', {
        text: !s.calls_enabled
          ? 'Coupés depuis le backoffice : les nouveaux appels s’arrêtent comme un appel sans réponse.'
          : exhausted
            ? 'Plus de quoi réserver un appel ce mois-ci : ils s’arrêtent comme un appel sans réponse jusqu’au 1er du mois prochain.'
            : `${monthLabel(d.month)} : le compteur repart de zéro le 1er de chaque mois (heure UTC).`,
      })),
    kpiStrip([
      { label: 'Unités consommées', value: num(c.units_used), sub: `${pct} % de ${num(s.monthly_units)}`, alert: pct >= 90 },
      { label: 'Unités restantes', value: num(c.units_remaining), sub: `dont ${num(s.safety_units)} de marge` },
      { label: 'Disponibles pour appeler', value: num(c.units_available), sub: c.open_calls ? `${num(c.units_reserved)} réservées par ${c.open_calls} appel(s) en cours` : 'aucun appel en cours', alert: exhausted },
      { label: 'Appels ce mois', value: num(c.calls), sub: c.blocked_calls ? `${num(c.blocked_calls)} bloqué(s)` : 'aucun bloqué' },
    ]),
    h('div', { class: 'grid k2 eco-grid' },
      h('div', { class: 'card' },
        h('h2', { text: 'Détail du mois' }),
        h('div', { class: 'table-wrap' }, h('table', { class: 'st-table' },
          h('thead', {}, h('tr', {}, h('th', {}, 'Poste'), h('th', { class: 'num' }, 'Minutes'), h('th', { class: 'num' }, 'Unités'))),
          h('tbody', {},
            h('tr', {}, h('td', { 'data-l': 'Poste', text: 'Appels audio (2 participants)' }),
              h('td', { 'data-l': 'Minutes', class: 'num', text: num(c.audio_minutes) }),
              h('td', { 'data-l': 'Unités', class: 'num hint', text: '× 2 × 1' })),
            h('tr', {}, h('td', { 'data-l': 'Poste', text: 'Appels vidéo HD (2 participants)' }),
              h('td', { 'data-l': 'Minutes', class: 'num', text: num(c.video_minutes) }),
              h('td', { 'data-l': 'Unités', class: 'num hint', text: '× 2 × 4' })),
            h('tr', {}, h('td', { 'data-l': 'Poste', text: 'Sonneries (appelant seul, audio)' }),
              h('td', { 'data-l': 'Minutes', class: 'num', text: num(c.ring_minutes) }),
              h('td', { 'data-l': 'Unités', class: 'num hint', text: '× 1' })),
            h('tr', {}, h('td', { 'data-l': 'Poste', text: 'Total décompté par Zola' }),
              h('td', { 'data-l': 'Minutes', class: 'num', text: '' }),
              h('td', { 'data-l': 'Unités', class: 'num', text: num(c.units_local) })))))),
      h('div', { class: 'card' },
        h('h2', { text: 'Compteur officiel Agora' }),
        c.units_agora === null || c.units_agora === undefined
          ? h('p', { class: 'hint', text: 'Pas encore relu. Ajoute la clé API REST Agora (AGORA_CUSTOMER_ID et AGORA_CUSTOMER_SECRET) dans les secrets Supabase : la consommation officielle sera relue chaque heure. En attendant, seul le décompte de Zola fait foi.' })
          : h('div', {},
              h('p', {}, h('b', { text: `${num(c.units_agora)} unités` }),
                h('span', { class: 'hint', text: ` relevées chez Agora ${c.agora_synced_at ? `le ${fmtFull(c.agora_synced_at)}` : ''}` })),
              h('p', { class: 'hint', text: 'Agora publie sa consommation avec un jour de retard environ. Le quota retient le plus élevé des deux compteurs.' })))),
    h('div', { class: 'card' },
      h('h2', { text: 'Historique par mois' }),
      d.months.length
        ? h('div', { class: 'table-wrap' }, h('table', { class: 'st-table' },
            h('thead', {}, h('tr', {},
              h('th', {}, 'Mois'), h('th', { class: 'num' }, 'Appels'), h('th', { class: 'num' }, 'Audio (min)'),
              h('th', { class: 'num' }, 'Vidéo (min)'), h('th', { class: 'num' }, 'Unités Zola'), h('th', { class: 'num' }, 'Unités Agora'),
              h('th', { class: 'num' }, 'Bloqués'))),
            h('tbody', {}, ...d.months.map((m) => h('tr', {},
              h('td', { 'data-l': 'Mois', text: monthLabel(m.month) }),
              h('td', { 'data-l': 'Appels', class: 'num', text: num(m.calls) }),
              h('td', { 'data-l': 'Audio (min)', class: 'num', text: num(m.audio_minutes) }),
              h('td', { 'data-l': 'Vidéo (min)', class: 'num', text: num(m.video_minutes) }),
              h('td', { 'data-l': 'Unités Zola', class: 'num', text: num(m.units) }),
              h('td', { 'data-l': 'Unités Agora', class: 'num', text: m.units_agora === null ? '—' : num(m.units_agora) }),
              h('td', { 'data-l': 'Bloqués', class: 'num', text: num(m.blocked_calls) }))))))
        : empty('Aucun appel pour l’instant.')),
    h('p', { class: 'hint', text: `Chaque appel réserve ${s.block_minutes} minutes avant de sonner, puis se prolonge bloc par bloc tant qu’il reste des unités. Marge gardée de côté : ${num(s.safety_units)} unités.` }));
}

export async function pageNudges(root) {
  const d = await rpc('admin_engagement');
  const s = d.settings;
  const VARIANTS = {
    likes: 'Quelqu’un t’a liké (vrai like reçu)',
    sky: 'Les matchs ne tombent pas du ciel…',
    profiles: 'Des profils t’attendent',
    one_swipe: 'Ton prochain match est à un swipe',
    evening: 'La soirée commence',
  };
  const dayLabel = (x) => new Date(`${x}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

  const toggle = async () => {
    const on = !s.nudges_enabled;
    const v = await ask({
      title: on ? 'Activer les relances' : 'Couper les relances',
      text: on
        ? 'Zola enverra de nouveau une notification de relance aux membres inactifs, chaque soir à 18h30.'
        : 'Plus aucune notification de relance ne partira. Les notifications de messages, matchs et appels ne changent pas.',
      confirmLabel: on ? 'Activer' : 'Couper les relances',
      danger: !on,
    });
    if (!v) return;
    try {
      await rpc('admin_set_nudges', { p_enabled: on, p_max_per_week: null });
      toast(on ? 'Relances activées.' : 'Relances coupées.');
      go('nudges');
    } catch (e) { toast(errText(e), true); }
  };

  const editFreq = async () => {
    const v = await ask({
      title: 'Fréquence',
      text: 'Nombre maximum de relances par personne sur 7 jours glissants (0 à 7). Jamais deux jours de suite.',
      confirmLabel: 'Enregistrer',
      fields: [{ name: 'max', label: 'Relances par semaine', type: 'number', value: String(s.max_per_week) }],
    });
    if (!v) return;
    try {
      await rpc('admin_set_nudges', { p_enabled: null, p_max_per_week: Number(v.max) });
      toast('Fréquence enregistrée.');
      go('nudges');
    } catch (e) { toast(errText(e), true); }
  };

  const test = async () => {
    if (isPreview()) { toast('Aperçu : pas d’envoi.'); return; }
    try {
      const r = await rpc('admin_send_test_nudge');
      if (!r.ok) { toast('Aucun téléphone enregistré pour ton compte : ouvre l’app Zola et accepte les notifications.', true); return; }
      toast(`Envoyée sur ton téléphone : « ${r.title} »`);
    } catch (e) { toast(errText(e), true); }
  };

  pageActions(
    h('button', { class: 'btn ghost', type: 'button', onclick: test }, 'M’envoyer un essai'),
    isAdminPlus() ? h('button', { class: 'btn ghost', type: 'button', onclick: editFreq }, 'Modifier la fréquence') : null,
    isAdminPlus() ? h('button', { class: s.nudges_enabled ? 'btn danger' : 'btn', type: 'button', onclick: toggle },
      s.nudges_enabled ? 'Couper les relances' : 'Activer les relances') : null,
  );

  root.append(
    h('p', { class: 'eco-pause' },
      s.nudges_enabled ? pill('Relances actives', 'green') : pill('Relances coupées', 'orange'),
      h('span', {
        text: s.nudges_enabled
          ? `${d.schedule}, aux membres inactifs depuis ${s.inactive_hours} h, ${s.max_per_week} fois par semaine au plus.`
          : 'Coupées depuis le backoffice : aucune relance ne part.',
      })),
    kpiStrip([
      { label: 'Envoyées aujourd’hui', value: num(d.sent_today) },
      { label: 'Envoyées sur 7 jours', value: num(d.sent_7d), sub: `${num(d.people_7d)} personne(s)` },
      { label: 'Revenus dans l’app', value: num(d.came_back_7d), sub: d.people_7d ? `${Math.round((d.came_back_7d / d.people_7d) * 100)} % des relancés` : 'sur 7 jours' },
      { label: 'Fréquence', value: `${s.max_per_week} / sem.`, sub: 'jamais deux jours de suite' },
    ]),
    h('div', { class: 'grid k2 eco-grid' },
      h('div', { class: 'card' },
        h('h2', { text: 'Textes envoyés (30 jours)' }),
        d.by_variant.length
          ? h('div', { class: 'table-wrap' }, h('table', { class: 'st-table' },
              h('thead', {}, h('tr', {}, h('th', {}, 'Relance'), h('th', { class: 'num' }, 'Envois'))),
              h('tbody', {}, ...d.by_variant.map((v) => h('tr', {},
                h('td', { 'data-l': 'Relance', text: VARIANTS[v.variant] || v.title }),
                h('td', { 'data-l': 'Envois', class: 'num', text: num(v.count) }))))))
          : empty('Aucune relance envoyée pour l’instant.')),
      h('div', { class: 'card' },
        h('h2', { text: 'Par jour (14 jours)' }),
        d.days.length
          ? h('div', { class: 'table-wrap' }, h('table', { class: 'st-table' },
              h('thead', {}, h('tr', {}, h('th', {}, 'Jour'), h('th', { class: 'num' }, 'Envois'))),
              h('tbody', {}, ...d.days.map((x) => h('tr', {},
                h('td', { 'data-l': 'Jour', text: dayLabel(x.day) }),
                h('td', { 'data-l': 'Envois', class: 'num', text: num(x.count) }))))))
          : empty('Rien pour l’instant.'))),
    h('p', { class: 'hint', text: 'Toucher la relance ouvre Rencontres. La relance « Quelqu’un t’a liké » n’est envoyée que si la personne a vraiment un like reçu non vu, et ouvre l’onglet Likes.' }));
}

export async function pageAudit(root) {
  const data = await rpc('admin_list_audit', { p_limit: 200, p_offset: 0, p_action: null });
  const tone = (action) => (action.includes('ban') || action.includes('deleted') || action.includes('csae') ? 'red'
    : action.includes('warn') ? 'orange' : 'grey');

  root.append(
    data.items.length
      ? h('div', { class: 'table-wrap' }, h('table', { class: 'st-table st-log' },
          h('thead', {}, h('tr', {},
            h('th', {}, 'Quand'), h('th', {}, 'Auteur'), h('th', {}, 'Action'),
            h('th', {}, 'Compte concerné'), h('th', {}, 'Motif'))),
          h('tbody', {}, ...data.items.map((a) => h('tr', {
            class: a.target_user_id ? 'clickable' : '',
            onclick: () => a.target_user_id && openUser(a.target_user_id),
          },
            h('td', { 'data-l': 'Quand', class: 'st-when', title: fmtFull(a.created_at), text: fmtFull(a.created_at) }),
            h('td', { 'data-l': 'Auteur', class: 'st-actor', text: a.actor }),
            h('td', { 'data-l': 'Action' }, pill(AUDIT_LABELS[a.action] || a.action, tone(a.action))),
            h('td', { 'data-l': 'Compte concerné', class: 'st-target', text: a.target_name || a.metadata?.name || (a.target_id ? a.target_id.slice(0, 8) : '—') }),
            h('td', { 'data-l': 'Motif', class: 'hint', text: a.reason || '—' }))))))
      : h('div', { class: 'card' }, empty('Aucune action enregistrée pour le moment.')),
    data.items.length
      ? listFoot(`${num(data.items.length)} action(s), les plus récentes d'abord. Cet historique ne peut être ni modifié ni effacé.`)
      : null);
}

export async function pageTeam(root) {
  const admins = await rpc('admin_list_admins');

  const ROLES = { owner: 'Propriétaire', admin: 'Administrateur', moderator: 'Modérateur' };
  const ROLE_HELP = "Modérateur : signalements, sanctions, photos. Administrateur : en plus, l'économie et la suppression de comptes. Propriétaire : en plus, la gestion de l'équipe.";
  const initials = (a) => (a.full_name || a.email || '?').replace(/@.*/, '').split(/[\s._-]+/).filter(Boolean)
    .slice(0, 2).map((p) => p[0]).join('').toUpperCase();

  const changeRole = async (a) => {
    const v = await ask({
      title: 'Changer le rôle',
      text: ROLE_HELP,
      confirmLabel: 'Enregistrer',
      fields: [{
        name: 'role', label: 'Rôle', type: 'select',
        options: Object.entries(ROLES).map(([value, label]) => ({ value, label })), value: a.role,
      }],
    });
    if (!v) return;
    try { await rpc('admin_set_admin_role', { p_user_id: a.user_id, p_role: v.role }); toast('Rôle modifié.'); go('team'); }
    catch (e) { toast(errText(e), true); }
  };
  const toggleActive = async (a) => {
    try {
      await rpc('admin_set_admin_active', { p_user_id: a.user_id, p_active: !a.is_active });
      toast(a.is_active ? 'Accès désactivé.' : 'Accès réactivé.');
      go('team');
    } catch (e) { toast(errText(e), true); }
  };
  const removeAdmin = async (a) => {
    const v = await ask({
      title: "Retirer de l'équipe",
      text: "Le compte utilisateur reste, seul son accès à cet espace d'administration est retiré.",
      confirmLabel: 'Retirer', danger: true,
    });
    if (!v) return;
    try { await rpc('admin_remove_admin', { p_user_id: a.user_id }); toast('Retiré.'); go('team'); }
    catch (e) { toast(errText(e), true); }
  };
  // Ajout réservé au propriétaire : la personne doit déjà avoir un compte Zola.
  const addAdmin = async () => {
    const v = await ask({
      title: 'Ajouter un administrateur',
      text: 'La personne doit déjà avoir un compte Zola créé avec cette adresse e-mail.',
      confirmLabel: 'Ajouter',
      fields: [
        { name: 'email', label: 'Adresse e-mail', type: 'email', required: true },
        {
          name: 'role', label: 'Rôle', type: 'select', value: 'moderator',
          options: [
            { value: 'moderator', label: 'Modérateur' },
            { value: 'admin', label: 'Administrateur' },
            { value: 'owner', label: 'Propriétaire' },
          ],
        },
        { name: 'name', label: 'Nom (optionnel)', type: 'text' },
      ],
    });
    if (!v) return;
    const email = (v.email || '').trim();
    if (!email) { toast('Indiquez une adresse e-mail.', true); return; }
    try {
      await rpc('admin_add_admin', {
        p_email: email,
        p_role: v.role,
        p_full_name: (v.name || '').trim() || null,
      });
      toast('Membre ajouté.');
      go('team');
    } catch (e) { toast(errText(e), true); }
  };

  if (isOwner()) pageActions(h('button', { class: 'btn', onclick: addAdmin }, 'Ajouter un administrateur'));

  const rows = admins.map((a) => h('tr', {},
    h('td', { 'data-l': 'Membre' },
      h('div', { class: 'who-cell' },
        h('span', { class: 'st-initials', text: initials(a) }),
        h('div', { style: { minWidth: '0' } },
          h('div', { class: 'nm', text: a.full_name || a.email }),
          a.full_name ? h('div', { class: 'meta', text: a.email }) : null))),
    h('td', { 'data-l': 'Rôle' }, pill(ROLES[a.role] || a.role, a.role === 'owner' ? 'blue' : 'grey')),
    h('td', { 'data-l': 'Statut' }, a.is_active ? pill('Actif', 'green dot') : pill('Désactivé', 'grey dot')),
    h('td', { 'data-l': 'Incognito' },
      incognitoActive(a.incognito_until)
        ? h('div', {},
            pill(a.incognito_on ? 'Actif' : 'Offert, éteint', 'blue'),
            h('div', { class: 'hint', text: `jusqu'au ${fmtDate(a.incognito_until)}` }))
        : isAdminPlus()
          ? h('button', {
              class: 'btn ghost sm',
              onclick: () => actGrantIncognito(a.user_id, () => go('team')),
            }, 'Offrir')
          : h('span', { class: 'hint' }, 'Aucun')),
    h('td', { 'data-l': 'Actions (30 j)', class: 'num', text: num(a.actions_30d) }),
    h('td', { 'data-l': 'Connexion', class: 'hint st-when', text: a.last_sign_in_at ? ago(a.last_sign_in_at) : 'jamais' }),
    h('td', { 'data-l': 'Ajouté le', class: 'hint st-when', text: a.created_at ? fmtDate(a.created_at) : '—' }),
    h('td', { class: 'st-row-act' }, isOwner() && a.user_id !== state.me.user_id
      ? h('div', { class: 'btn-row' },
          h('button', { class: 'btn ghost sm', onclick: () => changeRole(a) }, 'Rôle'),
          h('button', { class: 'btn ghost sm', onclick: () => toggleActive(a) }, a.is_active ? 'Désactiver' : 'Réactiver'),
          h('button', { class: 'btn danger sm', onclick: () => removeAdmin(a) }, 'Retirer'))
      : h('span', { class: 'hint' }, a.user_id === state.me.user_id ? 'Vous' : '—'))));

  root.append(
    h('p', { class: 'hint st-rule' },
      "Offrez l'incognito aux modérateurs qui utilisent l'application avec leur vrai compte : ils ne sont plus vus, mais voient tout."),
    h('div', { class: 'table-wrap' }, h('table', { class: 'st-table' },
      h('thead', {}, h('tr', {},
        h('th', {}, 'Membre'), h('th', {}, 'Rôle'), h('th', {}, 'Statut'), h('th', {}, 'Incognito'),
        h('th', { class: 'num' }, 'Actions (30 j)'), h('th', {}, 'Dernière connexion'), h('th', {}, 'Ajouté le'), h('th', {}, ''))),
      h('tbody', {}, ...rows))),
    listFoot(`${num(admins.length)} membre${admins.length > 1 ? 's' : ''}`));
}

// ---------------------------------------------------------------------------
// Guide de modération
// ---------------------------------------------------------------------------

export function pageGuide(root) {
  const rule = (motif, delai, quoi) => h('tr', {},
    h('td', { 'data-l': 'Motif' }, h('b', { text: motif })),
    h('td', { 'data-l': 'Délai' }, pill(delai, delai === '1 heure' ? 'red' : delai === '24 heures' ? 'orange' : 'grey')),
    h('td', { 'data-l': 'Première réaction', text: quoi }));

  root.append(
    h('article', { class: 'doc st-guide' },
      h('h3', {}, 'Le principe'),
      h('p', {}, "Un signalement n'est pas une preuve. Votre travail est de vérifier, puis de choisir la mesure la plus légère qui règle réellement le problème. Une sanction trop lourde fait fuir un utilisateur honnête, une sanction trop faible laisse un prédateur en place."),
      h('p', {}, "Une seule exception à cette règle de proportionnalité : les mineurs. Là, on suspend d'abord, on vérifie ensuite."),

      h('h3', {}, 'Délais à respecter'),
      h('div', { class: 'table-wrap' }, h('table', { class: 'st-table' },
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
