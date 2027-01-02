// Backoffice Zola : courrier, une messagerie comme un client mail
// (migrations 057, 062, 081, 086, 121).
// Trois colonnes sur grand écran : les dossiers, la liste, le message ouvert.
// Sur téléphone : les dossiers en pastilles, la liste, et le message en plein
// écran avec un retour. Les non lus sont en gras ; ouvrir un message le marque
// lu. On répond sans quitter le backoffice : la réponse part de
// support@zola-rdc.com par Brevo (fonction admin-mail-reply), dans le même
// fil chez le destinataire, et reste visible sous le message.
// « Nouveau message » écrit à n'importe quelle adresse ; la réponse arrive ici,
// rattachée au même échange. La liste se relit seule toutes les 30 secondes.
import { useEffect, useRef, useState } from 'react';
import {
  h, rpc, ask, toast, errText, fmtFull, num, go, state, supabase, isAdminPlus, isPreview,
} from './core.jsx';
import { paintMailCount } from './counts.jsx';
import { applyLocalSearch } from './search.jsx';

// Finitions de la zone Courrier, aux couleurs de Zola, posées PAR-DESSUS
// admin-css/mail.css (qui tient la mise en page trois colonnes et le
// responsive). Injecté une seule fois, scopé à .zx-mail : la sélection d'un
// dossier et d'un message reprend le rose doux de l'arbre, les pastilles
// d'initiales sont teintées marque. Aucune règle de structure n'est refaite.
const STYLE_ID = 'zola-mail-style';
const CSS = `
.zx-mail .mx-avatar { background: var(--accent-soft); color: var(--accent-hover); }
.zx-mail .mx-avatar.alert { background: var(--danger-soft); color: var(--danger); }
.zx-mail .mx-folder.on { background: var(--accent-soft); color: var(--accent-hover); }
.zx-mail .mx-folder.on .mx-folder-count { color: var(--accent-hover); }
.zx-mail .mx-item.on:not(.urgent) { background: var(--accent-soft); box-shadow: inset 3px 0 0 var(--accent); }
.zx-mail .mx-list-head h2 { letter-spacing: -.01em; }
/* Garde-fous responsive : rien ne déborde, le contenu peut se réduire. */
.zx-mail .mx-item-main, .zx-mail .mx-meta-text, .zx-mail .mx-reader { min-width: 0; }
.zx-mail .mx-toolbar-actions { min-width: 0; }
`;

function ensureStyle() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ID)) return;
  const el = document.createElement('style');
  el.id = STYLE_ID;
  el.textContent = CSS;
  document.head.append(el);
}

const MAIL_CATEGORY = {
  securite: ['Sécurité des enfants', 'red'],
  partenaires: ['Partenariat', 'orange'],
  contact: ['Contact', 'blue'],
  support: ['Support', 'grey'],
  waitlist_reply: ["Réponse liste d'attente", 'green'],
  other: ['Autre', 'grey'],
};

const MAIL_FOLDERS = [
  { key: 'inbox', label: 'À traiter', test: (m) => m.status === 'new' },
  { key: 'unread', label: 'Non lus', test: (m) => !m.read_at },
  { key: 'all', label: 'Tous les messages', test: () => true },
  { key: 'sent', label: 'Envoyés', test: () => false },
  { sep: 'Par sujet' },
  { key: 'securite', label: 'Sécurité des enfants', test: (m) => m.category === 'securite' },
  { key: 'partenaires', label: 'Partenariats', test: (m) => m.category === 'partenaires' },
  { key: 'contact', label: 'Contact', test: (m) => m.category === 'contact' },
  { key: 'support', label: 'Support', test: (m) => m.category === 'support' },
  { key: 'waitlist_reply', label: "Liste d'attente", test: (m) => m.category === 'waitlist_reply' },
  { key: 'site', label: 'Formulaire du site', test: (m) => m.source === 'site' },
  { key: 'app', label: "Depuis l'application", test: (m) => m.source === 'app' },
  { sep: 'Archives' },
  { key: 'done', label: 'Traités', test: (m) => m.status !== 'new' },
  // La corbeille (migration 086) : on y restaure ou on supprime pour de bon.
  { key: 'trash', label: 'Corbeille', test: (m) => !!m.deleted_at },
];

// Chaque adresse ouvre le bon client mail, avec la réponse déjà adressée.
function mailReplyHref(m) {
  const subject = /^re:/i.test(m.subject || '') ? m.subject : `Re: ${m.subject || ''}`;
  return `mailto:${encodeURIComponent(m.from_address || '')}?subject=${encodeURIComponent(subject)}`;
}

const mailSender = (m) => m.from_name || m.from_address || 'Expéditeur inconnu';
const mailInitials = (m) => {
  const base = (m.from_name || m.from_address || '?').replace(/[<>"]/g, '').trim();
  const parts = base.split(/[\s._@-]+/).filter(Boolean);
  return ((parts[0]?.[0] || '?') + (parts[1]?.[0] || '')).toUpperCase();
};
const replySubject = (s) => (/^re\s*:/i.test(s || '') ? s : `Re: ${s || '(sans objet)'}`);

// Heure si c'est aujourd'hui, « hier », sinon la date courte.
function mailWhen(v) {
  if (!v) return '';
  const d = new Date(v);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' }).format(d);
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return 'hier';
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) }).format(d);
}

// Pastille d'initiales neutre ; seule la sécurité des enfants passe en rouge.
function mailAvatar(m, big) {
  return h('div', { class: `mx-avatar${big ? ' lg' : ''}${m.category === 'securite' ? ' alert' : ''}`, text: mailInitials(m) });
}

const REFRESH_MS = 30_000;
const isAddress = (v) => /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/.test(v || '');

async function sendFromSupport(payload) {
  if (isPreview()) return;
  const { data, error } = await supabase.functions.invoke('admin-mail-reply', { body: payload });
  if (data?.ok) return;
  // En erreur, le code est dans le corps de la réponse.
  const code = data?.error || (await error?.context?.json?.().catch(() => null))?.error;
  throw new Error({
    forbidden: 'Réservé aux administrateurs.',
    invalid_address: 'L’adresse n’est pas valide.',
    no_reply_address: 'L’adresse n’est pas valide.',
    send_failed: 'Le service d’envoi a refusé le message.',
  }[code] || 'Réessaie dans un instant.');
}

// Les autres messages du même échange, dans l'ordre.
function threadList(thread, selfKey) {
  const others = (thread || []).filter((t) => t.key !== selfKey);
  if (!others.length) return null;
  return h('div', {},
    h('div', { class: 'mx-thread-title', text: 'Le reste de l’échange' }),
    ...others.map((t) => h('div', { class: `mx-reply${t.dir === 'in' ? ' in' : ''}` },
      h('div', { class: 'mx-reply-head' },
        h('b', { text: t.dir === 'in' ? `Reçu de ${t.address}` : `Envoyé à ${t.address}` }),
        h('span', { class: 'hint', text: ` ${fmtFull(t.at)}${t.sent_by_email ? ` par ${t.sent_by_email}` : ''}` })),
      h('div', { class: 'hint', text: `Objet « ${t.subject || '(sans objet)'} »` }),
      h('div', { class: 'mx-body', text: t.body || '(sans texte)' }))));
}

// Écrire à un membre depuis sa fiche.
export function composeMail(to, name) {
  state.mailCompose = { to, name: name || '' };
  go('mail');
}

const FORM_FIELDS = { phone: 'Téléphone', topic: 'Sujet choisi' };

// Corbeille : on y envoie, on en sort, on la vide. Supprimer pour de bon
// demande toujours une confirmation et n'est pas réversible.
async function trash(ids, deleted) {
  try {
    await rpc('admin_trash_inbound_mail', { p_ids: ids, p_deleted: deleted });
    toast(deleted
      ? (ids.length > 1 ? `${ids.length} messages mis à la corbeille.` : 'Message mis à la corbeille.')
      : 'Message restauré.');
    state.mailOpen = null;
    paintMailCount();
    go('mail');
  } catch (e) { toast(errText(e), true); }
}
async function purge(ids) {
  const ok = await ask({
    title: ids.length > 1 ? 'Vider la corbeille' : 'Supprimer pour de bon',
    text: ids.length > 1
      ? `Les ${ids.length} messages de la corbeille et leurs réponses seront effacés. Ce n’est pas réversible.`
      : 'Ce message et ses réponses seront effacés. Ce n’est pas réversible.',
    confirmLabel: 'Supprimer',
    danger: true,
  });
  if (!ok) return;
  try {
    const n = await rpc('admin_purge_inbound_mail', { p_ids: ids });
    toast(n > 1 ? `${n} messages supprimés.` : 'Message supprimé.');
    state.mailOpen = null;
    go('mail');
  } catch (e) { toast(errText(e), true); }
}

const READER_EMPTY = '<svg viewBox="0 0 24 24" width="44" height="44" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>';
const BACK_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 18l-6-6 6-6"/></svg>';

function Reader({ m, onBack }) {
  const cat = MAIL_CATEGORY[m.category] || MAIL_CATEGORY.other;
  const isNew = m.status === 'new';
  const composer = useRef(null);
  const subject = useRef(null);
  const body = useRef(null);
  const keepOpen = useRef(null);
  const [sending, setSending] = useState(false);
  const canReply = isAddress(m.from_address);

  const act = async (fn, ok) => {
    try { await fn(); toast(ok); go('mail'); } catch (e) { toast(errText(e), true); }
  };
  const markDone = async () => {
    const v = await ask({
      title: 'Marquer comme traité',
      text: `« ${m.subject || '(sans objet)'} » de ${mailSender(m)}. Une note courte aide à retrouver ce qui a été fait.`,
      confirmLabel: 'Traité',
      fields: [{ name: 'note', label: 'Note (facultative)', type: 'text', placeholder: 'Ex. Rappelé par téléphone' }],
    });
    if (!v) return;
    act(() => rpc('admin_handle_inbound_mail', { p_id: m.id, p_handled: true, p_note: v.note || null }), 'Message marqué comme traité.');
  };

  const send = async () => {
    const text = body.current.value.trim();
    if (text.length < 2) { toast('La réponse est vide.', true); return; }
    setSending(true);
    try {
      await sendFromSupport({ mailId: m.id, subject: subject.current.value.trim(), body: text, markHandled: !keepOpen.current.checked });
      toast(`Réponse envoyée à ${m.from_address}.`);
      go('mail');
    } catch (e) {
      toast(`Envoi impossible. ${e.message}`, true);
      setSending(false);
    }
  };

  const toolbar = h('div', { class: 'mx-toolbar' },
    h('button', { class: 'mx-back', onclick: onBack, 'aria-label': 'Retour à la liste' }, h('span', { svg: BACK_ICON })),
    h('div', { class: 'mx-toolbar-actions' },
      h('button', {
        class: 'btn sm',
        onclick: () => { composer.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); body.current?.focus(); },
      }, 'Répondre'),
      isNew
        ? h('button', { class: 'btn ghost sm', onclick: markDone }, 'Marquer traité')
        : h('button', { class: 'btn ghost sm', onclick: () => act(() => rpc('admin_handle_inbound_mail', { p_id: m.id, p_handled: false, p_note: null }), 'Message remis à traiter.') }, 'Remettre à traiter'),
      h('button', { class: 'btn ghost sm', onclick: () => act(() => rpc('admin_mark_inbound_mail_unread', { p_id: m.id }), 'Marqué non lu.') }, 'Non lu'),
      h('button', {
        class: 'btn ghost sm',
        onclick: async () => {
          try { await navigator.clipboard.writeText(m.from_address || ''); toast('Adresse copiée.'); }
          catch { toast('Copie impossible dans ce navigateur.', true); }
        },
      }, 'Copier l’adresse'),
      ...(m.deleted_at
        ? [
            h('button', { class: 'btn ghost sm', onclick: () => trash([m.id], false) }, 'Restaurer'),
            h('button', { class: 'btn ghost sm danger', onclick: () => purge([m.id]) }, 'Supprimer pour de bon'),
          ]
        : [h('button', { class: 'btn ghost sm danger', onclick: () => trash([m.id], true), title: 'Mettre à la corbeille' }, 'Supprimer')])));

  const meta = h('div', { class: 'mx-meta' },
    mailAvatar(m, true),
    h('div', { class: 'mx-meta-text' },
      h('div', { class: 'mx-meta-from' }, h('b', { text: mailSender(m) }),
        m.from_name ? h('span', { class: 'hint', text: ` <${m.from_address}>` }) : null),
      h('div', { class: 'hint', text: `À ${(m.to_addresses || []).join(', ') || m.mailbox || 'support@zola-rdc.com'}${m.source === 'site' ? ', via le formulaire du site' : m.source === 'app' ? ", depuis l'application" : ''}` }),
      h('div', { class: 'hint', text: fmtFull(m.received_at) })));

  const form = m.form
    ? h('dl', { class: 'kv mx-form' },
        ...Object.entries(FORM_FIELDS).flatMap(([k, label]) => (m.form[k] ? [h('dt', { text: label }), h('dd', { text: m.form[k] })] : [])),
        ...(m.form.details && typeof m.form.details === 'object'
          ? Object.entries(m.form.details).flatMap(([k, v]) => (v ? [h('dt', { text: k }), h('dd', { text: String(v) })] : []))
          : []))
    : null;

  const status = m.deleted_at
    ? h('div', { class: 'mx-banner' },
        h('b', { text: 'Dans la corbeille' }),
        h('span', { text: ` depuis le ${fmtFull(m.deleted_at)}. Restaure-le pour le remettre dans les dossiers.` }))
    : !isNew
      ? h('div', { class: 'mx-banner ok' },
          h('b', { text: 'Traité' }),
          h('span', { text: ` ${m.handled_at ? `le ${fmtFull(m.handled_at)}` : ''}${m.handled_by_email ? ` par ${m.handled_by_email}` : ''}${m.note ? `. ${m.note}` : ''}` }))
      : m.category === 'securite'
        ? h('div', { class: 'mx-banner alert' }, h('b', { text: 'Sécurité des enfants.' }), h('span', { text: ' À traiter en priorité, chaque action reste dans l’historique.' }))
        : null;

  const composerEl = h('div', { class: 'mx-composer', ref: composer },
    h('div', { class: 'mx-composer-head' },
      h('b', { text: 'Répondre' }),
      h('span', { class: 'hint', text: `De support@zola-rdc.com à ${m.from_address || '—'}` })),
    canReply
      ? h('div', {},
          h('label', { class: 'field' }, 'Objet'),
          h('input', { ref: subject, type: 'text', value: replySubject(m.subject), maxlength: '300' }),
          h('label', { class: 'field', style: { marginTop: '10px' } }, 'Message'),
          h('textarea', { ref: body, rows: '7', placeholder: `Écris ta réponse à ${mailSender(m)}…` }),
          h('div', { class: 'mx-composer-foot' },
            h('label', { class: 'mx-check' }, h('input', { ref: keepOpen, type: 'checkbox' }), h('span', { text: 'Laisser à traiter après l’envoi' })),
            h('div', { class: 'btn-row' },
              h('a', { class: 'btn ghost sm', href: mailReplyHref(m) }, 'Ouvrir dans ma messagerie'),
              h('button', { class: 'btn', disabled: sending, onclick: send }, sending ? 'Envoi…' : 'Envoyer'))))
      : h('p', { class: 'hint', text: 'Pas d’adresse valide pour répondre à ce message.' }));

  return h('section', { class: 'mx-reader' },
    toolbar,
    h('div', { class: 'mx-reader-scroll' },
      h('div', { class: 'mx-subject' },
        h('h1', { text: m.subject || '(sans objet)' }),
        h('div', { class: 'mx-item-tags' },
          h('span', { class: `mx-tag ${cat[1]}`, text: cat[0] }),
          isNew ? h('span', { class: `mx-tag ${m.category === 'securite' ? 'red' : 'orange'}`, text: 'À traiter' }) : h('span', { class: 'mx-tag ok', text: 'Traité' }))),
      status,
      meta,
      form,
      h('div', { class: 'mx-body', text: m.body || '(Ce message n’a pas de texte. Ouvre la boîte support@zola-rdc.com pour le voir en entier.)' }),
      m.truncated
        ? h('div', { class: 'hint', style: { marginTop: '10px' }, text: 'Début du message seulement. Le texte entier est dans la boîte support@zola-rdc.com.' })
        : null,
      (m.attachments || []).length
        ? h('div', { class: 'hint', style: { marginTop: '10px' }, text: `${m.attachments.length} pièce(s) jointe(s), à consulter dans la boîte mail.` })
        : null,
      threadList(m.thread, `m${m.id}`),
      composerEl));
}

const backButton = (onBack) => h('button', { class: 'mx-back', onclick: onBack, 'aria-label': 'Retour à la liste' }, h('span', { svg: BACK_ICON }));

// Un message écrit depuis le backoffice, et ce qu'il a reçu en réponse.
function SentReader({ m, onBack }) {
  return h('section', { class: 'mx-reader' },
    h('div', { class: 'mx-toolbar' }, backButton(onBack),
      h('div', { class: 'mx-toolbar-actions' },
        isAdminPlus() ? h('button', { class: 'btn sm', onclick: () => composeMail(m.to_address, m.to_name) }, 'Écrire de nouveau') : null)),
    h('div', { class: 'mx-reader-scroll' },
      h('div', { class: 'mx-subject' }, h('h1', { text: m.subject })),
      h('div', { class: 'mx-meta' },
        mailAvatar({ from_name: m.to_name, from_address: m.to_address }, true),
        h('div', { class: 'mx-meta-text' },
          h('div', { class: 'mx-meta-from' }, h('b', { text: `À ${m.to_name || m.to_address}` }),
            m.to_name ? h('span', { class: 'hint', text: ` <${m.to_address}>` }) : null),
          h('div', { class: 'hint', text: `De support@zola-rdc.com${m.sent_by_email ? `, par ${m.sent_by_email}` : ''}` }),
          h('div', { class: 'hint', text: fmtFull(m.created_at) }))),
      h('div', { class: 'mx-body', text: m.body }),
      threadList(m.thread, `o${m.id}`)));
}

function Compose({ draft, onClose }) {
  const to = useRef(null);
  const name = useRef(null);
  const subject = useRef(null);
  const body = useRef(null);
  const [sending, setSending] = useState(false);
  useEffect(() => { (draft.to ? subject : to).current?.focus(); }, []);

  const send = async () => {
    const mail = {
      to: to.current.value.trim(), name: name.current.value.trim(),
      subject: subject.current.value.trim(), body: body.current.value.trim(),
    };
    if (!isAddress(mail.to)) { toast('L’adresse n’est pas valide.', true); return; }
    if (!mail.subject) { toast('Il manque l’objet.', true); return; }
    if (mail.body.length < 2) { toast('Le message est vide.', true); return; }
    setSending(true);
    try {
      await sendFromSupport(mail);
      toast(`Message envoyé à ${mail.to}.`);
      state.mailFolder = 'sent';
      go('mail');
    } catch (e) {
      toast(`Envoi impossible. ${e.message}`, true);
      setSending(false);
    }
  };

  const field = (label, ref, props) => [h('label', { class: 'field' }, label), h('input', { ref, type: 'text', ...props })];
  return h('section', { class: 'mx-reader' },
    h('div', { class: 'mx-toolbar' }, backButton(onClose),
      h('div', { class: 'mx-toolbar-actions' }, h('button', { class: 'btn ghost sm', onclick: onClose }, 'Annuler'))),
    h('div', { class: 'mx-reader-scroll' },
      h('div', { class: 'mx-subject' }, h('h1', { text: 'Nouveau message' })),
      h('div', { class: 'mx-composer mx-compose' },
        ...field('À', to, { type: 'email', value: draft.to || '', placeholder: 'nom@exemple.com', maxlength: '254' }),
        ...field('Nom (facultatif)', name, { value: draft.name || '', maxlength: '100' }),
        ...field('Objet', subject, { maxlength: '300' }),
        h('label', { class: 'field' }, 'Message'),
        h('textarea', { ref: body, rows: '10', maxlength: '20000' }),
        h('div', { class: 'mx-composer-foot' },
          h('span', { class: 'hint', text: 'Part de support@zola-rdc.com. Le logo et la signature Zola sont ajoutés.' }),
          h('button', { class: 'btn', disabled: sending, onclick: send }, sending ? 'Envoi…' : 'Envoyer')))));
}

function Mail({ initial, initialSent }) {
  const [all, setAll] = useState(initial);
  const [sent, setSent] = useState(initialSent);
  const [draft, setDraft] = useState(() => { const d = state.mailCompose; state.mailCompose = null; return d || null; });
  // Hors corbeille, chaque dossier ne voit que les messages non supprimés.
  const live = all.filter((m) => !m.deleted_at);
  const pool = (f) => (f.key === 'trash' ? all : live);
  const folder = MAIL_FOLDERS.find((f) => f.key === state.mailFolder) || MAIL_FOLDERS[0];
  state.mailFolder = folder.key;
  const inSent = folder.key === 'sent';
  const list = pool(folder).filter(folder.test);

  const [openId, setOpenId] = useState(() => (state.mailOpen && list.some((m) => m.id === state.mailOpen) ? state.mailOpen : null));
  const [reader, setReader] = useState(null); // null | 'loading' | {error} | message
  const [reading, setReading] = useState(!!openId || !!draft);
  const [openSent, setOpenSent] = useState(null);
  const openSeq = useRef(0);
  const known = useRef(new Set(initial.map((m) => m.id)));
  const [, setTick] = useState(0);
  // La recherche de l'en-tête filtre aussi la liste après chaque rendu.
  useEffect(() => { applyLocalSearch(); });

  // Nouveaux messages sans recharger la page : la lecture et le brouillon en
  // cours ne bougent pas.
  useEffect(() => {
    const timer = setInterval(async () => {
      if (document.hidden) return;
      try {
        const [inbox, out] = await loadMail();
        const fresh = inbox.filter((m) => !known.current.has(m.id));
        for (const m of fresh) known.current.add(m.id);
        if (fresh.length) {
          toast(fresh.length > 1 ? `${fresh.length} nouveaux messages.` : `Nouveau message de ${mailSender(fresh[0])}.`);
          paintMailCount();
        }
        setAll(inbox);
        setSent(out);
      } catch { /* on réessaie au prochain tour */ }
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, []);

  // Un seul message ouvert à la fois : une réponse lente ne remplace pas le
  // message ouvert depuis.
  async function show(load) {
    const seq = ++openSeq.current;
    setDraft(null);
    setReading(true);
    setReader('loading');
    let next;
    try { next = await load(); } catch (e) { next = { error: errText(e) }; }
    if (seq === openSeq.current) setReader(next);
  }
  function openMail(id) {
    setOpenId(id);
    setOpenSent(null);
    state.mailOpen = id;
    return show(async () => {
      const m = await rpc('admin_get_inbound_mail', { p_id: id });
      const item = all.find((x) => x.id === id);
      m.deleted_at = item?.deleted_at || null;
      if (item && !item.read_at) { item.read_at = new Date().toISOString(); paintMailCount(); setTick((t) => t + 1); }
      return m;
    });
  }
  function openSentMail(s) {
    setOpenSent(s.key);
    // Une réponse s'ouvre avec le message auquel elle répond.
    return show(async () => (s.outbound_id
      ? { ...(await rpc('admin_get_sent_mail', { p_id: s.outbound_id })), isSent: true }
      : rpc('admin_get_inbound_mail', { p_id: s.mail_id })));
  }
  useEffect(() => { if (openId && !draft) openMail(openId); }, []);

  const folders = h('nav', { class: 'mx-folders', 'aria-label': 'Dossiers' },
    ...MAIL_FOLDERS.map((f) => {
      if (f.sep) return h('div', { class: 'mx-sep', text: f.sep });
      const count = f.key === 'sent' ? sent.length : f.key === 'done' || f.key === 'all' || f.key === 'trash'
        ? pool(f).filter(f.test).length
        : live.filter((m) => f.test(m) && (f.key === 'unread' ? true : m.status === 'new')).length;
      const urgent = f.key === 'securite' && count > 0;
      return h('button', {
        class: `mx-folder${f.key === folder.key ? ' on' : ''}`,
        onclick: () => { state.mailFolder = f.key; state.mailOpen = null; go('mail'); },
      },
        h('span', { class: 'mx-folder-label', text: f.label }),
        count ? h('span', { class: `mx-folder-count${urgent ? ' alert' : ''}`, text: String(count) }) : null);
    }));

  const listEl = h('div', { class: 'mx-list', role: 'list' },
    ...list.map((m) => {
      const cat = MAIL_CATEGORY[m.category] || MAIL_CATEGORY.other;
      const unread = !m.read_at && openId !== m.id;
      return h('button', {
        class: `mx-item${unread ? ' unread' : ''}${openId === m.id ? ' on' : ''}${m.category === 'securite' && m.status === 'new' ? ' urgent' : ''}`,
        role: 'listitem',
        onclick: () => openMail(m.id),
      },
        mailAvatar(m),
        h('div', { class: 'mx-item-main' },
          h('div', { class: 'mx-item-top' },
            h('span', { class: 'mx-item-from', text: mailSender(m) }),
            h('span', { class: 'mx-item-when', text: mailWhen(m.received_at) })),
          h('div', { class: 'mx-item-subject', text: m.subject || '(sans objet)' }),
          h('div', { class: 'mx-item-snippet', text: (m.body_preview || '').replace(/\s+/g, ' ').slice(0, 160) }),
          h('div', { class: 'mx-item-tags' },
            h('span', { class: `mx-tag ${cat[1]}`, text: cat[0] }),
            m.is_answer ? h('span', { class: 'mx-tag blue', text: 'Réponse' }) : null,
            m.source === 'site' ? h('span', { class: 'mx-tag grey', text: 'Site' }) : null,
            m.source === 'app' ? h('span', { class: 'mx-tag grey', text: 'App' }) : null,
            m.replies ? h('span', { class: 'mx-tag ok', text: `Répondu${m.replies > 1 ? ` ×${m.replies}` : ''}` }) : null,
            m.status !== 'new' && !m.replies ? h('span', { class: 'mx-tag ok', text: 'Traité' }) : null)));
    }));

  const sentEl = h('div', { class: 'mx-list', role: 'list' },
    ...sent.map((s) => h('button', { class: `mx-item${openSent === s.key ? ' on' : ''}`, role: 'listitem', onclick: () => openSentMail(s) },
      mailAvatar({ from_name: s.to_name, from_address: s.to_address }),
      h('div', { class: 'mx-item-main' },
        h('div', { class: 'mx-item-top' },
          h('span', { class: 'mx-item-from', text: `À ${s.to_name || s.to_address}` }),
          h('span', { class: 'mx-item-when', text: mailWhen(s.created_at) })),
        h('div', { class: 'mx-item-subject', text: s.subject }),
        h('div', { class: 'mx-item-snippet', text: s.body_preview.replace(/\s+/g, ' ').slice(0, 160) }),
        s.answers ? h('div', { class: 'mx-item-tags' }, h('span', { class: 'mx-tag ok', text: 'A répondu' })) : null))));

  const shown = inSent ? sent.length : list.length;
  const unreadCount = list.filter((m) => !m.read_at).length;
  const listPane = h('section', { class: 'mx-list-pane' },
    h('div', { class: 'mx-list-head' },
      h('div', {},
        h('h2', { text: folder.label }),
        h('div', { class: 'hint', text: `${num(shown)} message${shown > 1 ? 's' : ''}${unreadCount ? `, ${num(unreadCount)} non lu(s)` : ''}` })),
      folder.key === 'trash' && list.length
        ? h('button', { class: 'btn ghost sm danger', onclick: () => purge(list.map((m) => m.id)) }, 'Vider la corbeille')
        : isAdminPlus()
          ? h('button', { class: 'btn sm', onclick: () => { openSeq.current += 1; setDraft({}); setReading(true); } }, 'Nouveau message')
          : null),
    shown ? (inSent ? sentEl : listEl) : h('div', { class: 'mx-empty' },
      h('b', { text: folder.key === 'inbox' ? 'Tout est traité.' : folder.key === 'trash' ? 'La corbeille est vide.' : 'Aucun message ici.' }),
      h('span', {
        text: inSent
          ? 'Les e-mails écrits depuis le backoffice sont rangés ici, avec leurs réponses.'
          : folder.key === 'trash'
          ? 'Un message supprimé arrive ici. Tu peux encore le restaurer, ou le supprimer pour de bon.'
          : 'Les nouveaux messages arrivent ici dès leur réception, sur les boîtes du domaine ou par le formulaire du site.',
      })));

  let readerEl;
  const back = () => { state.mailOpen = null; setReading(false); };
  if (draft) {
    readerEl = h(Compose, { draft, onClose: () => { setDraft(null); setReader(null); setOpenId(null); setOpenSent(null); back(); } });
  } else if (reader === 'loading') {
    readerEl = h('section', { class: 'mx-reader' }, h('div', { class: 'mx-loading', text: 'Ouverture…' }));
  } else if (reader && reader.error) {
    readerEl = h('section', { class: 'mx-reader' },
      h('div', { class: 'mx-empty center' }, h('b', { text: 'Message indisponible.' }), h('span', { text: reader.error })));
  } else if (reader?.isSent) {
    readerEl = h(SentReader, { key: `o${reader.id}`, m: reader, onBack: back });
  } else if (reader) {
    readerEl = h(Reader, { key: reader.id, m: reader, onBack: back });
  } else {
    readerEl = h('section', { class: 'mx-reader' },
      h('div', { class: 'mx-empty center' },
        h('span', { class: 'mx-empty-icon', svg: READER_EMPTY }),
        h('b', { text: 'Choisis un message' }),
        h('span', { text: 'Il s’affiche ici, avec ses réponses et de quoi y répondre.' })));
  }

  return h('div', { class: `mx zx-mail${reading ? ' reading' : ''}` }, folders, listPane, readerEl);
}

async function loadMail() {
  const [inbox, sent] = await Promise.all([
    rpc('admin_list_inbound_mail', { p_status: null, p_limit: 1000 }),
    rpc('admin_list_sent_mail', { p_limit: 300 }),
  ]);
  return [inbox.items || [], sent.items || []];
}

export async function pageMail(root) {
  ensureStyle();
  const [initial, initialSent] = await loadMail();
  root.append(h(Mail, { initial, initialSent }));
}
