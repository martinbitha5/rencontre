// Backoffice Zola : soirées (liste, création, fiche avec affiche et bilan).
import { useEffect, useRef, useState } from 'react';
import {
  h, rpc, toast, errText, fmtFull, num, pill, avatar, empty, statCard, openDrawer, closeDrawer,
  go, state, supabase, isPreview, preview, toLocalInput, downloadBlob,
} from './core.jsx';
import { openUser } from './actions.jsx';
import { drawEventPoster, drawQrOnly, posterFileName } from '../lib/event-poster.js';

// L'accès est ouvert si la soirée est active ET que la fin n'est pas passée.
// Ce sont exactement les deux conditions vérifiées par scan_event().
export const accessOpen = (ev) => ev.is_active && (!ev.ends_at || new Date(ev.ends_at) > new Date());

// Plafond par transaction du service de paiement. Au-delà, l'opérateur
// refuse le paiement et le client ne peut pas payer son entrée. Depuis le
// passage à pawaPay (27/11/2026), ce sont les plafonds de l'opérateur le plus
// restrictif de chaque pays, lus sur le compte sandbox : 1 000 000 CDF
// (Orange, M-Pesa) et 1 000 000 XAF (MTN). À relire sur le compte LIVE.
const MAX_ENTRY = { CDF: 1000000, XAF: 1000000 };
const MAX_ENTRY_CDF = MAX_ENTRY.CDF;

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

// --- Création ----------------------------------------------------------------

function CreateEvent() {
  const name = useRef(null);
  const price = useRef(null);
  const ends = useRef(null);
  const [cur, setCur] = useState('CDF');

  const create = async () => {
    if (!name.current.value.trim()) { toast('Le nom est obligatoire.', true); return; }
    const p = parseInt(price.current.value, 10);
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
  };

  return h('div', { class: 'card' },
    h('h2', { text: 'Créer une soirée' }),
    h('div', { class: 'form-row', style: { marginTop: '12px', marginBottom: '0' } },
      h('div', {}, h('label', { class: 'field' }, 'Nom'),
        h('input', { ref: name, type: 'text', maxlength: '80', placeholder: 'Soirée Zola au Fleuve Congo' })),
      h('div', { style: { maxWidth: '220px' } }, h('label', { class: 'field' }, 'Pays'),
        h('select', { value: cur, onchange: (e) => setCur(e.target.value) }, ...countryOptions())),
      h('div', { style: { maxWidth: '180px' } },
        h('label', { class: 'field', text: `Prix d'entrée en ${cur}` }),
        h('input', { ref: price, type: 'number', min: '0', step: '100', placeholder: '10000' })),
      h('div', { style: { maxWidth: '230px' } }, h('label', { class: 'field' }, 'Fin (optionnel)'),
        h('input', { ref: ends, type: 'datetime-local' })),
      h('div', { style: { flex: '0 0 auto' } }, h('button', { class: 'btn', onclick: create }, 'Créer'))),
    h('p', { class: 'hint', style: { margin: '10px 0 0' }, text: paymentSentence(cur) }));
}

export async function pageEvents(root) {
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

  const rows = (events || []).map((ev) => {
    const open = accessOpen(ev);
    return h('tr', { class: 'clickable', onclick: () => openEventDetail(ev, counts[ev.id] ?? 0) },
      h('td', { 'data-l': 'Soirée' }, h('b', { text: ev.name })),
      h('td', { 'data-l': 'Pays', text: countryOf(ev).short }),
      h('td', { 'data-l': 'Entrée', text: ev.price_cdf > 0 ? `${num(ev.price_cdf)} ${evCur(ev)}` : 'Entrée libre' }),
      h('td', { 'data-l': 'Présents', text: `${counts[ev.id] ?? 0} participant(s)` }),
      h('td', { 'data-l': 'Fin', class: 'hint', text: ev.ends_at ? `fin ${fmtFull(ev.ends_at)}` : 'sans date de fin' }),
      h('td', { 'data-l': 'Accès' }, pill(open ? 'Accès ouvert' : 'Accès fermé', open ? 'green' : 'grey')));
  });

  root.append(
    h('p', { class: 'page-intro' },
      "Une soirée, un code QR. Il faut un compte Zola pour scanner : c'est le passe. Le scan ouvre le portail de paiement au prix fixé ici, par Mobile Money et avec les opérateurs du pays choisi (Airtel, Orange, M-Pesa en RDC ; MTN, Airtel au Congo-Brazzaville) ; l'entrée se paie une seule fois, puis on sort et on revient librement. Sur place, l'onglet Rencontres ne montre que les personnes présentes ; ce qu'on y recale s'efface à la fin de la soirée, les matchs restent."),
    h(CreateEvent),
    h('div', { class: 'card' },
      rows.length
        ? h('div', { class: 'table-wrap' }, h('table', {},
            h('thead', {}, h('tr', {},
              h('th', {}, 'Soirée'), h('th', {}, 'Pays'), h('th', {}, 'Entrée'), h('th', {}, 'Présents'),
              h('th', {}, 'Fin'), h('th', {}, 'Accès'))),
            h('tbody', {}, ...rows)))
        : empty('Aucune soirée pour le moment.')));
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

  if (s === null) return h('div', { class: 'grid k2', style: { marginTop: '12px', gap: '10px' } }, empty('Bilan indisponible.'));
  if (!s) return h('div', { class: 'grid k2', style: { marginTop: '12px', gap: '10px' } });
  const rows = (s.attendees || []).map((a) => h('tr', { class: 'clickable', onclick: () => openUser(a.user_id) },
    h('td', { 'data-l': 'Participant' }, h('div', { class: 'who-cell' }, avatar(a.photo),
      h('div', {}, h('b', { text: a.display_name || '—' }),
        h('div', { class: 'hint', text: a.public_id || '' })))),
    h('td', { 'data-l': 'Vérifié' }, a.is_verified ? pill('Vérifié', 'green') : pill('Non vérifié', 'grey')),
    h('td', { 'data-l': 'Entrée', class: 'hint', text: fmtFull(a.joined_at) })));
  return h('div', {},
    h('div', { class: 'grid k2', style: { marginTop: '12px', gap: '10px' } },
      statCard('Entrées', num(s.entries), `${num(s.verified)} profil(s) vérifié(s)`),
      statCard('Matchs sur place', num(s.matches), `${num(s.likes)} like(s) échangé(s)`),
      statCard('Encaissé', `${num(s.revenue_cdf)} ${evCur(ev)}`, 'Entrées réglées en ligne'),
      statCard('Recalages en cours', s.open ? num(s.passes_live) : '—',
        s.open ? 'Effacés à la fin de la soirée' : 'Soirée terminée : historique effacé')),
    h('div', { style: { marginTop: '12px' } },
      rows.length
        ? h('div', { class: 'table-wrap' }, h('table', {},
            h('thead', {}, h('tr', {}, h('th', {}, 'Participant'), h('th', {}, 'Vérifié'), h('th', {}, 'Entrée'))),
            h('tbody', {}, ...rows)))
        : empty('Personne n’est encore entré.')));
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
        h('button', { class: 'btn ghost sm', onclick: printPoster }, 'Imprimer'),
        h('button', { class: 'btn ghost sm', onclick: downloadQr }, 'QR seul'))));
}

function EventDetail({ initial }) {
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
  const partnerLine = partners === false
    ? 'Liste des partenaires indisponible.'
    : partners === null && !isPreview()
      ? ''
      : ev.partner_id
        ? `Rattachée à ${found ? found.venue_name : 'un partenaire'} : il la voit dans son espace partenaire.`
        : "Soirée de l'équipe, rattachée à aucun partenaire.";

  const remove = async () => {
    if (!confirm('Supprimer définitivement cette soirée ?')) return;
    const { error } = await supabase.from('events').delete().eq('id', ev.id);
    if (error) { toast('Suppression impossible.', true); return; }
    closeDrawer();
    toast('Soirée supprimée.');
    go('events');
  };

  return h('div', {},
    h('div', { class: 'card' },
      h('h2', { text: 'Bilan' }),
      h('p', { class: 'hint' }, "Ce que la soirée a produit : les entrées, les likes et les matchs nés entre participants pendant la soirée, et ce qui a été encaissé. Les matchs survivent à la soirée, les recalages non."),
      h(Stats, { ev, tick })),
    h('div', { class: 'card' },
      h('h2', { text: 'Partenaire' }),
      h('p', { class: 'hint', style: { margin: '0' }, text: partnerLine }),
      h('div', { class: 'form-row', style: { marginTop: '12px', marginBottom: '0' } },
        h('div', { style: { maxWidth: '320px' } }, h('label', { class: 'field' }, 'Partenaire validé'),
          h('select', { value: partnerSel, onChange: (e) => setPartnerSel(e.target.value) },
            h('option', { value: '' }, 'Aucun partenaire'),
            ...(partners || []).map((p) => h('option', { value: p.user_id }, `${p.venue_name} (${p.city})`)))),
        h('div', { style: { flex: '0 0 auto' } }, h('button', { class: 'btn ghost sm', onclick: savePartner }, 'Enregistrer')))),
    h('div', { class: 'card' },
      h('h2', { text: 'Pays' }),
      h('p', { class: 'hint', style: { margin: '0' }, text: `${countryOf(ev).label}. ${paymentSentence(cur)}` }),
      h('p', { class: 'hint' }, "Le pays décide de la monnaie et des opérateurs Mobile Money que le client voit à l'entrée. Toutes les villes du pays sont couvertes."),
      h('div', { class: 'form-row', style: { marginTop: '12px', marginBottom: '0' } },
        h('div', { style: { maxWidth: '240px' } }, h('label', { class: 'field' }, 'Pays'),
          h('select', { value: country, onChange: (e) => setCountry(e.target.value) }, ...countryOptions())),
        h('div', { style: { flex: '0 0 auto' } }, h('button', { class: 'btn ghost sm', onclick: saveCountry }, 'Enregistrer')))),
    h('div', { class: 'card' },
      h('h2', { text: "Prix d'entrée" }),
      h('p', {
        class: 'hint', style: { margin: '0' },
        text: ev.price_cdf > 0
          ? `Entrée à ${num(ev.price_cdf)} ${cur}, réglée sur le portail de paiement.`
          : 'Entrée libre : le scan donne accès sans passer par le paiement.',
      }),
      h('p', { class: 'hint' }, "Le montant est encaissé par Mobile Money juste après le scan. Un changement de prix ne vaut que pour les entrées suivantes."),
      h('p', { class: 'hint' }, `Plafond du service de paiement : ${num(MAX_ENTRY_CDF)} par transaction. Au-dessus, le paiement est refusé à l'entrée.`),
      h('div', { class: 'form-row', style: { marginTop: '12px', marginBottom: '0' } },
        h('div', { style: { maxWidth: '200px' } },
          h('label', { class: 'field', text: `Prix en ${cur} (0 = libre)` }),
          h('input', { type: 'number', min: '0', step: '100', value: price, onChange: (e) => setPrice(e.target.value) })),
        h('div', { style: { flex: '0 0 auto' } }, h('button', { class: 'btn ghost sm', onclick: savePrice }, 'Enregistrer')))),
    h('div', { class: 'card' },
      h('h2', { text: 'Affiche et code QR' }),
      h('p', { class: 'hint' }, "L'affiche à poser à l'entrée : le nom de l'endroit, l'info d'entrée, et le code QR en bas. Les participants le scannent depuis l'app Zola."),
      h(Poster, { ev: initial })),
    h('div', { class: 'card' },
      h('h2', { text: 'Accès' }),
      h('p', {
        style: { fontWeight: '700', margin: '0 0 4px', color: open ? '#16a34a' : '#dc2626' },
        text: open ? 'Accès ouvert : le code QR fonctionne.' : 'Accès fermé : le code QR ne fonctionne plus.',
      }),
      h('p', { class: 'hint' }, "La soirée se termine à l'heure programmée, ou plus tôt avec le bouton ci-dessous ; prolonger une soirée encore ouverte ne change rien pour les participants. À la fin, personne ne peut plus entrer, le paquet de la soirée disparaît de l'application et les recalages faits ce soir s'effacent. Les matchs et les conversations restent."),
      h('div', { class: 'form-row', style: { marginTop: '12px', marginBottom: '0' } },
        h('div', { style: { maxWidth: '240px' } }, h('label', { class: 'field' }, 'Fin programmée'),
          h('input', { type: 'datetime-local', value: ends, onChange: (e) => setEnds(e.target.value) })),
        h('div', { style: { flex: '0 0 auto' } }, h('button', { class: 'btn ghost sm', onclick: saveEnds }, 'Enregistrer'))),
      h('div', { class: 'btn-row', style: { marginTop: '12px' } },
        h('button', { class: open ? 'btn danger sm' : 'btn sm', onclick: toggleAccess }, open ? "Mettre fin à l'accès" : "Rouvrir l'accès"))),
    h('div', { class: 'card' },
      h('h2', { text: 'Supprimer' }),
      h('p', { class: 'hint' }, 'Les entrées déjà payées ne sont pas remboursées.'),
      h('div', { class: 'btn-row', style: { marginTop: '10px' } },
        h('button', { class: 'btn danger sm', onclick: remove }, 'Supprimer la soirée'))));
}

export function openEventDetail(ev, count) {
  state.currentEvent = ev;
  openDrawer(
    [h('div', {}, h('div', { style: { fontWeight: '700', fontSize: '1.02rem' }, text: ev.name }),
      h('div', {
        class: 'hint',
        text: `${countryOf(ev).short} · ${ev.price_cdf > 0 ? `${num(ev.price_cdf)} ${evCur(ev)} par entrée` : 'Entrée libre'} · ${count} participant(s)`,
      }))],
    [h(EventDetail, { initial: ev })],
  );
}
