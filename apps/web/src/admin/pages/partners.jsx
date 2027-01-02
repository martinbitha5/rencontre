// Backoffice Zola : Soirées : partenaires.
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
import { openEventDetail, eventStatus, priceAccepted } from '../events.jsx';
import { kpiStrip, blockHead } from '../ui.jsx';
import { openPhotoViewer, photoButton } from '../photo-viewer.jsx';

const $ = (id) => document.getElementById(id);

// Styles scopés à la page Partenaires, injectés une seule fois (comme
// registry.jsx), aux couleurs de Zola. Ils ne font que peaufiner la mise en
// page : les tableaux (demandes de soirée et partenaires) passent en cartes dès
// que l'arbre de navigation se replie (≤ 900 px), pour qu'aucune colonne ni
// aucun bouton ne soit coupé sur tablette. La logique et les styles de base
// (admin-css/events.css) restent intacts.
const PT_STYLE_ID = 'zola-partners-style';
const PT_CSS = `
.ptx { min-width: 0; }
@media (max-width: 900px) {
  .ptx .table-wrap { overflow-x: visible; background: none; border: 0; box-shadow: none; }
  .ptx table, .ptx tbody, .ptx tr, .ptx td { display: block; width: 100%; }
  .ptx thead { display: none; }
  .ptx tbody tr {
    display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px 14px;
    border: 1px solid var(--line); border-radius: var(--radius);
    padding: 12px 14px; margin-bottom: 10px; background: #fff; height: auto;
  }
  .ptx tbody tr.clickable:hover td { background: transparent; }
  .ptx tbody td {
    border: 0; padding: 0; height: auto; font-size: .85rem; white-space: normal;
    display: flex; flex-direction: column; align-items: flex-start; gap: 3px;
    min-width: 0; overflow-wrap: anywhere;
  }
  .ptx tbody td > * { max-width: 100%; min-width: 0; }
  .ptx tbody td:empty { display: none; }
  .ptx tbody td::before {
    content: attr(data-l);
    font-size: .72rem; font-weight: 500; color: var(--muted); line-height: 1.3;
  }
  .ptx tbody td:not([data-l])::before { display: none; }
  .ptx tbody td.pt-name, .ptx tbody td:not([data-l]), .ptx tbody td:has(.btn-row) { grid-column: 1 / -1; }
  .ptx tbody td.pt-name { order: -1; }
  .ptx .pt-row-actions { justify-content: flex-start; flex-wrap: wrap; }
  .ptx .btn-row .btn { flex: 1 1 auto; justify-content: center; }
}
`;
function ensurePartnersStyle() {
  if (typeof document === 'undefined' || document.getElementById(PT_STYLE_ID)) return;
  const el = document.createElement('style');
  el.id = PT_STYLE_ID;
  el.textContent = PT_CSS;
  document.head.append(el);
}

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
    h('td', { 'data-l': 'Soirée', class: 'pt-name' }, h('b', { text: r.name }),
      r.notes ? h('div', { class: 'pt-sub', text: r.notes }) : null),
    h('td', { 'data-l': 'Partenaire' }, r.venue_name,
      h('div', { class: 'pt-sub', text: `${r.city} · ${r.contact_name} · ${r.phone}` })),
    h('td', { 'data-l': 'Date', class: 'ev-date', text: when }),
    h('td', { 'data-l': 'Entrée', class: 'num', text: r.price > 0 ? `${num(r.price)} ${r.currency}` : 'Libre' }),
    h('td', { 'data-l': 'Attendus', class: 'num', text: r.expected_guests ? num(r.expected_guests) : '—' }),
    h('td', { 'data-l': 'Action' },
      h('div', { class: 'btn-row pt-row-actions' },
        h('button', { class: 'btn sm', onclick: async () => { if (await handleRequest(r, 'create')) after(); } }, 'Créer la soirée'),
        h('button', { class: 'btn ghost sm', onclick: async () => { if (await handleRequest(r, 'decline')) after(); } }, 'Refuser'))));
}

export async function pagePartners(root) {
  ensurePartnersStyle();
  state.partnerFilter = state.partnerFilter ?? 'pending';
  const [d, requests] = await Promise.all([
    rpc('admin_list_partners', { p_status: state.partnerFilter === 'all' ? null : state.partnerFilter }),
    rpc('admin_list_partner_requests', { p_status: 'pending' }),
  ]);
  const c = d.counts || {};
  const reload = () => go('partners');
  const setFilter = (value) => { state.partnerFilter = value; go('partners'); };

  const chips = [
    ['pending', 'En attente', c.pending], ['approved', 'Validés', c.approved],
    ['rejected', 'Refusés', c.rejected], ['suspended', 'Suspendus', c.suspended], ['all', 'Tous', null],
  ].map(([value, label, n]) => h('button', {
    class: `chip${state.partnerFilter === value ? ' on' : ''}`,
    onclick: () => setFilter(value),
  }, label, n !== null ? h('span', { class: 'chip-n', text: ` ${num(n)}` }) : null));

  const rows = (d.items || []).map((p) => h('tr', { class: 'clickable', onclick: () => openPartner(p) },
    h('td', { 'data-l': 'Partenaire', class: 'pt-name' }, h('b', { text: p.venue_name }),
      h('div', { class: 'pt-sub', text: PARTNER_TYPES[p.venue_type] || p.venue_type })),
    h('td', { 'data-l': 'Ville', text: `${p.city}, ${PARTNER_COUNTRY[p.country] || p.country}` }),
    h('td', { 'data-l': 'Contact' }, p.contact_name, h('div', { class: 'pt-sub', text: `${p.phone} · ${p.email}` })),
    h('td', { 'data-l': 'Soirées', class: 'num' }, num(p.events),
      p.pending_requests ? h('div', { class: 'pt-sub', text: `+${p.pending_requests} demandée${p.pending_requests > 1 ? 's' : ''}` }) : null),
    h('td', { 'data-l': 'Dossier', class: 'ev-date', text: fmtFull(p.created_at) }),
    h('td', { 'data-l': 'Statut' }, pill(...(PARTNER_STATUS[p.status] || [p.status, 'grey'])))));

  root.append(h('div', { class: 'ptx' },
    h('div', { class: 'pt-kpis' }, kpiStrip([
      { label: 'Dossiers en attente', value: num(c.pending), sub: 'à valider ou refuser', alert: !!c.pending, onclick: () => setFilter('pending') },
      { label: 'Demandes de soirée', value: num(c.requests), sub: 'à créer ou refuser', alert: !!c.requests },
      { label: 'Partenaires validés', value: num(c.approved), sub: 'accès à leur espace', onclick: () => setFilter('approved') },
      { label: 'Refusés ou suspendus', value: num((c.rejected || 0) + (c.suspended || 0)), sub: 'sans accès' },
    ])),
    h('section', { class: 'pt-block' },
      blockHead(`Demandes de soirée en attente${requests.length ? ` (${num(requests.length)})` : ''}`),
      requests.length
        ? h('div', { class: 'table-wrap' }, h('table', { class: 'pt-table' },
            h('thead', {}, h('tr', {}, h('th', {}, 'Soirée'), h('th', {}, 'Partenaire'), h('th', {}, 'Date'),
              h('th', { class: 'num' }, 'Entrée'), h('th', { class: 'num' }, 'Attendus'), h('th', {}, ''))),
            h('tbody', {}, ...requests.map((r) => requestRow(r, reload)))))
        : h('p', { class: 'pt-none', text: 'Aucune demande en attente.' })),
    h('section', { class: 'pt-block' },
      blockHead('Partenaires'),
      h('div', { class: 'chips' }, ...chips),
      rows.length
        ? h('div', { class: 'table-wrap' }, h('table', { class: 'pt-table' },
            h('thead', {}, h('tr', {}, h('th', {}, 'Partenaire'), h('th', {}, 'Ville'), h('th', {}, 'Contact'),
              h('th', { class: 'num' }, 'Soirées'), h('th', {}, 'Dossier'), h('th', {}, 'Statut'))),
            h('tbody', {}, ...rows)))
        : h('p', { class: 'pt-none', text: 'Aucun dossier dans cette liste.' }))));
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

  const kv = (k, v) => (v ? [h('dt', { text: k }), h('dd', { text: String(v) })] : []);
  openDrawer(
    [h('div', {}, h('h2', { text: p.venue_name }),
      h('div', { class: 'hint', text: `${PARTNER_TYPES[p.venue_type] || p.venue_type} · ${p.city}, ${PARTNER_COUNTRY[p.country] || p.country}` }))],
    [
      actions.length
        ? h('div', { class: 'ev-actions' },
            ...actions.map((st) => h('button', { class: btnClass[st], onclick: () => reviewPartner(p, st) }, btnLabel[st])))
        : null,
      h('div', { class: 'card' },
        h('h2', { class: 'pt-h' }, 'Dossier ', pill(...(PARTNER_STATUS[p.status] || [p.status, 'grey']))),
        h('dl', { class: 'kv ev-kv' },
          ...kv('Compte', p.email),
          ...kv('Responsable', p.contact_name),
          ...kv('Téléphone', p.phone),
          ...kv('Adresse', p.address),
          ...kv('Site', p.website),
          ...kv('Public habituel', p.expected_guests ? `${num(p.expected_guests)} personnes` : null),
          ...kv('Présentation', p.description),
          ...kv('Déposé le', fmtFull(p.created_at)),
          ...(p.reviewed_at ? kv('Dernière décision', `${fmtFull(p.reviewed_at)}${p.reviewer_email ? ` par ${p.reviewer_email}` : ''}`) : []),
          ...kv('Motif ou note', p.review_note))),
      h('div', { class: 'card' },
        h('h2', { text: 'Soirées rattachées' }),
        h('p', { class: 'hint' }, 'Une soirée existante se rattache depuis sa fiche, dans Soirées.'),
        (evs || []).length
          ? h('div', { class: 'table-wrap' }, h('table', {},
              h('thead', {}, h('tr', {}, h('th', {}, 'Soirée'), h('th', {}, 'Créée le'), h('th', {}, 'Statut'))),
              h('tbody', {}, ...(evs || []).map((ev) => {
                const s = eventStatus(ev);
                return h('tr', { class: 'clickable', onclick: () => openEventDetail(ev, 0) },
                  h('td', { 'data-l': 'Soirée', class: 'pt-name' }, h('b', { text: ev.name })),
                  h('td', { 'data-l': 'Créée le', class: 'ev-date', text: fmtFull(ev.created_at) }),
                  h('td', { 'data-l': 'Statut' }, pill(s.label, `${s.tone} dot`)));
              }))))
          : h('p', { class: 'hint ev-gap', text: 'Aucune soirée pour ce partenaire.' })),
    ]);
}

// --- Programme testeur (migration 078, suivi 080) ---------------------------
// Une ligne par personne invitée ou inscrite au programme : ses jours
// confirmés, jour par jour, sa dernière activité et sa récompense. Les jours
// sont comptés au fuseau de Kinshasa, comme dans l'app.
