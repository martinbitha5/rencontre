// Backoffice Zola : messages de l'équipe Zola (migrations 092, 099, 100).
// Une conversation « Équipe Zola » dans l'app, en lecture seule. On y écrit
// d'ici à tout le monde ; pour une seule personne, depuis sa fiche
// (Utilisateurs, bouton « Écrire au nom de l'équipe »).
//
// Un message peut porter un bouton (« J'en profite ») qui ouvre un écran de
// l'app ou une page web, et une date de fin après laquelle il disparaît de
// l'app. Les nouveaux comptes ne voient la conversation qu'après un délai.
// Une offre (migration 100) a un titre et une image : dans l'app, la bulle
// ouvre un écran dédié à l'offre, où se trouve le bouton d'action.
import { useEffect, useRef, useState } from 'react';
import {
  h, rpc, ask, toast, errText, fmtFull, num, pill, empty, go, isAdminPlus, pageActions,
} from './core.jsx';
import { TEAM_CTA_SCREENS, uploadOfferImage } from './actions.jsx';
import { ImagePicker } from './image-picker.jsx';

// Bouton et date de fin d'un message, dans la liste.
function teamMessageExtras(m) {
  const out = [];
  if (m.offer_title) {
    out.unshift(h('div', { class: 'tm-extra' },
      m.offer_image_url ? h('img', { src: m.offer_image_url, alt: '' }) : null,
      pill('Offre', 'orange'), h('b', { text: m.offer_title })));
  }
  if (m.cta_label) {
    out.push(h('div', { class: 'tm-extra' },
      pill(`Bouton : ${m.cta_label}`, 'blue'),
      h('span', { class: 'hint', text: m.cta_url })));
  }
  if (m.expires_at) {
    const over = new Date(m.expires_at).getTime() <= Date.now();
    out.push(h('div', {
      class: 'hint', style: { marginTop: '4px' },
      text: `${over ? 'Retiré de l’app depuis le' : 'Retiré de l’app le'} ${fmtFull(m.expires_at)}`,
    }));
  }
  return out;
}

// Formulaire d'envoi à tout le monde.
function Composer({ onclose }) {
  const [length, setLength] = useState(0);
  const [mode, setMode] = useState('simple');
  const [kind, setKind] = useState('');
  const [label, setLabel] = useState('');
  const body = useRef(null);
  const push = useRef(null);
  const audience = useRef(null);
  const offerTitle = useRef(null);
  const offerImage = useRef(null);
  const url = useRef(null);
  const until = useRef(null);
  const offer = mode === 'offer';

  // Valide et renvoie { params, image }. Lève une erreur lisible (errText).
  const read = () => {
    const title = offer ? offerTitle.current.value.trim() : '';
    if (offer && !title) throw new Error('offer_title_required');
    let ctaUrl = null;
    let ctaLabel = null;
    if (kind) {
      ctaLabel = label.trim();
      ctaUrl = kind === 'web' ? url.current.value.trim() : kind;
      if (!ctaLabel) throw new Error('cta_incomplete');
      if (kind === 'web' && !/^https:\/\/\S+/.test(ctaUrl)) throw new Error('cta_url_invalid');
    }
    const expires = until.current.value ? new Date(until.current.value) : null;
    if (expires && expires.getTime() <= Date.now()) throw new Error('expires_in_past');
    return {
      params: {
        p_cta_label: ctaLabel,
        p_cta_url: ctaUrl,
        p_expires_at: expires ? expires.toISOString() : null,
        p_offer_title: offer ? title : null,
        p_offer_image_url: null,
      },
    };
  };

  const send = async () => {
    const text = body.current.value.trim();
    if (!text) { toast('Écris un message avant d’envoyer.', true); return; }
    let form;
    try { form = read(); } catch (e) { toast(errText(e), true); return; }
    const extra = form.params;
    const withPush = push.current.value === 'yes';
    const forAll = audience.current.value === 'all';
    const v = await ask({
      title: 'Envoyer à tout le monde',
      text: (withPush
        ? 'Le message arrive chez toutes les personnes inscrites, avec une notification. Impossible de l’annuler une fois les notifications parties.'
        : 'Le message arrive chez toutes les personnes inscrites, sans notification.')
        + (extra.p_offer_title ? ` Offre « ${extra.p_offer_title} », sur un écran dédié dans l’app.` : '')
        + (extra.p_cta_url ? ` Avec le bouton « ${extra.p_cta_label} ».` : '')
        + (forAll ? ' Les futurs inscrits le recevront aussi, après leur délai d’accueil.' : ''),
      confirmLabel: 'Envoyer à tout le monde',
    });
    if (!v) return;
    try {
      const image = offer ? await offerImage.current.result() : null;
      if (image) extra.p_offer_image_url = await uploadOfferImage(image);
      const r = await rpc('admin_send_team_message', {
        p_user_id: null,
        p_body: text,
        p_push: withPush,
        p_for_newcomers: forAll,
        ...extra,
      });
      toast(withPush ? `Message envoyé, ${num(r.pushed)} notification(s).` : 'Message envoyé.');
      go('messages');
    } catch (e) { toast(errText(e), true); }
  };

  const row = (title, input, style) => h('div', { style: { marginTop: '10px', ...style } }, h('label', { class: 'field', text: title }), input);

  return h('div', { class: 'card tm-compose', id: 'tm-compose' },
    h('div', { class: 'tm-head' },
      h('h2', { text: 'Nouveau message à tout le monde' }),
      onclose ? h('button', { type: 'button', class: 'link-btn', onclick: onclose }, 'Fermer') : null),
    h('textarea', {
      'aria-label': 'Message',
      ref: body, placeholder: 'Ton message à toute la communauté Zola', rows: 5, maxlength: 2000,
      oninput: (e) => setLength(e.target.value.length),
    }),
    h('div', { style: { marginTop: '10px' } }, h('label', { class: 'field', text: 'Qui le reçoit' }),
      h('select', { ref: audience },
        h('option', { value: 'now' }, 'Les personnes déjà inscrites'),
        h('option', { value: 'all' }, 'Déjà inscrites, et aussi chaque futur inscrit'))),
    h('div', { style: { marginTop: '14px' } },
      row('Type de message', h('select', { value: mode, onChange: (e) => setMode(e.target.value) },
        h('option', { value: 'simple' }, 'Message simple'),
        h('option', { value: 'offer' }, 'Offre : ouvre un écran dédié dans l’app'))),
      h('div', { style: { display: offer ? '' : 'none' } },
        row('Titre de l’offre', h('input', { ref: offerTitle, type: 'text', maxlength: 80, placeholder: 'Ex. Entrée offerte ce samedi' })),
        row('Image de l’offre (facultatif)', h(ImagePicker, {
          handle: offerImage, aspect: 16 / 10,
          hint: 'Cadrée comme dans l’app : la carte de l’offre affiche exactement ce cadre.',
        }))),
      row(offer ? 'Bouton d’action sur l’écran de l’offre (facultatif)' : 'Bouton sous le message (facultatif)',
        h('select', {
          value: kind,
          onChange: (e) => { setKind(e.target.value); if (e.target.value && !label.trim()) setLabel('J’en profite'); },
        },
          h('option', { value: '' }, 'Pas de bouton'),
          ...TEAM_CTA_SCREENS.map((s) => h('option', { value: s.value }, `Écran de l’app : ${s.label}`)),
          h('option', { value: 'web' }, 'Une page web (lien https://)'))),
      row('Texte du bouton', h('input', {
        type: 'text', maxlength: 40, placeholder: 'Texte du bouton, ex. J’en profite',
        value: label, onChange: (e) => setLabel(e.target.value),
      }), { display: kind ? '' : 'none' }),
      row('Lien de la page', h('input', { ref: url, type: 'url', placeholder: 'https://zola-rdc.com/...' }), { display: kind === 'web' ? '' : 'none' }),
      row('Retirer de l’app après le (facultatif, pour une promo)', h('input', { ref: until, type: 'datetime-local' }))),
    h('div', { class: 'btn-row', style: { marginTop: '14px', alignItems: 'center' } },
      h('select', { ref: push },
        h('option', { value: 'yes' }, 'Avec une notification sur les téléphones'),
        h('option', { value: 'no' }, 'Sans notification, juste dans l’app')),
      h('span', { class: 'hint', text: `${length} / 2000` }),
      h('button', { class: 'btn sm', onclick: send }, 'Envoyer')));
}

// Le formulaire reste replié : « Nouveau message », en haut à droite, l'ouvre.
const OPEN_COMPOSER = 'zola-admin-compose';
function ComposerSlot() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener(OPEN_COMPOSER, on);
    return () => window.removeEventListener(OPEN_COMPOSER, on);
  }, []);
  useEffect(() => {
    if (open) document.getElementById('tm-compose')?.querySelector('textarea')?.focus();
  }, [open]);
  return open ? h(Composer, { onclose: () => setOpen(false) }) : null;
}

export async function pageTeamMessages(root) {
  const [items, delay] = await Promise.all([
    rpc('admin_list_team_messages', { p_limit: 200 }),
    rpc('admin_get_team_inbox_delay').catch(() => null),
  ]);

  const remove = async (m) => {
    const v = await ask({
      title: 'Supprimer ce message',
      text: 'Il disparaît de la conversation « Équipe Zola » de ses destinataires. Les notifications déjà reçues restent sur les téléphones.',
      confirmLabel: 'Supprimer', danger: true,
    });
    if (!v) return;
    try { await rpc('admin_delete_team_message', { p_id: m.id }); toast('Message supprimé.'); go('messages'); }
    catch (e) { toast(errText(e), true); }
  };

  const changeDelay = async () => {
    const v = await ask({
      title: 'Délai avant le premier message',
      text: 'Après son inscription, une personne ne voit la conversation « Équipe Zola » qu’au bout de ce délai. Avant, ni message ni notification. 0 = dès l’inscription.',
      confirmLabel: 'Enregistrer',
      fields: [{ name: 'hours', label: 'Délai en heures (0 à 720)', type: 'number', value: String(delay ?? 24), required: true }],
    });
    if (!v) return;
    try {
      await rpc('admin_set_team_inbox_delay', { p_hours: Number.parseInt(v.hours, 10) });
      toast('Délai enregistré.');
      go('messages');
    } catch (e) { toast(errText(e), true); }
  };

  const delayText = delay === null
    ? 'Délai d’accueil indisponible : la base n’est pas encore à jour (migration 099).'
    : delay === 0
      ? 'Les nouveaux comptes voient la conversation dès l’inscription. Pour écrire à une seule personne : sa fiche, « Écrire au nom de l’équipe ».'
      : `Les nouveaux comptes voient la conversation ${delay} h après leur inscription. Pour écrire à une seule personne : sa fiche, « Écrire au nom de l’équipe ».`;

  const rows = (items || []).map((m) => h('tr', {},
    h('td', { 'data-l': 'Envoyé le', class: 'hint tm-when', text: fmtFull(m.created_at) }),
    h('td', { 'data-l': 'À' },
      m.user_id
        ? h('b', { text: m.recipient_name || 'Compte supprimé' })
        : pill(m.for_newcomers ? 'Tous + futurs inscrits' : 'Tout le monde', 'grey')),
    h('td', { 'data-l': 'Message' },
      h('div', { class: 'tm-body', text: m.body }), ...teamMessageExtras(m)),
    h('td', { 'data-l': 'Par', class: 'hint', text: m.author_email || 'Zola' }),
    h('td', { class: 'num' }, isAdminPlus() ? h('button', { class: 'btn danger sm', onclick: () => remove(m) }, 'Supprimer') : '')));

  if (isAdminPlus()) {
    pageActions(
      delay !== null ? h('button', { class: 'btn ghost', onclick: changeDelay }, 'Délai d’accueil') : null,
      h('button', { class: 'btn', onclick: () => window.dispatchEvent(new Event(OPEN_COMPOSER)) }, 'Nouveau message'));
  }

  root.append(
    h('p', { class: 'tm-delay hint', text: delayText }),
    isAdminPlus()
      ? h(ComposerSlot)
      : h('p', { class: 'hint', text: 'Seuls les administrateurs peuvent envoyer un message.' }),
    rows.length
      ? h('div', { class: 'table-wrap' }, h('table', {},
          h('thead', {}, h('tr', {},
            h('th', {}, 'Envoyé le'), h('th', {}, 'À'), h('th', {}, 'Message'), h('th', {}, 'Par'), h('th', {}))),
          h('tbody', {}, ...rows)))
      : h('div', { class: 'card' }, empty('Aucun message pour le moment.')));
}
