// Backoffice Zola : courrier, une messagerie comme un client mail
// (migrations 057, 062, 081, 086).
// Trois colonnes sur grand écran : les dossiers, la liste, le message ouvert.
// Sur téléphone : les dossiers en pastilles, la liste, et le message en plein
// écran avec un retour. Les non lus sont en gras ; ouvrir un message le marque
// lu. On répond sans quitter le backoffice : la réponse part de
// support@zola-rdc.com par Brevo (fonction admin-mail-reply), dans le même
// fil chez le destinataire, et reste visible sous le message.
import { useEffect, useRef, useState } from 'react';
import {
  h, rpc, ask, toast, errText, fmtFull, num, go, state, supabase,
} from './core.jsx';
import { paintMailCount } from './counts.jsx';
import { applyLocalSearch } from './search.jsx';

const MAIL_CATEGORY = {
  securite: ['Sécurité des enfants', 'red'],
  partenaires: ['Partenariat', 'orange'],
  contact: ['Contact', 'blue'],
  support: ['Support', 'grey'],
  waitlist_reply: ["Réponse liste d'attente", 'green'],
  other: ['Autre', 'grey'],
};

// Couleur de la pastille d'initiales, par catégorie.
const MAIL_TINT = {
  securite: ['#fef2f2', '#dc2626'],
  partenaires: ['#fff7ed', '#c2410c'],
  contact: ['#eff6ff', '#2563eb'],
  support: ['#f3f4f6', '#374151'],
  waitlist_reply: ['#f0fdf4', '#15803d'],
  other: ['#f3f4f6', '#374151'],
};

const MAIL_FOLDERS = [
  { key: 'inbox', label: 'À traiter', test: (m) => m.status === 'new' },
  { key: 'unread', label: 'Non lus', test: (m) => !m.read_at },
  { key: 'all', label: 'Tous les messages', test: () => true },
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

function mailAvatar(m, big) {
  const [bg, fg] = MAIL_TINT[m.category] || MAIL_TINT.other;
  return h('div', { class: `mx-avatar${big ? ' lg' : ''}`, style: { background: bg, color: fg }, text: mailInitials(m) });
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
  const canReply = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(m.from_address || '');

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
      const { data: res, error } = await supabase.functions.invoke('admin-mail-reply', {
        body: { mailId: m.id, subject: subject.current.value.trim(), body: text, markHandled: !keepOpen.current.checked },
      });
      if (error || !res?.ok) throw error || new Error('Envoi refusé.');
      toast(`Réponse envoyée à ${m.from_address}.`);
      go('mail');
    } catch (e) {
      toast(`Envoi impossible. ${errText(e)}`, true);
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

  const thread = (m.replies || []).map((r) => h('div', { class: 'mx-reply' },
    h('div', { class: 'mx-reply-head' },
      h('b', { text: 'Réponse envoyée' }),
      h('span', { class: 'hint', text: ` ${fmtFull(r.created_at)}${r.sent_by_email ? ` par ${r.sent_by_email}` : ''}` })),
    h('div', { class: 'hint', text: `À ${r.to_address}, objet « ${r.subject} »` }),
    h('div', { class: 'mx-body', text: r.body })));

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
      (m.attachments || []).length
        ? h('div', { class: 'hint', style: { marginTop: '10px' }, text: `${m.attachments.length} pièce(s) jointe(s), à consulter dans la boîte mail.` })
        : null,
      ...thread,
      composerEl));
}

function Mail({ all }) {
  // Hors corbeille, chaque dossier ne voit que les messages non supprimés.
  const live = all.filter((m) => !m.deleted_at);
  const pool = (f) => (f.key === 'trash' ? all : live);
  const folder = MAIL_FOLDERS.find((f) => f.key === state.mailFolder) || MAIL_FOLDERS[0];
  state.mailFolder = folder.key;
  const list = pool(folder).filter(folder.test);

  const [openId, setOpenId] = useState(() => (state.mailOpen && list.some((m) => m.id === state.mailOpen) ? state.mailOpen : null));
  const [reader, setReader] = useState(null); // null | 'loading' | {error} | message
  const [reading, setReading] = useState(!!openId);
  const [, setTick] = useState(0);
  // La recherche de l'en-tête filtre aussi la liste après chaque rendu.
  useEffect(() => { applyLocalSearch(); });

  async function openMail(id) {
    setOpenId(id);
    setReading(true);
    state.mailOpen = id;
    setReader('loading');
    let m;
    try { m = await rpc('admin_get_inbound_mail', { p_id: id }); }
    catch (e) { setReader({ error: errText(e) }); return; }
    const item = all.find((x) => x.id === id);
    m.deleted_at = item?.deleted_at || null;
    if (item && !item.read_at) { item.read_at = new Date().toISOString(); paintMailCount(); setTick((t) => t + 1); }
    setReader(m);
  }
  useEffect(() => { if (openId) openMail(openId); }, []);

  const folders = h('nav', { class: 'mx-folders', 'aria-label': 'Dossiers' },
    ...MAIL_FOLDERS.map((f) => {
      if (f.sep) return h('div', { class: 'mx-sep', text: f.sep });
      const count = f.key === 'done' || f.key === 'all' || f.key === 'trash'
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
            m.source === 'site' ? h('span', { class: 'mx-tag grey', text: 'Site' }) : null,
            m.source === 'app' ? h('span', { class: 'mx-tag grey', text: 'App' }) : null,
            m.replies ? h('span', { class: 'mx-tag ok', text: `Répondu${m.replies > 1 ? ` ×${m.replies}` : ''}` }) : null,
            m.status !== 'new' && !m.replies ? h('span', { class: 'mx-tag ok', text: 'Traité' }) : null)));
    }));

  const unreadCount = list.filter((m) => !m.read_at).length;
  const listPane = h('section', { class: 'mx-list-pane' },
    h('div', { class: 'mx-list-head' },
      h('div', {},
        h('h2', { text: folder.label }),
        h('div', { class: 'hint', text: `${num(list.length)} message${list.length > 1 ? 's' : ''}${unreadCount ? `, ${num(unreadCount)} non lu(s)` : ''}` })),
      folder.key === 'trash' && list.length
        ? h('button', { class: 'btn ghost sm danger', onclick: () => purge(list.map((m) => m.id)) }, 'Vider la corbeille')
        : null),
    list.length ? listEl : h('div', { class: 'mx-empty' },
      h('b', { text: folder.key === 'inbox' ? 'Tout est traité.' : folder.key === 'trash' ? 'La corbeille est vide.' : 'Aucun message ici.' }),
      h('span', {
        text: folder.key === 'trash'
          ? 'Un message supprimé arrive ici. Tu peux encore le restaurer, ou le supprimer pour de bon.'
          : 'Les nouveaux messages arrivent ici dès leur réception, sur les boîtes du domaine ou par le formulaire du site.',
      })));

  let readerEl;
  if (reader === 'loading') {
    readerEl = h('section', { class: 'mx-reader' }, h('div', { class: 'mx-loading', text: 'Ouverture…' }));
  } else if (reader && reader.error) {
    readerEl = h('section', { class: 'mx-reader' },
      h('div', { class: 'mx-empty center' }, h('b', { text: 'Message indisponible.' }), h('span', { text: reader.error })));
  } else if (reader) {
    readerEl = h(Reader, { key: reader.id, m: reader, onBack: () => { state.mailOpen = null; setReading(false); } });
  } else {
    readerEl = h('section', { class: 'mx-reader' },
      h('div', { class: 'mx-empty center' },
        h('span', { class: 'mx-empty-icon', svg: READER_EMPTY }),
        h('b', { text: 'Choisis un message' }),
        h('span', { text: 'Il s’affiche ici, avec ses réponses et de quoi y répondre.' })));
  }

  return h('div', { class: `mx${reading ? ' reading' : ''}` }, folders, listPane, readerEl);
}

export async function pageMail(root) {
  const data = await rpc('admin_list_inbound_mail', { p_status: null, p_limit: 1000 });
  root.append(h(Mail, { all: data.items || [] }));
}
