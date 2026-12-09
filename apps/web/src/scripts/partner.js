// Espace partenaire Zola (page /partenaires).
//
// Parcours : créer un compte (e-mail + mot de passe, code de confirmation
// reçu par e-mail) ou se connecter, déposer son dossier, attendre la
// validation de l'équipe, puis suivre ses soirées. Tout passe par des RPC
// `partner_*` (migration 103) : le partenaire ne lit et n'écrit rien d'autre,
// et ne voit que des chiffres agrégés, jamais qui est venu.

import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_KEY } from '../lib/supabase-public.js';
import { drawEventPoster, drawQrOnly, posterFileName } from './event-poster.js';

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
const HOME = `${location.origin}/partenaires`;

const $ = (id) => document.getElementById(id);
const VIEWS = ['view-loading', 'view-auth', 'view-recovery', 'view-apply', 'view-pending', 'view-suspended', 'view-space'];

function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2).toLowerCase(), v);
    else e.setAttribute(k, v);
  }
  for (const kid of kids.flat(9)) {
    if (kid === null || kid === undefined || kid === false || kid === '') continue;
    e.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return e;
}

const num = (n) => Number(n || 0).toLocaleString('fr-FR');
const fmtDate = (iso) => new Date(iso).toLocaleString('fr-FR', {
  weekday: 'short', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit',
});

function show(id) {
  for (const v of VIEWS) $(v).classList.toggle('hidden', v !== id);
  // Page d'accueil des visiteurs : carte plein écran, sans le bandeau titre.
  document.body.classList.toggle('auth-mode', id === 'view-auth');
}

function say(form, text, kind) {
  const m = form.querySelector('.msg');
  m.textContent = text || '';
  m.className = `msg${kind ? ` ${kind}` : ''}`;
}

function busy(form, on) {
  for (const b of form.querySelectorAll('button')) b.disabled = on;
}

const val = (form, name) => (form.elements[name]?.value ?? '').trim();
const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

function authError(error) {
  const m = String(error?.message || '');
  if (/invalid login credentials/i.test(m)) return 'Adresse ou mot de passe incorrect.';
  if (/email not confirmed/i.test(m)) return "Votre adresse n'est pas encore confirmée : saisissez le code reçu par e-mail.";
  if (/rate limit|too many/i.test(m)) return 'Trop de tentatives. Réessayez dans quelques minutes.';
  if (/password.*(short|at least|weak)/i.test(m)) return 'Mot de passe trop faible : 8 caractères au moins.';
  if (/expired|invalid/i.test(m)) return 'Code invalide ou expiré. Vérifiez le code ou demandez-en un autre.';
  return 'Une erreur est survenue. Réessayez dans un instant.';
}

function rpcError(error) {
  const m = String(error?.message || '');
  if (m.includes('too_many_pending')) return 'Vous avez déjà 5 demandes en attente. Attendez la réponse de l’équipe.';
  if (m.includes('invalid_date')) return 'La date de début est déjà passée.';
  if (m.includes('partner_not_approved')) return 'Votre dossier doit être validé avant cette action.';
  if (m.includes('partner_suspended')) return 'Votre partenariat est suspendu.';
  if (m.includes('check constraint')) return 'Un champ est trop court ou trop long. Vérifiez le formulaire.';
  return 'Enregistrement impossible. Réessayez dans un instant.';
}

async function rpc(name, args) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data;
}

// ---------------------------------------------------------------------------
// Connexion et inscription
// ---------------------------------------------------------------------------

const AUTH_FORMS = ['f-signup', 'f-code', 'f-login', 'f-forgot'];
function authForm(id) {
  for (const f of AUTH_FORMS) $(f).classList.toggle('hidden', f !== id);
  $('tab-signup').classList.toggle('on', id === 'f-signup' || id === 'f-code');
  $('tab-login').classList.toggle('on', id === 'f-login' || id === 'f-forgot');
  const form = $(id);
  say(form, '');
  form.querySelector('input')?.focus();
}

$('tab-signup').addEventListener('click', () => authForm('f-signup'));
$('tab-login').addEventListener('click', () => authForm('f-login'));
$('btn-forgot').addEventListener('click', () => {
  $('f-forgot').elements.email.value = val($('f-login'), 'email');
  authForm('f-forgot');
});
$('btn-back-login').addEventListener('click', () => authForm('f-login'));
for (const b of document.querySelectorAll('[data-go]')) {
  b.addEventListener('click', () => authForm(b.dataset.go));
}

// Œil : afficher ou masquer le mot de passe du champ voisin.
for (const eye of document.querySelectorAll('.eye')) {
  eye.addEventListener('click', () => {
    const input = eye.parentElement.querySelector('input');
    const visible = input.type === 'password';
    input.type = visible ? 'text' : 'password';
    eye.classList.toggle('on', visible);
    eye.setAttribute('aria-label', visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe');
  });
}

// Jauge de solidité du mot de passe à l'inscription (indicative).
{
  const input = $('f-signup').elements.password;
  const bar = $('f-signup').querySelector('.meter i');
  const hint = $('pw-hint');
  input.addEventListener('input', () => {
    const p = input.value;
    let score = 0;
    if (p.length >= 8) score++;
    if (p.length >= 12) score++;
    if (/[a-z]/i.test(p) && /\d/.test(p)) score++;
    if (/[^a-z0-9]/i.test(p) || (/[a-z]/.test(p) && /[A-Z]/.test(p))) score++;
    const levels = [
      ['0%', 'var(--danger)', '8 caractères au moins, mêlez lettres et chiffres.'],
      ['25%', 'var(--danger)', 'Trop faible.'],
      ['50%', 'var(--warn)', 'Correct.'],
      ['75%', 'var(--ok)', 'Solide.'],
      ['100%', 'var(--ok)', 'Très solide.'],
    ];
    const [w, c, t] = p ? levels[p.length < 8 ? 1 : Math.max(score, 1)] : levels[0];
    bar.style.width = w;
    bar.style.background = c;
    hint.textContent = p && p.length < 8 ? `Encore ${8 - p.length} caractère${8 - p.length > 1 ? 's' : ''}.` : t;
  });
}

let pendingEmail = '';

$('f-signup').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const email = val(form, 'email').toLowerCase();
  const password = form.elements.password.value;
  if (!emailOk(email)) return say(form, 'Adresse e-mail invalide.', 'err');
  if (password.length < 8) return say(form, 'Mot de passe trop court : 8 caractères au moins.', 'err');
  if (password !== form.elements.password2.value) return say(form, 'Les deux mots de passe ne correspondent pas.', 'err');

  busy(form, true);
  say(form, 'Création du compte…');
  const { data, error } = await supabase.auth.signUp({
    email, password, options: { emailRedirectTo: HOME },
  });
  busy(form, false);
  if (error) {
    if (/already registered|already exists/i.test(error.message)) {
      return say(form, 'Cette adresse a déjà un compte Zola. Connectez-vous, ou choisissez « Mot de passe oublié » si vous vous connectez à l’app par code.', 'err');
    }
    return say(form, authError(error), 'err');
  }
  // Adresse déjà inscrite : Supabase ne le dit pas, mais renvoie un compte
  // sans identité (protection contre l'énumération des adresses).
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    return say(form, 'Cette adresse a déjà un compte Zola. Connectez-vous, ou choisissez « Mot de passe oublié » si vous vous connectez à l’app par code.', 'err');
  }
  if (data.session) { await route(); return; }
  pendingEmail = email;
  $('code-email').textContent = email;
  authForm('f-code');
});

$('f-code').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const token = val(form, 'code').replace(/\s/g, '');
  if (!/^\d{6,10}$/.test(token)) return say(form, 'Saisissez le code à 6 chiffres reçu par e-mail.', 'err');
  busy(form, true);
  const { error } = await supabase.auth.verifyOtp({ email: pendingEmail, token, type: 'signup' });
  busy(form, false);
  if (error) return say(form, authError(error), 'err');
  await route();
});

$('btn-resend').addEventListener('click', async () => {
  const form = $('f-code');
  if (!pendingEmail) return;
  const { error } = await supabase.auth.resend({ type: 'signup', email: pendingEmail, options: { emailRedirectTo: HOME } });
  say(form, error ? authError(error) : 'Un nouveau code est parti.', error ? 'err' : 'ok');
});

$('f-login').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const email = val(form, 'email').toLowerCase();
  const password = form.elements.password.value;
  if (!emailOk(email) || !password) return say(form, 'Indiquez votre adresse et votre mot de passe.', 'err');
  busy(form, true);
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  busy(form, false);
  if (error) {
    if (/email not confirmed/i.test(error.message)) {
      pendingEmail = email;
      $('code-email').textContent = email;
      await supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo: HOME } });
      authForm('f-code');
      return say($('f-code'), "Votre adresse n'était pas confirmée : un nouveau code vient de partir.", 'ok');
    }
    return say(form, authError(error), 'err');
  }
  await route();
});

$('f-forgot').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const email = val(form, 'email').toLowerCase();
  if (!emailOk(email)) return say(form, 'Adresse e-mail invalide.', 'err');
  busy(form, true);
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: HOME });
  busy(form, false);
  // Même réponse que l'adresse existe ou non.
  if (error && /rate limit|too many/i.test(error.message)) return say(form, authError(error), 'err');
  say(form, 'Si un compte existe pour cette adresse, un lien vient de partir. Pensez à regarder dans les indésirables.', 'ok');
});

$('f-recovery').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const password = form.elements.password.value;
  if (password.length < 8) return say(form, 'Mot de passe trop court : 8 caractères au moins.', 'err');
  if (password !== form.elements.password2.value) return say(form, 'Les deux mots de passe ne correspondent pas.', 'err');
  busy(form, true);
  const { error } = await supabase.auth.updateUser({ password });
  busy(form, false);
  if (error) return say(form, /same/i.test(error.message) ? 'Choisissez un mot de passe différent de l’ancien.' : authError(error), 'err');
  recovering = false;
  history.replaceState(null, '', '/partenaires');
  await route();
});

$('btn-logout').addEventListener('click', async () => {
  await supabase.auth.signOut();
  partner = null;
  await route();
});

// ---------------------------------------------------------------------------
// Dossier
// ---------------------------------------------------------------------------

let partner = null;
let recovering = false;

const TYPES = {
  bar: 'Bar, lounge', restaurant: 'Restaurant', club: 'Boîte de nuit', hotel: 'Hôtel',
  salle: 'Salle de fêtes', marque: 'Marque, entreprise', organisateur: "Organisateur d'événements", autre: 'Autre',
};
const COUNTRIES = { CD: 'RDC', CG: 'Congo-Brazzaville' };
const LOCKED = ['venue_name', 'venue_type', 'country', 'city', 'expected_guests'];

function summary(p) {
  const rows = [
    ['Lieu', `${p.venue_name} (${TYPES[p.venue_type] || p.venue_type})`],
    ['Ville', `${p.city}, ${COUNTRIES[p.country] || p.country}`],
    ['Adresse', p.address],
    ['Responsable', p.contact_name],
    ['Téléphone', p.phone],
    ['Site', p.website],
    ['Public habituel', p.expected_guests ? `${num(p.expected_guests)} personnes` : null],
    ['Présentation', p.description],
  ].filter(([, v]) => v);
  return h('div', { class: 'note info', style: 'color:var(--text)' },
    ...rows.map(([k, v]) => h('div', {}, h('b', { text: `${k} : ` }), v)));
}

function fillApply(p, mode) {
  const form = $('f-apply');
  form.reset();
  for (const [k, v] of Object.entries(p || {})) {
    if (form.elements[k] && v !== null && v !== undefined) form.elements[k].value = v;
  }
  const approved = mode === 'approved';
  for (const k of LOCKED) form.elements[k].disabled = approved;
  $('apply-title').textContent = approved ? 'Mes coordonnées' : 'Votre dossier partenaire';
  $('apply-sub').textContent = approved
    ? 'Le lieu reste tel que validé par l’équipe. Vous pouvez mettre à jour vos coordonnées.'
    : "Parlez-nous de votre lieu ou de votre marque. L'équipe Zola vérifie chaque dossier et vous répond sous 48 h ouvrées.";
  $('apply-btn').textContent = approved ? 'Enregistrer' : (p ? 'Renvoyer mon dossier' : 'Envoyer mon dossier');
  $('apply-cancel').classList.toggle('hidden', !p || mode === 'rejected');
  const note = $('apply-note');
  note.classList.toggle('hidden', mode !== 'rejected');
  if (mode === 'rejected') {
    note.textContent = `Votre dossier n'a pas été retenu${p.review_note ? ` : ${p.review_note}` : '.'} Vous pouvez le corriger et le renvoyer.`;
  }
  say(form, '');
}

$('f-apply').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const approved = partner?.status === 'approved';
  const g = (k) => val(form, k);
  if (!approved) {
    if (g('venue_name').length < 2) return say(form, 'Indiquez le nom du lieu ou de la marque.', 'err');
    if (!g('venue_type')) return say(form, 'Choisissez le type de lieu.', 'err');
    if (g('city').length < 2) return say(form, 'Indiquez la ville.', 'err');
  }
  if (g('contact_name').length < 2) return say(form, 'Indiquez le nom du responsable.', 'err');
  if (g('phone').replace(/\D/g, '').length < 6) return say(form, 'Indiquez un numéro de téléphone joignable.', 'err');
  const guests = parseInt(g('expected_guests'), 10);

  busy(form, true);
  try {
    partner = await rpc('partner_apply', {
      p_venue_name: g('venue_name'), p_venue_type: g('venue_type'), p_country: g('country'),
      p_city: g('city'), p_contact_name: g('contact_name'), p_phone: g('phone'),
      p_address: g('address') || null, p_website: g('website') || null,
      p_description: g('description') || null,
      p_expected_guests: Number.isFinite(guests) && guests > 0 ? guests : null,
    });
    busy(form, false);
    await route();
  } catch (err) {
    busy(form, false);
    say(form, rpcError(err), 'err');
  }
});

$('apply-cancel').addEventListener('click', () => route());
$('btn-edit-pending').addEventListener('click', () => { fillApply(partner, 'pending'); show('view-apply'); });
$('btn-edit-profile').addEventListener('click', () => { fillApply(partner, 'approved'); show('view-apply'); });

// ---------------------------------------------------------------------------
// Espace validé
// ---------------------------------------------------------------------------

function tab(name) {
  for (const b of document.querySelectorAll('#view-space [data-tab]')) b.classList.toggle('on', b.dataset.tab === name);
  for (const p of document.querySelectorAll('#view-space [data-panel]')) p.classList.toggle('hidden', p.dataset.panel !== name);
  if (name === 'events') loadEvents();
  if (name === 'request') loadRequests();
  if (name === 'profile') $('profile-summary').replaceChildren(summary(partner));
}
for (const b of document.querySelectorAll('#view-space [data-tab]')) b.addEventListener('click', () => tab(b.dataset.tab));

function saveCanvas(canvas, filename) {
  canvas.toBlob((blob) => {
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: filename });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }, 'image/png');
}

function hourBars(byHour) {
  if (!byHour?.length) return null;
  const max = Math.max(...byHour.map((x) => x.n));
  const label = (iso) => `${new Date(`${iso}Z`).getUTCHours()} h`;
  return [
    h('div', { class: 'bars', title: 'Entrées par heure' },
      ...byHour.map((x) => h('i', { style: `height:${Math.max(4, Math.round((x.n / max) * 100))}%`, title: `${label(x.hour)} : ${x.n} entrée(s)` }))),
    h('div', { class: 'bars-legend' }, h('span', { text: label(byHour[0].hour) }),
      h('span', { text: 'Entrées par heure' }), h('span', { text: label(byHour[byHour.length - 1].hour) })),
  ];
}

function eventCard(ev) {
  const n = ev.numbers || {};
  const entry = ev.price > 0 ? `Entrée ${num(ev.price)} ${ev.currency}` : 'Entrée libre';
  const info = ev.ends_at ? `${entry} · Jusqu'au ${fmtDate(ev.ends_at)}` : entry;
  const canvas = h('canvas', { 'aria-label': "Aperçu de l'affiche" });
  drawEventPoster(canvas, { title: ev.name, info, token: ev.qr_token });

  const downloadPoster = async () => {
    await drawEventPoster(canvas, { title: ev.name, info, token: ev.qr_token });
    saveCanvas(canvas, `affiche-${posterFileName(ev.name)}.png`);
  };
  const downloadQr = async () => {
    const qr = document.createElement('canvas');
    await drawQrOnly(qr, ev.qr_token);
    saveCanvas(qr, `qr-${posterFileName(ev.name)}.png`);
  };

  return h('div', { class: 'ev' },
    h('div', { class: 'ev-top' },
      h('div', { class: 't' }, h('b', { text: ev.name }), h('small', { text: info })),
      h('span', { class: `status ${ev.open ? 'open' : 'closed'}`, text: ev.open ? 'Accès ouvert' : 'Terminée' })),
    h('div', { class: 'kpis' },
      h('div', { class: 'kpi' }, h('b', { text: num(n.entries) }), h('span', { text: 'Entrées' })),
      h('div', { class: 'kpi' }, h('b', { text: num(n.matches) }), h('span', { text: 'Matchs sur place' })),
      h('div', { class: 'kpi' }, h('b', { text: num(n.likes) }), h('span', { text: 'Likes échangés' })),
      h('div', { class: 'kpi' }, h('b', { text: num(n.verified) }), h('span', { text: 'Profils vérifiés' }))),
    n.revenue > 0 ? h('p', { class: 'sub', text: `Entrées réglées en ligne : ${num(n.revenue)} ${ev.currency}.` }) : null,
    hourBars(n.by_hour),
    h('div', { class: 'poster-wrap' },
      canvas,
      h('div', {},
        h('h3', { text: 'Affiche et code QR' }),
        h('p', { class: 'sub', text: "À poser à l'entrée. Vos invités scannent le code avec l'app Zola pour entrer dans la soirée." }),
        h('div', { class: 'btn-row' },
          h('button', { class: 'btn sm', type: 'button', onclick: downloadPoster }, "Télécharger l'affiche"),
          h('button', { class: 'btn ghost sm', type: 'button', onclick: downloadQr }, 'QR seul')))));
}

async function loadEvents() {
  const box = $('events-list');
  box.replaceChildren(h('p', { class: 'empty', text: 'Chargement…' }));
  try {
    const events = await rpc('partner_events');
    if (!events.length) {
      box.replaceChildren(h('div', { class: 'box' },
        h('h2', { text: 'Aucune soirée pour le moment' }),
        h('p', { class: 'sub', text: "Demandez votre première soirée : l'équipe la crée et elle apparaît ici avec son affiche." }),
        h('button', { class: 'btn', type: 'button', onclick: () => tab('request') }, 'Demander une soirée')));
      return;
    }
    box.replaceChildren(h('div', { class: 'box' }, ...events.map(eventCard)));
  } catch (err) {
    box.replaceChildren(h('p', { class: 'msg err', text: rpcError(err) }));
  }
}

const REQ_STATUS = {
  pending: 'En attente', created: 'Soirée créée', declined: 'Refusée', cancelled: 'Annulée',
};

async function loadRequests() {
  const box = $('requests-list');
  $('price-label').textContent = `Prix d'entrée en ${partner?.country === 'CG' ? 'XAF' : 'CDF'}`;
  try {
    const list = await rpc('partner_requests');
    if (!list.length) { box.replaceChildren(h('p', { class: 'empty', text: 'Aucune demande pour le moment.' })); return; }
    box.replaceChildren(...list.map((r) => h('div', { class: 'req' },
      h('div', { class: 't' },
        h('b', { text: r.name }),
        h('small', { text: `${fmtDate(r.starts_at)}${r.price > 0 ? ` · ${num(r.price)} ${r.currency}` : ' · entrée libre'}${r.expected_guests ? ` · ${num(r.expected_guests)} personnes` : ''}` }),
        r.admin_note ? h('div', { class: 'admin-note', text: `Réponse de l'équipe : ${r.admin_note}` }) : null),
      h('span', { class: `status ${r.status}`, text: REQ_STATUS[r.status] || r.status }),
      r.status === 'pending'
        ? h('button', {
            class: 'link', type: 'button',
            onclick: async () => {
              if (!confirm('Annuler cette demande ?')) return;
              try { await rpc('partner_cancel_request', { p_id: r.id }); } catch { /* déjà traitée */ }
              loadRequests();
            },
          }, 'Annuler')
        : null)));
  } catch (err) {
    box.replaceChildren(h('p', { class: 'msg err', text: rpcError(err) }));
  }
}

$('f-request').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const name = val(form, 'name');
  const starts = val(form, 'starts_at');
  const ends = val(form, 'ends_at');
  const price = parseInt(val(form, 'price') || '0', 10);
  const guests = parseInt(val(form, 'expected_guests'), 10);
  if (name.length < 2) return say(form, 'Donnez un nom à la soirée.', 'err');
  if (!starts) return say(form, 'Indiquez la date et l’heure de début.', 'err');
  const startsAt = new Date(starts);
  if (startsAt < new Date()) return say(form, 'La date de début est déjà passée.', 'err');
  const endsAt = ends ? new Date(ends) : null;
  if (endsAt && endsAt <= startsAt) return say(form, 'La fin doit être après le début.', 'err');
  if (!Number.isFinite(price) || price < 0) return say(form, 'Prix invalide (0 = entrée libre).', 'err');

  busy(form, true);
  try {
    await rpc('partner_request_event', {
      p_name: name, p_starts_at: startsAt.toISOString(), p_ends_at: endsAt ? endsAt.toISOString() : null,
      p_expected_guests: Number.isFinite(guests) && guests > 0 ? guests : null,
      p_price: price, p_currency: partner?.country === 'CG' ? 'XAF' : 'CDF',
      p_notes: val(form, 'notes') || null,
    });
    form.reset();
    say(form, 'Demande envoyée. L’équipe Zola revient vers vous sous 48 h ouvrées.', 'ok');
    loadRequests();
  } catch (err) {
    say(form, rpcError(err), 'err');
  }
  busy(form, false);
});

// ---------------------------------------------------------------------------
// Aiguillage
// ---------------------------------------------------------------------------

function setHeader(session) {
  const email = session?.user?.email || '';
  $('who').textContent = email;
  $('who').classList.toggle('hidden', !session);
  $('btn-logout').classList.toggle('hidden', !session);
  $('nav-home').classList.toggle('hidden', !!session);
}

async function route() {
  const { data: { session } } = await supabase.auth.getSession();
  setHeader(session);

  if (recovering && session) { show('view-recovery'); return; }

  if (!session) {
    $('hero-title').textContent = 'Devenir partenaire Zola';
    show('view-auth');
    authForm(location.hash === '#connexion' ? 'f-login' : 'f-signup');
    return;
  }

  try {
    partner = await rpc('partner_me');
  } catch {
    show('view-loading');
    $('view-loading').textContent = 'Chargement impossible. Rechargez la page dans un instant.';
    return;
  }

  if (!partner) {
    $('hero-title').textContent = 'Votre dossier partenaire';
    fillApply(null, 'new');
    show('view-apply');
    return;
  }

  $('hero-title').textContent = partner.venue_name;
  $('hero-sub').textContent = {
    pending: 'Votre dossier est en cours d’examen par l’équipe Zola.',
    rejected: 'Votre dossier est à corriger avant validation.',
    suspended: 'Votre partenariat est suspendu.',
  }[partner.status] || 'Vos soirées Zola, leurs affiches et leurs chiffres.';
  if (partner.status === 'pending') {
    $('pending-summary').replaceChildren(summary(partner));
    show('view-pending');
  } else if (partner.status === 'rejected') {
    fillApply(partner, 'rejected');
    show('view-apply');
  } else if (partner.status === 'suspended') {
    $('suspended-note').textContent = partner.review_note || '';
    show('view-suspended');
  } else {
    show('view-space');
    tab('events');
  }
}

// Lien « mot de passe oublié » : Supabase ouvre la session de récupération
// depuis l'adresse et prévient par cet événement.
supabase.auth.onAuthStateChange((event) => {
  if (event === 'PASSWORD_RECOVERY') {
    recovering = true;
    show('view-recovery');
  }
});

// Le lien de confirmation d'inscription ou de récupération arrive avec les
// jetons dans l'adresse : on laisse le client les lire avant d'aiguiller.
const fromLink = /type=(recovery|signup)/.test(location.hash) || location.search.includes('code=');
if (/type=recovery/.test(location.hash)) recovering = true;
if (fromLink) setTimeout(route, 300); else route();
