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
import { openEventDetail, accessOpen, priceAccepted } from '../events.jsx';
import { openPhotoViewer, photoButton } from '../photo-viewer.jsx';

const $ = (id) => document.getElementById(id);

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
