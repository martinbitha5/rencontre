// Backoffice Zola : e-mails groupés (migration 126, fonction admin-mailing).
// On choisit qui le reçoit, on écrit, on regarde l'aperçu, on s'envoie un
// test, puis on envoie. L'envoi avance par petits lots : page fermée en cours
// de route, le bouton « Reprendre » finit sans rien envoyer deux fois.
import { useState } from 'react';
import { h, rpc, ask, toast, errText, fmtFull, num, empty, go, state, supabase, isAdminPlus, isPreview } from './core.jsx';
import { mailingMessage } from '../../../../supabase/functions/_shared/mailing.ts';

// Finitions des Mails groupés, aux couleurs de Zola, posées PAR-DESSUS
// admin-css/mail.css. Injecté une seule fois, scopé à .zx-mailing. Sur grand
// écran, l'aperçu reste visible pendant qu'on écrit le message (collé en
// haut) ; les deux colonnes ne débordent jamais.
const STYLE_ID = 'zola-mailing-style';
const CSS = `
.zx-mailing .ml { align-items: start; }
.zx-mailing .ml-form, .zx-mailing .ml-preview { min-width: 0; }
@media (min-width: 1101px) {
  .zx-mailing .ml-preview {
    position: sticky; top: calc(var(--topbar-h, 58px) + 14px);
    max-height: calc(100vh - var(--topbar-h, 58px) - 28px);
    display: flex; flex-direction: column;
  }
  .zx-mailing .ml-preview iframe { flex: 1 1 auto; height: auto; min-height: 520px; }
}
`;

function ensureStyle() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ID)) return;
  const el = document.createElement('style');
  el.id = STYLE_ID;
  el.textContent = CSS;
  document.head.append(el);
}

const AUDIENCES = [
  [3, 'Inactifs depuis 3 jours ou plus'],
  [7, 'Inactifs depuis 7 jours ou plus'],
  [14, 'Inactifs depuis 14 jours ou plus'],
  [30, 'Inactifs depuis 30 jours ou plus'],
  [0, 'Tous les inscrits'],
];
const IMAGES = [['retour', 'Un profil qui attend'], ['accueil', 'Deux profils et un cœur'], ['aucune', 'Sans dessin']];
const COME_BACK = {
  subject: '{prénom}, tu nous manques ❤️',
  title: 'Tu nous manques, {prénom} !',
  body: 'Ça fait quelques jours qu’on ne te voit plus sur Zola.\n\nPendant ce temps, de nouvelles personnes se sont inscrites. L’une d’elles a peut-être envie de te rencontrer.\n\nReviens jeter un œil, ça prend une minute.',
  button: 'Revenir sur Zola',
  image: 'retour',
};
const audienceLabel = (days) => (AUDIENCES.find(([d]) => d === days) || [0, `Inactifs depuis ${days} jours ou plus`])[1];
const people = (n) => `${num(n)} personne${n > 1 ? 's' : ''}`;

async function call(payload) {
  if (isPreview()) return { ok: true, to: 'equipe@zola-rdc.com', pending: 0 };
  const { data, error } = await supabase.functions.invoke('admin-mailing', { body: payload });
  if (data?.ok) return data;
  const code = data?.error || (await error?.context?.json?.().catch(() => null))?.error;
  throw new Error({
    forbidden: 'Réservé aux administrateurs.',
    incomplete: 'Il manque un texte.',
    send_failed: 'Le service d’envoi a refusé le message.',
  }[code] || 'Réessaie dans un instant.');
}

async function deliver(id, onProgress) {
  for (;;) {
    const r = await call({ action: 'send', id });
    onProgress(r.pending);
    if (r.stopped) {
      toast(`Limite d’envoi du jour atteinte. Il reste ${people(r.pending)} : reprends demain.`, true);
      return;
    }
    if (!r.pending) { toast('Envoi terminé.'); return; }
  }
}

function Composer({ counts }) {
  const [m, setM] = useState(() => state.mailingDraft || COME_BACK);
  const [days, setDays] = useState(3);
  const [key] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState('');
  const put = (k) => (e) => { const next = { ...m, [k]: e.target.value }; state.mailingDraft = next; setM(next); };
  const count = counts[days] || 0;
  const complete = ['subject', 'title', 'body', 'button'].every((k) => m[k].trim());
  const shown = mailingMessage(m, { name: 'Grâce', token: '' }, '/img/mail');

  const test = async () => {
    setBusy('Envoi du test…');
    try { toast(`Test envoyé à ${(await call({ action: 'test', mailing: m })).to}.`); }
    catch (e) { toast(`Envoi impossible. ${e.message}`, true); }
    setBusy('');
  };
  const send = async () => {
    const ok = await ask({
      title: `Envoyer à ${people(count)}`,
      text: `« ${m.subject} ». ${audienceLabel(days)}. Un e-mail parti ne se rattrape pas : envoie-toi d’abord un test.`,
      confirmLabel: 'Envoyer',
    });
    if (!ok) return;
    setBusy('Envoi en cours…');
    try {
      const { id } = await rpc('admin_create_mailing', {
        p_key: key, p_days: days, p_subject: m.subject, p_title: m.title, p_body: m.body, p_button: m.button, p_image: m.image,
      });
      state.mailingDraft = null;
      await deliver(id, (left) => setBusy(`Envoi en cours, reste ${num(left)}…`));
    } catch (e) {
      const text = errText(e);
      toast(text.startsWith('Action impossible') ? `Envoi interrompu. ${e.message}` : text, true);
    }
    go('mailing');
  };

  const field = (label, k, max) => [h('label', { class: 'field' }, label),
    h('input', { type: 'text', value: m[k], onChange: put(k), maxlength: max, 'aria-label': label })];
  return h('div', { class: 'ml' },
    h('div', { class: 'card ml-form' },
      h('label', { class: 'field' }, 'Qui le reçoit'),
      h('select', { value: String(days), onChange: (e) => setDays(Number(e.target.value)), 'aria-label': 'Qui le reçoit' },
        ...AUDIENCES.map(([d, label]) => h('option', { value: String(d) }, `${label} (${num(counts[d] || 0)})`))),
      h('p', { class: 'hint ml-note', text: days
        ? 'Sans les comptes en pause, bannis ou désabonnés, ni ceux qui ont reçu un mail groupé cette semaine.'
        : 'Sans les comptes en pause, bannis ou désabonnés.' }),
      ...field('Objet', 'subject', 150),
      ...field('Titre', 'title', 150),
      h('label', { class: 'field' }, 'Message'),
      h('textarea', { rows: 9, value: m.body, onChange: put('body'), maxlength: 5000, 'aria-label': 'Message' }),
      h('p', { class: 'hint ml-note', text: '{prénom} est remplacé par le prénom de chaque personne. Laisse une ligne vide entre deux paragraphes.' }),
      ...field('Texte du bouton (il ouvre l’app)', 'button', 40),
      h('label', { class: 'field' }, 'Dessin'),
      h('select', { value: m.image, onChange: put('image'), 'aria-label': 'Dessin' }, ...IMAGES.map(([v, label]) => h('option', { value: v }, label))),
      h('div', { class: 'btn-row ml-foot' },
        h('button', { class: 'btn ghost', disabled: !!busy || !complete, onclick: test }, 'M’envoyer un test'),
        h('button', { class: 'btn', disabled: !!busy || !complete || !count, onclick: send }, busy || `Envoyer à ${people(count)}`))),
    h('div', { class: 'ml-preview' },
      h('div', { class: 'ml-subject' }, h('span', { class: 'hint', text: 'Objet' }), h('b', { text: shown.subject })),
      h('iframe', { title: 'Aperçu du mail', srcDoc: shown.html, sandbox: '' })));
}

function Resume({ m }) {
  const [busy, setBusy] = useState('');
  return h('button', {
    class: 'btn sm', disabled: !!busy,
    onclick: async () => {
      setBusy('Envoi…');
      try { await deliver(m.id, (left) => setBusy(`Reste ${num(left)}…`)); } catch (e) { toast(`Envoi interrompu. ${e.message}`, true); }
      go('mailing');
    },
  }, busy || `Reprendre (${num(m.pending)})`);
}

export async function pageMailing(root) {
  if (!isAdminPlus()) { root.append(h('p', { class: 'hint', text: 'Réservé aux administrateurs.' })); return; }
  ensureStyle();
  const [counts, items] = await Promise.all([rpc('admin_mailing_counts'), rpc('admin_list_mailings')]);
  const rows = (items || []).map((m) => h('tr', {},
    h('td', { 'data-l': 'Envoyé le', class: 'hint tm-when', text: fmtFull(m.created_at) }),
    h('td', { 'data-l': 'Objet' }, h('b', { text: m.subject })),
    h('td', { 'data-l': 'À', text: audienceLabel(m.inactive_days) }),
    h('td', { 'data-l': 'Envoyés', text: `${num(m.sent)} sur ${num(m.total)}${m.failed ? `, ${num(m.failed)} en échec` : ''}` }),
    h('td', { 'data-l': 'Revenus dans l’app', text: num(m.returned) }),
    h('td', { class: 'num' }, m.pending ? h(Resume, { m }) : '')));
  root.append(h('div', { class: 'zx-mailing' },
    h(Composer, { counts }),
    h('h2', { class: 'ml-h', text: 'Mails déjà envoyés' }),
    rows.length
      ? h('div', { class: 'table-wrap' }, h('table', {},
          h('thead', {}, h('tr', {}, ...['Envoyé le', 'Objet', 'À', 'Envoyés', 'Revenus dans l’app', ''].map((t) => h('th', {}, t)))),
          h('tbody', {}, ...rows)))
      : h('div', { class: 'card' }, empty('Aucun mail groupé pour le moment.'))));
}
