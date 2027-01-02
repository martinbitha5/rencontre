// Backoffice Zola : soirées (liste, création, fiche avec affiche et bilan).
import { useEffect, useRef, useState } from 'react';
import {
  h, rpc, toast, errText, fmtDate, fmtFull, num, pill, avatar, empty, openDrawer, closeDrawer,
  go, state, supabase, isPreview, preview, toLocalInput, downloadBlob, pageActions,
} from './core.jsx';
import { kpiStrip } from './ui.jsx';
import { openUser } from './actions.jsx';
import { drawEventPoster, drawQrOnly, posterFileName } from '../lib/event-poster.js';

// Styles scopés à la zone Soirées, injectés une seule fois (comme registry.jsx),
// aux couleurs de Zola. Ils ne font que PEAUFINER la mise en page : bande KPI
// de la liste et surtout le passage des tableaux en cartes dès que l'arbre de
// navigation se replie (≤ 900 px), pour qu'aucune colonne ne soit coupée sur
// tablette. La logique et les styles de base (admin-css/events.css) restent
// intacts. Chargés après les feuilles liées, ces styles priment où il le faut.
const EV_STYLE_ID = 'zola-events-style';
const EV_CSS = `
.evx { min-width: 0; }
.evx .kpis { margin-bottom: 14px; }
.evx .chips { margin-bottom: 4px; }

/* Tablette et en dessous : l'arbre est replié, le panneau prend toute la
   largeur mais un tableau de 7 colonnes n'y tient pas. On le transforme en
   cartes (libellé au-dessus de la valeur), comme au téléphone. */
@media (max-width: 900px) {
  .evx .table-wrap { overflow-x: visible; background: none; border: 0; box-shadow: none; }
  .evx table, .evx tbody, .evx tr, .evx td { display: block; width: 100%; }
  .evx thead { display: none; }
  .evx tbody tr {
    display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px 14px;
    border: 1px solid var(--line); border-radius: var(--radius);
    padding: 12px 14px; margin-bottom: 10px; background: #fff; height: auto;
  }
  .evx tbody tr.clickable:hover td { background: transparent; }
  .evx tbody td {
    border: 0; padding: 0; height: auto; font-size: .85rem; white-space: normal;
    display: flex; flex-direction: column; align-items: flex-start; gap: 3px;
    min-width: 0; overflow-wrap: anywhere;
  }
  .evx tbody td > * { max-width: 100%; min-width: 0; }
  .evx tbody td:empty { display: none; }
  .evx tbody td::before {
    content: attr(data-l);
    font-size: .72rem; font-weight: 500; color: var(--muted); line-height: 1.3;
  }
  .evx tbody td:not([data-l])::before { display: none; }
  .evx tbody td.ev-name, .evx tbody td:not([data-l]) { grid-column: 1 / -1; }
  .evx tbody td.ev-name { order: -1; }
}
`;
function ensureEventsStyle() {
  if (typeof document === 'undefined' || document.getElementById(EV_STYLE_ID)) return;
  const el = document.createElement('style');
  el.id = EV_STYLE_ID;
  el.textContent = EV_CSS;
  document.head.append(el);
}

// L'accès est ouvert si la soirée est active ET que la fin n'est pas passée.
// Ce sont exactement les deux conditions vérifiées par scan_event().
export const accessOpen = (ev) => ev.is_active && (!ev.ends_at || new Date(ev.ends_at) > new Date());

// Statut affiché dans la liste et la fiche. La table events n'a pas de date
// de début : une soirée est ouverte (le QR fonctionne), terminée (sa fin est
// passée) ou fermée (désactivée avant sa fin).
export function eventStatus(ev) {
  if (accessOpen(ev)) return { key: 'open', label: 'Ouverte', tone: 'green' };
  if (ev.ends_at && new Date(ev.ends_at) <= new Date()) return { key: 'ended', label: 'Terminée', tone: 'grey' };
  return { key: 'closed', label: 'Fermée', tone: 'orange' };
}
const statusPill = (ev) => { const s = eventStatus(ev); return pill(s.label, `${s.tone} dot`); };

// Plafond par transaction du service de paiement. Au-delà, l'opérateur
// refuse le paiement et le client ne peut pas payer son entrée. Depuis le
// passage à pawaPay (27/11/2026), ce sont les plafonds de l'opérateur le plus
// restrictif de chaque pays, lus sur le compte sandbox : 1 000 000 CDF
// (Orange, M-Pesa) et 1 000 000 XAF (MTN). À relire sur le compte LIVE.
const MAX_ENTRY = { CDF: 1000000, XAF: 1000000 };

// Devise d'une soirée : CDF (RDC) ou XAF (Congo-Brazzaville). price_cdf porte
// le montant dans cette devise malgré son nom (migration 075).
const evCur = (ev) => (ev && ev.currency === 'XAF' ? 'XAF' : 'CDF');

// Pays d'une soirée : il fixe la monnaie et les opérateurs Mobile Money
// proposés à l'entrée. Toutes les villes du pays sont couvertes.
const EVENT_COUNTRIES = {
  CDF: { label: 'RDC (Kinshasa)', short: 'RDC', operators: 'Airtel Money, Orange Money ou M-Pesa', money: 'francs congolais' },
  XAF: { label: 'Congo-Brazzaville', short: 'Congo-Brazzaville', operators: 'MTN Mobile Money ou Airtel Money', money: 'francs CFA' },
};
const countryOf = (ev) => EVENT_COUNTRIES[evCur(ev)];

const countryOptions = () => Object.entries(EVENT_COUNTRIES).map(([cur, c]) => h('option', { value: cur }, c.label));

const paymentSentence = (cur) =>
  `Paiement en ${EVENT_COUNTRIES[cur].money} (${cur}) par ${EVENT_COUNTRIES[cur].operators}.`;

const entryText = (ev) => (ev.price_cdf > 0 ? `${num(ev.price_cdf)} ${evCur(ev)}` : 'Entrée libre');

// Avertit et laisse trancher plutôt que de bloquer : le plafond est une
// mesure, pas une règle du produit.
export function priceAccepted(amount, currency = 'CDF') {
  const max = MAX_ENTRY[currency] ?? MAX_ENTRY.CDF;
  if (amount <= max) return true;
  return confirm(
    `${num(amount)} ${currency} dépasse le plafond connu du service de paiement (${num(max)} ${currency} par transaction).\n\n`
    + "Au-delà, l'opérateur refuse le paiement et le client ne peut pas payer son entrée.\n\n"
    + 'Enregistrer ce prix quand même ?',
  );
}

// Avertissement en direct sous un champ de prix, avant même d'enregistrer.
function overCap(value, cur) {
  const p = parseInt(value, 10);
  const max = MAX_ENTRY[cur] ?? MAX_ENTRY.CDF;
  return Number.isFinite(p) && p > max
    ? h('p', { class: 'ev-warn', text: `Au-dessus du plafond du service de paiement (${num(max)} ${cur}) : le paiement sera refusé à l'entrée.` })
    : null;
}

// --- Création ----------------------------------------------------------------

function CreateEvent() {
  const name = useRef(null);
  const ends = useRef(null);
  const [price, setPrice] = useState('');
  const [cur, setCur] = useState('CDF');

  const create = async () => {
    if (!name.current.value.trim()) { toast('Le nom est obligatoire.', true); return; }
    const p = parseInt(price, 10);
    if (!Number.isFinite(p) || p < 0) { toast(`Indiquez un prix en ${cur} (0 = entrée libre).`, true); return; }
    if (!priceAccepted(p, cur)) return;
    const { data: { session } } = await supabase.auth.getSession();
    const { data, error } = await supabase.from('events').insert({
      name: name.current.value.trim(), price_cdf: p, currency: cur,
      ends_at: ends.current.value ? new Date(ends.current.value).toISOString() : null,
      created_by: session?.user?.id ?? null,
    }).select('*').single();
    if (error) { toast('Création impossible.', true); return; }
    toast('Soirée créée.');
    openEventDetail(data, 0);
    go('events');
  };

  return h('div', { class: 'card ev-form' },
    h('div', {}, h('label', { class: 'field' }, 'Nom'),
      h('input', { ref: name, type: 'text', maxlength: '80', placeholder: 'Soirée Zola au Fleuve Congo' })),
    h('div', { class: 'ev-form-2' },
      h('div', {}, h('label', { class: 'field' }, 'Pays'),
        h('select', { value: cur, onchange: (e) => setCur(e.target.value) }, ...countryOptions())),
      h('div', {},
        h('label', { class: 'field', text: `Prix d'entrée en ${cur} (0 = libre)` }),
        h('input', { type: 'number', min: '0', step: '100', placeholder: '10000', value: price, onChange: (e) => setPrice(e.target.value) }))),
    overCap(price, cur),
    h('p', { class: 'hint', text: paymentSentence(cur) }),
    h('div', {}, h('label', { class: 'field' }, 'Fin (facultatif)'),
      h('input', { ref: ends, type: 'datetime-local' })),
    h('div', { class: 'btn-row ev-form-foot' },
      h('button', { class: 'btn ghost', onclick: closeDrawer }, 'Annuler'),
      h('button', { class: 'btn', onclick: create }, 'Créer la soirée')));
}

function openCreateEvent() {
  openDrawer([h('h2', { text: 'Nouvelle soirée' })], [h(CreateEvent)]);
}

// --- Liste -------------------------------------------------------------------

const EVENT_TABS = [
  ['all', 'Toutes'], ['open', 'Ouvertes'], ['closed', 'Fermées'], ['ended', 'Terminées'],
];

function EventsList({ events, counts }) {
  const [tab, setTab] = useState(state.eventFilter || 'all');
  const by = { all: events.length, open: 0, closed: 0, ended: 0 };
  for (const ev of events) by[eventStatus(ev).key] += 1;
  const shown = tab === 'all' ? events : events.filter((ev) => eventStatus(ev).key === tab);
  const pick = (v) => { state.eventFilter = v; setTab(v); };

  // Bande d'indicateurs, comme sur Accueil, Membres et Partenaires. Chiffres
  // déduits des données déjà chargées (aucun nouvel appel) : total, soirées
  // ouvertes, participants cumulés, soirées terminées.
  const participants = events.reduce((t, ev) => t + (counts[ev.id] ?? 0), 0);
  const payantes = events.filter((ev) => ev.price_cdf > 0).length;
  const strip = kpiStrip([
    { label: 'Soirées', value: num(by.all), sub: payantes ? `${num(payantes)} à entrée payante` : 'toutes à entrée libre' },
    { label: 'Ouvertes', value: num(by.open), sub: 'code QR actif', onclick: by.open ? () => pick('open') : undefined },
    { label: 'Participants', value: num(participants), sub: 'entrées cumulées' },
    { label: 'Terminées', value: num(by.ended), sub: 'accès clos', onclick: by.ended ? () => pick('ended') : undefined },
  ]);

  const rows = shown.map((ev) => h('tr', { key: ev.id, class: 'clickable', onclick: () => openEventDetail(ev, counts[ev.id] ?? 0) },
    h('td', { 'data-l': 'Soirée', class: 'ev-name' }, h('b', { text: ev.name })),
    h('td', { 'data-l': 'Pays', text: countryOf(ev).short }),
    h('td', { 'data-l': 'Créée le', class: 'ev-date', text: fmtDate(ev.created_at) }),
    h('td', { 'data-l': 'Fin', class: 'ev-date', text: ev.ends_at ? fmtFull(ev.ends_at) : '—' }),
    h('td', { 'data-l': 'Entrée', class: 'num', text: entryText(ev) }),
    h('td', { 'data-l': 'Participants', class: 'num', text: num(counts[ev.id] ?? 0) }),
    h('td', { 'data-l': 'Statut' }, statusPill(ev))));

  return h('div', { class: 'evx' },
    strip,
    h('div', { class: 'chips' },
      ...EVENT_TABS.filter(([v]) => v !== 'closed' || by.closed || tab === 'closed').map(([v, label]) => h('button', {
        key: v, class: `chip${tab === v ? ' on' : ''}`, onclick: () => pick(v),
      }, `${label} `, h('span', { class: 'chip-n', text: num(by[v]) })))),
    rows.length
      ? h('div', { class: 'table-wrap' }, h('table', { class: 'ev-table' },
          h('thead', {}, h('tr', {},
            h('th', {}, 'Soirée'), h('th', {}, 'Pays'), h('th', {}, 'Créée le'), h('th', {}, 'Fin'),
            h('th', { class: 'num' }, 'Entrée'), h('th', { class: 'num' }, 'Participants'), h('th', {}, 'Statut'))),
          h('tbody', {}, ...rows)))
      : h('div', { class: 'card' }, empty(events.length ? 'Aucune soirée dans cette liste.' : 'Aucune soirée pour le moment.')));
}

export async function pageEvents(root) {
  ensureEventsStyle();
  pageActions(h('button', { key: 'new', class: 'btn', onclick: openCreateEvent }, 'Nouvelle soirée'));

  const { data: events, error } = isPreview()
    ? { data: structuredClone(preview.data.events || []), error: null }
    : await supabase
      .from('events')
      .select('id, name, price_cdf, currency, qr_token, is_active, ends_at, created_at, partner_id')
      .order('created_at', { ascending: false });

  if (error) { root.append(h('div', { class: 'card' }, empty('Erreur de chargement des soirées.'))); return; }

  const counts = {};
  const { data: attendees } = isPreview() ? { data: [] } : await supabase.from('event_attendees').select('event_id');
  for (const a of attendees ?? []) counts[a.event_id] = (counts[a.event_id] ?? 0) + 1;

  root.append(h(EventsList, { events: events || [], counts }));
}

// --- Fiche d'une soirée ------------------------------------------------------

const saveCanvas = (canvas, filename) => canvas.toBlob((blob) => downloadBlob(filename, blob), 'image/png');

function Stats({ ev, tick }) {
  const [s, setS] = useState(undefined);
  useEffect(() => {
    let alive = true;
    rpc('admin_event_stats', { p_event: ev.id })
      .then((d) => { if (alive) setS(d); })
      .catch(() => { if (alive) setS(null); });
    return () => { alive = false; };
  }, [ev.id, tick]);

  if (s === null) return empty('Bilan indisponible.');
  if (!s) return h('p', { class: 'hint', text: 'Chargement…' });
  const rows = (s.attendees || []).map((a) => h('tr', { class: 'clickable', onclick: () => openUser(a.user_id) },
    h('td', { 'data-l': 'Participant' }, h('div', { class: 'who-cell' }, avatar(a.photo),
      h('div', {}, h('div', { class: 'nm', text: a.display_name || '—' }),
        h('div', { class: 'meta', text: a.public_id || '' })))),
    h('td', { 'data-l': 'Vérifié' }, a.is_verified ? pill('Vérifié', 'green') : pill('Non vérifié', 'grey')),
    h('td', { 'data-l': 'Entrée', class: 'ev-date', text: fmtFull(a.joined_at) })));
  return h('div', {},
    kpiStrip([
      { label: 'Entrées', value: num(s.entries), sub: `${num(s.verified)} vérifié(s)` },
      { label: 'Matchs sur place', value: num(s.matches), sub: `${num(s.likes)} like(s)` },
      { label: 'Encaissé', value: `${num(s.revenue_cdf)} ${evCur(ev)}`, sub: 'Entrées réglées en ligne' },
      {
        label: 'Recalages en cours',
        value: s.open ? num(s.passes_live) : '—',
        sub: s.open ? 'Effacés à la fin' : 'Historique effacé',
      },
    ]),
    rows.length
      ? h('div', { class: 'table-wrap ev-attendees' }, h('table', {},
          h('thead', {}, h('tr', {}, h('th', {}, 'Participant'), h('th', {}, 'Vérifié'), h('th', {}, 'Entrée'))),
          h('tbody', {}, ...rows)))
      : h('p', { class: 'hint ev-gap', text: 'Personne n’est encore entré.' }));
}

// Affiche de la soirée : nom de l'endroit, info d'entrée, code QR en bas.
// Les deux textes se modifient ici sans toucher à la soirée elle-même.
function Poster({ ev }) {
  const canvas = useRef(null);
  const entry = ev.price_cdf > 0 ? `Entrée ${num(ev.price_cdf)} ${evCur(ev)}` : 'Entrée libre';
  const [title, setTitle] = useState(ev.name);
  const [info, setInfo] = useState(ev.ends_at ? `${entry} · Jusqu'au ${fmtFull(ev.ends_at)}` : entry);
  const paint = () => drawEventPoster(canvas.current, { title: title.trim() || ev.name, info: info.trim(), token: ev.qr_token });
  const first = useRef(true);
  useEffect(() => {
    const t = setTimeout(paint, first.current ? 0 : 200);
    first.current = false;
    return () => clearTimeout(t);
  }, [title, info]);

  const downloadPoster = async () => { await paint(); saveCanvas(canvas.current, `affiche-${posterFileName(title || ev.name)}.png`); };
  const downloadQr = async () => {
    const qr = document.createElement('canvas');
    await drawQrOnly(qr, ev.qr_token);
    saveCanvas(qr, `qr-${posterFileName(ev.name)}.png`);
  };
  // Impression : l'affiche seule, pleine page A5.
  const printPoster = async () => {
    await paint();
    const win = window.open('', '_blank');
    if (!win) { toast("Autorisez l'ouverture d'une fenêtre pour imprimer.", true); return; }
    win.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Affiche ${title.replace(/</g, '')}</title>
<style>@page{size:A5;margin:0}html,body{margin:0;height:100%}body{display:flex;align-items:center;justify-content:center;background:#fff}
img{max-width:100%;max-height:100vh}</style></head><body><img src="${canvas.current.toDataURL('image/png')}" alt=""></body></html>`);
    win.document.close();
    const img = win.document.querySelector('img');
    const print = () => { win.focus(); win.print(); };
    if (img.complete) print(); else img.addEventListener('load', print);
  };

  return h('div', { class: 'poster-layout' },
    h('canvas', { ref: canvas, class: 'poster-preview', 'aria-label': "Aperçu de l'affiche" }),
    h('div', { class: 'poster-form' },
      h('label', { class: 'field' }, "Nom sur l'affiche"),
      h('input', { type: 'text', maxLength: 60, value: title, onChange: (e) => setTitle(e.target.value) }),
      h('label', { class: 'field', style: { marginTop: '12px' } }, "Ligne d'info"),
      h('input', { type: 'text', maxLength: 80, value: info, onChange: (e) => setInfo(e.target.value) }),
      h('p', { class: 'hint', style: { marginTop: '6px' } }, "Prix, horaires, adresse. Ces textes ne servent qu'à l'affiche."),
      h('div', { class: 'btn-row', style: { marginTop: '14px' } },
        h('button', { class: 'btn sm', onclick: downloadPoster }, "Télécharger l'affiche"),
        h('button', { class: 'btn ghost sm', onclick: printPoster }, 'Imprimer (A5)'),
        h('button', { class: 'btn ghost sm', onclick: downloadQr }, 'QR seul'))));
}

// Une ligne de réglage : champ à gauche, bouton Enregistrer à droite, consigne dessous.
const setting = (label, input, onsave, ...notes) => h('div', { class: 'ev-set' },
  h('div', { class: 'ev-set-row' },
    h('div', { class: 'ev-set-field' }, h('label', { class: 'field', text: label }), input),
    h('button', { class: 'btn ghost sm', onclick: onsave }, 'Enregistrer')),
  ...notes);

function EventDetail({ initial, count }) {
  const [ev, setEv] = useState(initial);
  const [tick, setTick] = useState(0);
  const [ends, setEnds] = useState(toLocalInput(initial.ends_at));
  const [price, setPrice] = useState(String(initial.price_cdf ?? 0));
  const [country, setCountry] = useState(evCur(initial));
  const [partners, setPartners] = useState(null); // null = chargement, false = indisponible
  const [partnerSel, setPartnerSel] = useState(initial.partner_id || '');

  const apply = (patch) => {
    // state.currentEvent reste l'objet partagé avec la liste, comme avant.
    Object.assign(state.currentEvent, patch);
    const next = { ...state.currentEvent };
    setEv(next);
    setEnds(toLocalInput(next.ends_at));
    setPrice(String(next.price_cdf ?? 0));
    setCountry(evCur(next));
  };

  useEffect(() => {
    if (isPreview()) return;
    rpc('admin_list_partners', { p_status: 'approved' })
      .then((d) => setPartners(d.items || []))
      .catch(() => setPartners(false));
  }, []);

  const open = accessOpen(ev);
  const cur = evCur(ev);

  // Le prix ne vaut que pour les entrées à venir.
  const savePrice = async () => {
    const p = parseInt(price, 10);
    if (!Number.isFinite(p) || p < 0) { toast(`Indiquez un prix en ${cur} (0 = entrée libre).`, true); return; }
    if (!priceAccepted(p, cur)) return;
    const { error } = await supabase.from('events').update({ price_cdf: p }).eq('id', ev.id);
    if (error) { toast('Enregistrement impossible.', true); return; }
    apply({ price_cdf: p });
    toast(p > 0 ? `Entrée fixée à ${num(p)} ${cur}.` : 'Entrée passée en accès libre.');
  };

  // Changer de pays change la monnaie. La base refuse ce changement dès
  // qu'une entrée a été payée (event_currency_locked, migration 076).
  const saveCountry = async () => {
    const next = country === 'XAF' ? 'XAF' : 'CDF';
    if (next === cur) { toast('Rien à changer.'); return; }
    if (ev.price_cdf > 0
      && !confirm(`La soirée passe en ${next}. Le prix actuel (${num(ev.price_cdf)}) sera lu en ${next}. Vérifie-le juste après. Continuer ?`)) {
      setCountry(cur);
      return;
    }
    const { data, error } = await supabase.from('events').update({ currency: next })
      .eq('id', ev.id).select('currency').single();
    if (error) {
      toast(String(error.message || '').includes('event_currency_locked')
        ? 'Des entrées ont déjà été payées. Le pays ne peut plus changer.'
        : 'Enregistrement impossible.', true);
      setCountry(cur);
      return;
    }
    apply(data);
    toast(`Pays enregistré, ${EVENT_COUNTRIES[next].label}.`);
  };

  const toggleAccess = async () => {
    const close = accessOpen(ev);
    if (close && !confirm("Mettre fin à l'accès maintenant ? Le code QR cessera immédiatement de fonctionner, le paquet de la soirée disparaîtra de l'application et les recalages faits ce soir seront effacés. Les matchs restent.")) return;
    // Fermer : désactiver ET dater la fin, sinon une fin future rouvrirait.
    // Rouvrir : réactiver et effacer une fin déjà passée.
    const patch = close
      ? { is_active: false, ends_at: new Date().toISOString() }
      : { is_active: true, ends_at: ev.ends_at && new Date(ev.ends_at) <= new Date() ? null : ev.ends_at };
    const { error } = await supabase.from('events').update(patch).eq('id', ev.id);
    if (error) { toast('Modification impossible.', true); return; }
    apply(patch);
    setTick((t) => t + 1);
    toast(close ? 'Accès fermé.' : 'Accès rouvert.');
  };

  const saveEnds = async () => {
    const iso = ends ? new Date(ends).toISOString() : null;
    const patch = { ends_at: iso };
    if (iso && new Date(iso) > new Date()) patch.is_active = true;
    const { error } = await supabase.from('events').update(patch).eq('id', ev.id);
    if (error) { toast('Enregistrement impossible.', true); return; }
    apply(patch);
    setTick((t) => t + 1);
    toast(iso ? 'Fin programmée.' : 'Date de fin retirée.');
  };

  // Partenaire : la soirée rattachée apparaît dans son espace, avec son
  // affiche et ses chiffres (jamais les participants).
  const savePartner = async () => {
    const next = partnerSel || null;
    if (next === (ev.partner_id || null)) { toast('Rien à changer.'); return; }
    try { await rpc('admin_set_event_partner', { p_event: ev.id, p_partner: next }); }
    catch (e) { toast(errText(e), true); return; }
    apply({ partner_id: next });
    toast(next ? 'Soirée rattachée au partenaire.' : 'Soirée détachée du partenaire.');
  };
  const found = (partners || []).find((p) => p.user_id === ev.partner_id);
  const partnerName = ev.partner_id ? (found ? found.venue_name : 'Un partenaire') : 'Aucun (soirée de l’équipe)';
  const partnerLine = partners === false
    ? 'Liste des partenaires indisponible.'
    : partners === null && !isPreview()
      ? ''
      : ev.partner_id
        ? `Rattachée à ${found ? found.venue_name : 'un partenaire'} : il la voit dans son espace partenaire, avec son affiche et ses chiffres.`
        : "Soirée de l'équipe, rattachée à aucun partenaire.";

  const remove = async () => {
    if (!confirm('Supprimer définitivement cette soirée ? Les entrées déjà payées ne sont pas remboursées.')) return;
    const { error } = await supabase.from('events').delete().eq('id', ev.id);
    if (error) { toast('Suppression impossible.', true); return; }
    closeDrawer();
    toast('Soirée supprimée.');
    go('events');
  };

  const st = eventStatus(ev);
  const kv = (k, v) => [h('dt', { text: k }), h('dd', {}, v)];

  return h('div', { class: 'ev-detail' },
    h('div', { class: 'ev-actions' },
      h('button', { class: open ? 'btn danger sm' : 'btn sm', onclick: toggleAccess }, open ? "Mettre fin à l'accès" : "Rouvrir l'accès"),
      h('span', { class: 'ev-actions-sp' }),
      h('button', { class: 'btn danger sm', onclick: remove }, 'Supprimer la soirée')),

    h('div', { class: 'card' },
      h('h2', { text: 'Infos' }),
      h('dl', { class: 'kv ev-kv' },
        ...kv('Statut', h('span', { class: 'ev-status' }, statusPill(ev),
          h('span', { class: 'hint', text: open ? 'Le code QR fonctionne.' : 'Le code QR ne fonctionne plus.' }))),
        ...kv('Pays', countryOf(ev).label),
        ...kv("Prix d'entrée", entryText(ev)),
        ...kv('Participants', num(count)),
        ...kv('Créée le', fmtFull(ev.created_at)),
        ...kv('Fin', ev.ends_at ? fmtFull(ev.ends_at) : 'Sans date de fin'),
        ...kv('Partenaire', partnerName))),

    h('div', { class: 'card' },
      h('h2', { text: 'Accès et prix' }),
      setting('Pays',
        h('select', { value: country, onChange: (e) => setCountry(e.target.value) }, ...countryOptions()),
        saveCountry,
        h('p', { class: 'hint', text: `${paymentSentence(cur)} Le pays ne peut plus changer une fois une entrée payée.` })),
      setting(`Prix d'entrée en ${cur} (0 = libre)`,
        h('input', { type: 'number', min: '0', step: '100', value: price, onChange: (e) => setPrice(e.target.value) }),
        savePrice,
        overCap(price, cur),
        h('p', { class: 'hint', text: `Vaut pour les entrées suivantes. Plafond du service de paiement : ${num(MAX_ENTRY[cur])} ${cur} par transaction.` })),
      setting('Fin programmée',
        h('input', { type: 'datetime-local', value: ends, onChange: (e) => setEnds(e.target.value) }),
        saveEnds,
        h('p', { class: 'hint', text: "À la fin, le QR cesse de fonctionner et les recalages de la soirée s'effacent. Les matchs et les conversations restent." }))),

    h('div', { class: 'card' },
      h('h2', { text: 'Affiche et QR' }),
      h(Poster, { ev: initial })),

    h('div', { class: 'card' },
      h('h2', { text: 'Bilan' }),
      h(Stats, { ev, tick })),

    h('div', { class: 'card' },
      h('h2', { text: 'Partenaire' }),
      partnerLine ? h('p', { class: 'hint', text: partnerLine }) : null,
      setting('Partenaire validé',
        h('select', { value: partnerSel, onChange: (e) => setPartnerSel(e.target.value) },
          h('option', { value: '' }, 'Aucun partenaire'),
          ...(partners || []).map((p) => h('option', { value: p.user_id }, `${p.venue_name} (${p.city})`))),
        savePartner)));
}

export function openEventDetail(ev, count) {
  state.currentEvent = ev;
  openDrawer(
    [h('div', { class: 'ev-head' },
      h('h2', { text: ev.name }),
      h('div', { class: 'hint', text: `${countryOf(ev).short} · ${ev.price_cdf > 0 ? `${num(ev.price_cdf)} ${evCur(ev)} par entrée` : 'Entrée libre'} · ${num(count)} participant(s)` }))],
    [h(EventDetail, { initial: ev, count })],
  );
}
