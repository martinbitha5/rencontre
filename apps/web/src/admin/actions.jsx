// Backoffice Zola : actions de modération et fiches (tiroirs).
// Partagées entre le tiroir profil, les signalements et les listes.
import {
  h, rpc, ask, toast, errText, fmtDate, fmtFull, ago, num, pill, avatar, sharpImg, photoUrl,
  actionGroup, openDrawer, closeDrawer, go, state, isAdminPlus, supabase,
  COVER_CACHE_SECONDS, REASONS, STATUSES, SEVERITIES, RESOLUTIONS,
} from './core.jsx';
import { openPhotoViewer, photoButton } from './photo-viewer.jsx';
import { kpiStrip } from './ui.jsx';
import { composeMail } from './mail.jsx';

// Intentions, mêmes libellés que l'app (apps/mobile/src/profileOptions.ts).
const GOALS = {
  relation_serieuse: 'Relation sérieuse',
  mariage: 'Mariage',
  amitie: 'Amitié',
  rien_de_serieux: 'Rien de sérieux',
  je_me_laisse_surprendre: 'Je me laisse surprendre',
};

// Écrans de l'app qu'un bouton peut ouvrir (routes expo-router).
export const TEAM_CTA_SCREENS = [
  { value: '/(tabs)', label: 'Rencontres' },
  { value: '/(tabs)/likes', label: 'Activité (likes reçus)' },
  { value: '/(tabs)/matches', label: 'Discussions' },
  { value: '/scan', label: 'Scanner une soirée' },
  { value: '/verify-profile', label: 'Vérifier mon profil' },
  { value: '/(tabs)/profile/edit', label: 'Modifier mon profil' },
  { value: '/preferences', label: 'Préférences de recherche' },
  { value: '/privacy', label: 'Gérer ma confidentialité' },
  { value: '/feedback', label: 'Signaler un problème' },
];

// Dépose l'image d'une offre dans le stockage public « blog » (dossier
// offers/). `img` vient du sélecteur d'image, déjà cadrée en 16:10 et
// allégée. Renvoie son URL publique.
export async function uploadOfferImage(img) {
  if (!img) return null;
  const path = `offers/${Date.now()}.${img.ext}`;
  const { error } = await supabase.storage.from('blog').upload(path, img.blob, {
    contentType: img.type,
    cacheControl: COVER_CACHE_SECONDS,
  });
  if (error) throw error;
  return supabase.storage.from('blog').getPublicUrl(path).data.publicUrl;
}

// ---------------------------------------------------------------------------
// Actions de modération (partagées entre le tiroir profil et les signalements)
// ---------------------------------------------------------------------------

export async function actWarn(userId, reportId, after) {
  const v = await ask({
    title: 'Avertir ce compte',
    text: "L'avertissement est enregistré au dossier et compte dans l'historique de la personne.",
    confirmLabel: 'Enregistrer',
    fields: [{ name: 'reason', label: 'Motif', type: 'textarea', required: true, placeholder: 'Ce qui est reproché, en une phrase.' }],
  });
  if (!v) return;
  try {
    const r = await rpc('admin_warn_user', { p_user_id: userId, p_reason: v.reason, p_report_id: reportId || null });
    toast(`Avertissement enregistré (${r.warnings_count} au total).`);
    if (after) after();
  } catch (e) { toast(errText(e), true); }
}

// Grands fournisseurs : pas de bouton (le serveur refuse aussi).
const MAJOR_EMAIL_DOMAINS = new Set(['gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.fr', 'ymail.com',
  'hotmail.com', 'hotmail.fr', 'outlook.com', 'outlook.fr', 'live.com', 'live.fr', 'msn.com', 'icloud.com',
  'me.com', 'mac.com', 'aol.com', 'proton.me', 'protonmail.com', 'privaterelay.appleid.com']);

// Bloque le domaine de l'adresse d'un membre (migration 117) : plus aucune
// inscription possible avec ce domaine, ni avec un domaine neuf qui partage
// son serveur de mail. Les comptes déjà inscrits ne sont pas touchés.
export async function actBlockEmailDomain(email, after) {
  const domain = String(email || '').split('@')[1]?.toLowerCase();
  if (!domain) return;
  const v = await ask({
    title: `Bloquer @${domain}`,
    text: "Plus personne ne pourra s'inscrire avec une adresse de ce domaine, ni avec un autre domaine qui utilise le même serveur de mail (boîtes jetables). Les comptes déjà inscrits restent : sanctionne-les à part si besoin.",
    confirmLabel: 'Bloquer le domaine',
    fields: [{ name: 'note', label: 'Motif', type: 'text', required: false, placeholder: 'Boîte jetable, faux profils…' }],
  });
  if (!v) return;
  try {
    const r = await rpc('admin_block_email_domain', { p_value: domain, p_note: v.note || null });
    toast(`@${r.domain} bloqué. ${r.accounts} compte${r.accounts > 1 ? 's' : ''} déjà inscrit${r.accounts > 1 ? 's' : ''} avec ce domaine.`);
    if (after) after();
  } catch (e) {
    toast(/major_provider/.test(String(e?.message)) ? 'Impossible : c’est un grand fournisseur (Gmail, Yahoo…).' : errText(e), true);
  }
}

export async function actShadowban(userId, on, after) {
  const v = await ask({
    title: on ? 'Masquer ce compte' : 'Ne plus masquer ce compte',
    text: on
      ? "Le compte continue de fonctionner normalement pour son propriétaire, mais il n'apparaît plus dans Rencontres, ni dans J'aime, ni dans les soirées. Utile quand un doute existe sans preuve suffisante pour bannir."
      : 'Le compte réapparaîtra dans la découverte.',
    confirmLabel: on ? 'Masquer' : 'Retirer',
    fields: [{ name: 'reason', label: 'Motif', type: 'text', required: on }],
  });
  if (!v) return;
  try {
    await rpc('admin_set_shadowban', { p_user_id: userId, p_on: on, p_reason: v.reason || null });
    toast(on ? 'Compte masqué : les autres ne le voient plus.' : 'Le compte est de nouveau visible.');
    if (after) after();
  } catch (e) { toast(errText(e), true); }
}

export async function actBan(userId, reportId, after) {
  const v = await ask({
    title: 'Suspendre ou bannir',
    text: "La personne ne peut plus se connecter ni écrire, ses conversations sont coupées et son profil disparaît de l'application.",
    confirmLabel: 'Appliquer',
    danger: true,
    fields: [
      {
        name: 'days', label: 'Durée', type: 'select', options: [
          { value: '7', label: 'Suspension de 7 jours' },
          { value: '30', label: 'Suspension de 30 jours' },
          { value: '', label: 'Bannissement définitif' },
        ],
      },
      { name: 'reason', label: 'Motif', type: 'textarea', required: true, placeholder: 'Ce qui justifie la sanction.' },
    ],
  });
  if (!v) return;
  try {
    const r = await rpc('admin_ban_user', {
      p_user_id: userId,
      p_reason: v.reason,
      p_days: v.days ? Number(v.days) : null,
      p_report_id: reportId || null,
    });
    toast(r.banned_until ? `Compte suspendu jusqu'au ${fmtDate(r.banned_until)}.` : 'Compte banni définitivement.');
    if (after) after();
  } catch (e) { toast(errText(e), true); }
}

export async function actUnban(userId, after) {
  const v = await ask({
    title: 'Lever la sanction',
    text: 'Le compte redevient utilisable immédiatement.',
    confirmLabel: 'Lever',
    fields: [{ name: 'reason', label: 'Motif de la levée', type: 'text' }],
  });
  if (!v) return;
  try {
    await rpc('admin_unban_user', { p_user_id: userId, p_reason: v.reason || null });
    toast('Sanction levée.');
    if (after) after();
  } catch (e) { toast(errText(e), true); }
}

export async function actNote(userId, after) {
  const v = await ask({
    title: 'Note interne',
    text: "Visible uniquement par l'équipe. Jamais montrée à l'utilisateur.",
    confirmLabel: 'Enregistrer',
    fields: [{ name: 'body', label: 'Note', type: 'textarea', required: true }],
  });
  if (!v) return;
  try {
    await rpc('admin_add_note', { p_user_id: userId, p_body: v.body });
    toast('Note enregistrée.');
    if (after) after();
  } catch (e) { toast(errText(e), true); }
}

// Message de l'équipe Zola à une seule personne (migration 092). Il arrive
// dans sa conversation « Équipe Zola », avec un push si elle le permet.
export async function actTeamMessage(userId, after) {
  const v = await ask({
    title: 'Écrire au nom de l’équipe Zola',
    text: 'Le message arrive dans la conversation « Équipe Zola » de cette personne. Elle ne peut pas y répondre.',
    confirmLabel: 'Envoyer',
    fields: [
      { name: 'body', label: 'Message', type: 'textarea', required: true },
      { name: 'push', label: 'Notification sur le téléphone', type: 'select', options: [
        { value: 'yes', label: 'Oui, envoyer une notification' },
        { value: 'no', label: 'Non, juste dans l’app' },
      ] },
      { name: 'offerTitle', label: 'Titre de l’offre (facultatif : rempli, le message ouvre un écran dédié)', placeholder: 'Ex. Ton entrée offerte ce samedi' },
      { name: 'offerImage', label: 'Image de l’offre (facultatif, cadrée comme dans l’app)', type: 'image', aspect: 16 / 10 },
      { name: 'cta', label: 'Bouton d’action (facultatif)', type: 'select', options: [
        { value: '', label: 'Pas de bouton' },
        ...TEAM_CTA_SCREENS.map((s) => ({ value: s.value, label: `Écran de l’app : ${s.label}` })),
        { value: 'web', label: 'Une page web (lien ci-dessous)' },
      ] },
      { name: 'ctaLabel', label: 'Texte du bouton (si bouton)', placeholder: 'J’en profite' },
      { name: 'ctaUrl', label: 'Lien https:// (si page web)', type: 'url', placeholder: 'https://zola-rdc.com/...' },
      { name: 'until', label: 'Retirer de l’app après le (facultatif)', type: 'datetime-local' },
    ],
  });
  if (!v) return;
  let ctaLabel = null;
  let ctaUrl = null;
  if (v.cta) {
    ctaLabel = v.ctaLabel || 'J’en profite';
    ctaUrl = v.cta === 'web' ? v.ctaUrl : v.cta;
    if (v.cta === 'web' && !/^https:\/\/\S+/.test(ctaUrl || '')) { toast(errText('cta_url_invalid'), true); return; }
  }
  const expires = v.until ? new Date(v.until) : null;
  if (expires && expires.getTime() <= Date.now()) { toast(errText('expires_in_past'), true); return; }
  if (v.offerImage && !v.offerTitle) { toast(errText('offer_title_required'), true); return; }
  try {
    const offerImageUrl = v.offerTitle && v.offerImage ? await uploadOfferImage(v.offerImage) : null;
    await rpc('admin_send_team_message', {
      p_user_id: userId,
      p_body: v.body,
      p_push: v.push !== 'no',
      p_cta_label: ctaLabel,
      p_cta_url: ctaUrl,
      p_expires_at: expires ? expires.toISOString() : null,
      p_offer_title: v.offerTitle || null,
      p_offer_image_url: offerImageUrl,
    });
    toast('Message envoyé.');
    if (after) after();
  } catch (e) { toast(errText(e), true); }
}

export async function actCoins(userId, after) {
  const v = await ask({
    title: 'Ajuster le solde de pièces',
    text: "Utilisez un montant négatif pour retirer des pièces. Le mouvement apparaît dans l'historique et dans les transactions du compte.",
    confirmLabel: 'Appliquer',
    fields: [
      { name: 'amount', label: 'Montant (pièces)', type: 'number', required: true, placeholder: '100 ou -100' },
      { name: 'reason', label: 'Motif', type: 'text', required: true, placeholder: 'Geste commercial, correction dincident...' },
    ],
  });
  if (!v) return;
  try {
    const r = await rpc('admin_adjust_coins', { p_user_id: userId, p_amount: Number(v.amount), p_reason: v.reason });
    toast(`Nouveau solde : ${num(r.balance)} pièces.`);
    if (after) after();
  } catch (e) { toast(errText(e), true); }
}

// Offrir l'abonnement Incognito. Pensé pour l'équipe : un modérateur qui
// parcourt l'application en restant invisible ne devient pas lui-même une
// cible. Marche aussi comme geste commercial sur n'importe quel compte.
export async function actGrantIncognito(userId, after) {
  const v = await ask({
    title: "Offrir l'abonnement Incognito",
    text: "Le profil n'apparaît plus chez les autres dans Rencontres, sans rien payer. Le mode est activé tout de suite ; la personne peut le couper depuis l'application quand elle veut. Un abonnement déjà en cours est prolongé.",
    confirmLabel: 'Offrir',
    fields: [
      {
        name: 'months', label: 'Durée offerte', type: 'select', value: '12', options: [
          { value: '1', label: '1 mois' },
          { value: '3', label: '3 mois' },
          { value: '6', label: '6 mois' },
          { value: '12', label: '12 mois' },
        ],
      },
      { name: 'reason', label: 'Motif', type: 'text', required: true, placeholder: "Membre de l'équipe de modération" },
    ],
  });
  if (!v) return;
  try {
    const r = await rpc('admin_grant_incognito', {
      p_user_id: userId, p_months: Number(v.months), p_reason: v.reason, p_activate: true,
    });
    toast(`Incognito offert jusqu'au ${fmtDate(r.incognito_until)}.`);
    if (after) after();
  } catch (e) { toast(errText(e), true); }
}

export async function actRevokeIncognito(userId, after) {
  const v = await ask({
    title: "Retirer l'abonnement Incognito",
    text: 'Le profil réapparaît chez les autres dans Rencontres.',
    confirmLabel: 'Retirer',
    danger: true,
    fields: [{ name: 'reason', label: 'Motif', type: 'text' }],
  });
  if (!v) return;
  try {
    await rpc('admin_revoke_incognito', { p_user_id: userId, p_reason: v.reason || null });
    toast('Abonnement Incognito retiré.');
    if (after) after();
  } catch (e) { toast(errText(e), true); }
}

// Un abonnement dont l'échéance est passée ne compte plus.
export const incognitoActive = (until) => !!until && new Date(until) > new Date();

// Compte en pause ou en cours de suppression (migration 120).
export async function actRestoreAccount(userId, after) {
  const v = await ask({
    title: 'Réactiver ce compte',
    text: "Le profil redevient visible et la suppression prévue est annulée. À faire seulement si la personne l'a demandé : elle peut aussi le faire elle-même en se reconnectant.",
    confirmLabel: 'Réactiver',
    fields: [{ name: 'reason', label: 'Motif', type: 'text', required: true, placeholder: 'Demande reçue par e-mail…' }],
  });
  if (!v) return;
  try {
    await rpc('admin_restore_account', { p_user_id: userId, p_reason: v.reason });
    toast('Compte réactivé.');
    if (after) after();
  } catch (e) { toast(errText(e), true); }
}

export async function actDeleteUser(userId, after) {
  const v = await ask({
    title: 'Supprimer définitivement le compte',
    text: "Suppression totale et irréversible : profil, photos, messages, matchs. À réserver aux cas où le compte n'a pas à exister (mineur avéré, doublon frauduleux). Pour tout le reste, préférez le bannissement, qui conserve les preuves.",
    confirmLabel: 'Supprimer définitivement',
    danger: true,
    fields: [{ name: 'reason', label: 'Motif', type: 'textarea', required: true }],
  });
  if (!v) return;
  try {
    await rpc('admin_delete_user', { p_user_id: userId, p_reason: v.reason });
    toast('Compte supprimé.');
    closeDrawer();
    if (after) after();
  } catch (e) { toast(errText(e), true); }
}

export async function actDeletePhoto(photoId, after) {
  const v = await ask({
    title: 'Supprimer cette photo',
    text: "La photo disparaît du profil et du stockage. La personne reçoit une notification qui l'invite à en ajouter une autre. Le motif reste interne, elle ne le voit pas. L'action est tracée.",
    confirmLabel: 'Supprimer',
    danger: true,
    fields: [{ name: 'reason', label: 'Motif', type: 'text', required: true }],
  });
  if (!v) return;
  try {
    const r = await rpc('admin_delete_photo', { p_photo_id: photoId, p_reason: v.reason });
    // La miniature (même nom, suffixe _t, créée par l'app) part avec la photo.
    if (r.storage_path) {
      await supabase.storage
        .from('photos')
        .remove([r.storage_path, r.storage_path.replace(/\.jpg$/i, '_t.jpg')]);
    }
    toast('Photo supprimée.');
    if (after) after();
  } catch (e) { toast(errText(e), true); }
}

// ---------------------------------------------------------------------------
// Tiroir : fiche complète d'un compte
// ---------------------------------------------------------------------------

export async function openUser(userId, fromReportId) {
  let d;
  try {
    d = await rpc('admin_user_detail', { p_user_id: userId });
  } catch (e) { toast(errText(e), true); return; }

  const p = d.profile;
  const reload = () => openUser(userId, fromReportId);

  // État du compte d'abord (actif, suspendu, banni), puis les marques.
  const status = [];
  if (p.is_banned) {
    status.push(pill(p.banned_until ? `Suspendu jusqu'au ${fmtDate(p.banned_until)}` : 'Banni', 'red'));
  } else if (p.account_status === 'deleting') {
    status.push(pill(`Suppression demandée, effacement le ${fmtDate(p.purge_at)}`, 'red'));
  } else if (p.account_status === 'paused') {
    status.push(pill(`En pause depuis le ${fmtDate(p.status_since)}`, 'orange'));
  } else {
    status.push(pill('Actif', 'green'));
  }
  if (p.shadowbanned) status.push(pill('Masqué', 'orange'));
  if (p.warnings_count > 0) status.push(pill(`${p.warnings_count} avertissement(s)`, 'orange'));
  if (p.is_verified) status.push(pill('Vérifié', 'green'));
  if (p.relationship_goal) status.push(pill(GOALS[p.relationship_goal] || p.relationship_goal, 'grey'));
  if (incognitoActive(p.incognito_until)) status.push(pill('Incognito actif', 'blue'));
  if (p.is_premium) status.push(pill('Premium', 'blue'));
  if (!p.is_onboarded) status.push(pill('Profil incomplet', 'grey'));

  const head = [
    avatar(d.photos[0]?.path, true),
    h('div', { class: 'uh' },
      h('div', { class: 'uh-name' }, p.display_name || 'Sans nom', p.age ? `, ${p.age} ans` : ''),
      h('div', { class: 'uh-meta' },
        [p.city, p.commune].filter(Boolean).join(' · ') || 'Ville non renseignée',
        p.public_id ? ' · ' : null, p.public_id ? h('b', { text: p.public_id }) : null),
      h('div', { class: 'uh-pills' }, ...status),
      h('button', {
        type: 'button', class: 'link-btn uh-jump',
        onclick: () => document.getElementById('ud-actions')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
      }, 'Actions et sanctions')),
  ];

  // Actions, en bas de la fiche, de la plus légère à la plus grave. Chacune
  // demande un motif et reste dans l'historique.
  const actions = h('div', { class: 'card ud-actions', id: 'ud-actions' },
    h('h2', { text: 'Actions et sanctions' }),
    actionGroup('Suivi',
      h('button', { class: 'btn ghost sm', onclick: () => actNote(userId, reload) }, 'Ajouter une note'),
      h('button', {
        class: 'btn ghost sm',
        onclick: async () => {
          try {
            await rpc('admin_set_verified', { p_user_id: userId, p_on: !p.is_verified });
            toast(p.is_verified ? 'Certification retirée.' : 'Compte certifié.');
            reload();
          } catch (e) { toast(errText(e), true); }
        },
      }, p.is_verified ? 'Retirer la certification' : 'Certifier'),
      isAdminPlus() ? h('button', { class: 'btn ghost sm', onclick: () => actTeamMessage(userId, reload) }, 'Écrire dans l’app') : '',
      isAdminPlus() && p.email
        ? h('button', { class: 'btn ghost sm', onclick: () => { closeDrawer(); composeMail(p.email, p.display_name); } }, 'Envoyer un e-mail')
        : null),
    isAdminPlus() && ['paused', 'deleting'].includes(p.account_status) ? actionGroup('Départ',
      h('button', { class: 'btn sm', onclick: () => actRestoreAccount(userId, reload) }, 'Réactiver le compte')) : null,
    isAdminPlus() ? actionGroup('Avantages',
      h('button', { class: 'btn ghost sm', onclick: () => actCoins(userId, reload) }, 'Ajuster les pièces'),
      incognitoActive(p.incognito_until)
        ? h('button', { class: 'btn ghost sm', onclick: () => actRevokeIncognito(userId, reload) }, "Retirer l'incognito")
        : h('button', { class: 'btn ghost sm', onclick: () => actGrantIncognito(userId, reload) }, "Offrir l'incognito")) : null,
    actionGroup('Sanctions',
      h('button', { class: 'btn ghost sm', onclick: () => actWarn(userId, fromReportId, reload) }, 'Avertir'),
      p.email && !MAJOR_EMAIL_DOMAINS.has(p.email.split('@')[1]?.toLowerCase())
        ? h('button', { class: 'btn ghost sm', onclick: () => actBlockEmailDomain(p.email, reload) }, `Bloquer @${p.email.split('@')[1]}`)
        : null,
      p.shadowbanned
        ? h('button', { class: 'btn ghost sm', onclick: () => actShadowban(userId, false, reload) }, 'Ne plus masquer')
        : h('button', { class: 'btn ghost sm', onclick: () => actShadowban(userId, true, reload) }, 'Masquer le compte'),
      p.is_banned
        ? h('button', { class: 'btn sm', onclick: () => actUnban(userId, reload) }, 'Lever la sanction')
        : h('button', { class: 'btn danger sm', onclick: () => actBan(userId, fromReportId, reload) }, 'Suspendre ou bannir')),
    isAdminPlus() ? actionGroup('Irréversible',
      h('button', { class: 'btn danger solid sm', onclick: () => actDeleteUser(userId, () => go(state.page)) }, 'Supprimer le compte')) : null);

  const banCallout = p.is_banned && p.ban_reason
    ? h('div', { class: 'callout red', style: { marginBottom: '14px' } },
        h('b', {}, 'Motif de la sanction : '), p.ban_reason)
    : null;

  // Identité
  const identity = h('div', { class: 'card' },
    h('h2', { text: 'Identité' }),
    h('dl', { class: 'kv', style: { marginTop: '10px' } },
      h('dt', {}, 'Adresse e-mail'), h('dd', { text: p.email || '—' }),
      // Identifiant public (migration 043) : le numéro qu'on communique et
      // qu'on recherche. L'UUID reste en dessous, en clé technique : il sert
      // encore à retrouver le compte dans la console Supabase, jamais à
      // identifier quelqu'un auprès des utilisateurs.
      h('dt', {}, 'Numéro du compte'),
      h('dd', {}, h('b', { style: { letterSpacing: '.06em' }, text: p.public_id || '—' })),
      h('dt', {}, 'Clé technique'),
      h('dd', { style: { fontSize: '.7rem', color: 'var(--faint)' }, text: p.user_id }),
      h('dt', {}, 'Inscription'), h('dd', { text: fmtFull(p.created_at) }),
      h('dt', {}, 'Dernière connexion'), h('dd', { text: fmtFull(p.last_sign_in_at) }),
      h('dt', {}, 'Dernière activité'), h('dd', { text: ago(p.last_active_at) }),
      h('dt', {}, 'E-mail confirmé'), h('dd', { text: p.email_confirmed_at ? 'Oui' : 'Non' }),
      h('dt', {}, 'Date de naissance'), h('dd', { text: p.birth_date ? `${fmtDate(p.birth_date)} (${p.age} ans)` : '—' }),
      h('dt', {}, 'Genre'), h('dd', { text: `${p.gender || '—'} · cherche ${p.looking_for || '—'}` }),
      h('dt', {}, 'Intention'), h('dd', { text: GOALS[p.relationship_goal] || p.relationship_goal || '—' }),
      h('dt', {}, 'Profession'), h('dd', { text: p.job_title || '—' }),
      h('dt', {}, 'Mode incognito'), h('dd', { text: p.incognito ? 'Activé' : 'Non' }),
      h('dt', {}, 'Abonnement incognito'),
      h('dd', {
        text: incognitoActive(p.incognito_until)
          ? `Actif jusqu'au ${fmtDate(p.incognito_until)}`
          : p.incognito_until
            ? `Expiré le ${fmtDate(p.incognito_until)}`
            : 'Aucun',
      })),
    p.bio ? h('p', { class: 'hint', style: { marginTop: '12px' } }, h('b', {}, 'Bio : '), p.bio) : null);

  // Photos
  const photos = h('div', { class: 'card' },
    h('h2', {}, 'Photos', h('span', { class: 'n', text: num(d.photos.length) })),
    d.photos.length
      ? h('div', { class: 'photo-strip', style: { marginTop: '12px' } },
          ...d.photos.map((ph, i) => h('div', { class: 'photo-thumb' },
            photoButton(photoUrl(ph.path), 88, 110, () => openPhotoViewer(d.photos.map((x, j) => ({
              url: photoUrl(x.path),
              title: p.display_name || 'Sans nom',
              sub: `Photo ${j + 1} du profil`,
              actions: [{ label: 'Supprimer', cls: 'danger', run: () => new Promise((res) => {
                actDeletePhoto(x.id, () => { reload(); res(true); }).then(() => res(false));
              }) }],
            })), i)),
            h('button', { onclick: () => actDeletePhoto(ph.id, reload) }, 'Supprimer'))))
      : h('p', { class: 'hint', style: { marginTop: '8px' } }, 'Aucune photo.'));

  // Chiffres : les quatre qui comptent en bande, le reste dans Activité.
  const s = d.stats;
  const figures = kpiStrip([
    { label: 'Matchs actifs', value: num(s.matches) },
    { label: 'Likes reçus', value: num(s.likes_received) },
    { label: 'Signalements reçus', value: num(s.reports_against), alert: s.reports_against > 0 },
    { label: 'Bloqué par', value: num(s.blocked_by_count), alert: s.blocked_by_count > 0 },
  ]);
  const stats = h('div', { class: 'card' },
    h('h2', { text: 'Activité' }),
    h('dl', { class: 'kv stats', style: { marginTop: '4px' } },
      h('dt', {}, 'Likes envoyés'), h('dd', { text: num(s.likes_sent) }),
      h('dt', {}, 'Messages envoyés'), h('dd', { text: num(s.messages_sent) }),
      h('dt', {}, 'Signalements déposés'), h('dd', { text: num(s.reports_filed) }),
      h('dt', {}, 'Soirées'), h('dd', { text: num(s.events) }),
      h('dt', {}, 'Solde'), h('dd', { text: `${num(d.wallet.balance)} pièces` }),
      h('dt', {}, 'Dépensé au total'), h('dd', { text: `${num(d.wallet.spent_total)} pièces` })));

  // Historique
  const history = h('div', { class: 'card' },
    h('h2', { text: 'Historique de modération' }),
    d.sanctions.length
      ? h('ul', { class: 'timeline', style: { marginTop: '8px' } },
          ...d.sanctions.map((x) => h('li', {},
            h('div', {}, pill({
              warning: 'Avertissement', shadowban: 'Masquage',
              suspension: 'Suspension', ban: 'Bannissement',
            }[x.kind] || x.kind, x.kind === 'warning' ? 'orange' : 'red'),
              ' ', x.lifted_at ? pill('Levée', 'grey') : null),
            h('div', { text: x.reason }),
            h('div', { class: 'when' }, `${fmtFull(x.created_at)} · ${x.by || 'système'}`,
              x.expires_at ? ` · jusqu'au ${fmtDate(x.expires_at)}` : ''))))
      : h('p', { class: 'hint', style: { marginTop: '8px' } }, 'Aucune sanction à ce jour.'));

  // Notes
  const notes = h('div', { class: 'card' },
    h('h2', { text: 'Notes internes' }),
    d.notes.length
      ? h('ul', { class: 'timeline', style: { marginTop: '8px' } },
          ...d.notes.map((n) => h('li', {},
            h('div', { text: n.body }),
            h('div', { class: 'when' }, `${fmtFull(n.created_at)} · ${n.author || 'inconnu'}`))))
      : h('p', { class: 'hint', style: { marginTop: '8px' } }, 'Aucune note.'));

  // Signalements reçus
  const reports = h('div', { class: 'card' },
    h('h2', {}, 'Signalements reçus', h('span', { class: 'n', text: num(d.reports.length) })),
    d.reports.length
      ? h('ul', { class: 'timeline', style: { marginTop: '8px' } },
          ...d.reports.map((r) => h('li', {},
            h('div', {}, pill(REASONS[r.reason] || r.reason, SEVERITIES[r.severity]?.[1]),
              ' ', pill(STATUSES[r.status]?.[0] || r.status, STATUSES[r.status]?.[1])),
            r.details ? h('div', { text: r.details }) : null,
            h('div', { class: 'when' }, `${fmtFull(r.created_at)} · par ${r.reporter || 'compte supprimé'}`,
              r.resolution ? ` · ${RESOLUTIONS[r.resolution]}` : ''),
            r.match_id
              ? h('button', { class: 'btn ghost sm', style: { marginTop: '6px' }, onclick: () => openConversation(r.match_id) }, 'Lire la conversation')
              : null)))
      : h('p', { class: 'hint', style: { marginTop: '8px' } }, 'Aucun signalement.'));

  // Conversations
  const convs = h('div', { class: 'card' },
    h('h2', {}, 'Conversations', h('span', { class: 'n', text: num(d.conversations.length) })),
    h('p', { class: 'hint ud-conv-hint' }, 'Chaque ouverture est enregistrée à votre nom : seulement pour traiter un signalement.'),
    d.conversations.length
      ? h('div', { class: 'table-wrap', style: { marginTop: '10px' } },
          h('table', {},
            h('thead', {}, h('tr', {},
              h('th', {}, 'Avec'), h('th', { class: 'num' }, 'Messages'), h('th', {}, 'Type'), h('th', {}, 'Ouverte'))),
            h('tbody', {}, ...d.conversations.slice(0, 25).map((c) => h('tr', { class: 'clickable', onclick: () => openConversation(c.match_id) },
              h('td', { 'data-l': 'Avec', text: c.other_name || 'Compte supprimé' }),
              h('td', { 'data-l': 'Messages', class: 'num', text: num(c.messages) }),
              h('td', { 'data-l': 'Type' }, pill(c.status === 'pending' ? 'Invitation' : 'Match', c.status === 'pending' ? 'grey' : 'green')),
              h('td', { 'data-l': 'Ouverte', class: 'hint', text: fmtDate(c.created_at) }))))))
      : h('p', { class: 'hint', style: { marginTop: '8px' } }, 'Aucune conversation.'));

  openDrawer(head, [banCallout, figures, identity, photos, stats, reports, history, notes, convs, actions].filter(Boolean));
}

// ---------------------------------------------------------------------------
// Tiroir : conversation
// ---------------------------------------------------------------------------

export async function openConversation(matchId) {
  let c;
  try {
    c = await rpc('admin_get_conversation', { p_match_id: matchId, p_limit: 300 });
  } catch (e) { toast(errText(e), true); return; }

  const a = c.participants.a;
  const b = c.participants.b;

  const head = [
    h('div', { class: 'uh' },
      h('div', { class: 'uh-name' }, `${a.display_name || 'Inconnu'} et ${b.display_name || 'Inconnu'}`),
      h('div', { class: 'uh-meta' }, `${num(c.messages.length)} message(s) · ouverte le ${fmtDate(c.match.created_at)} · lecture enregistrée au journal`)),
  ];
  if (c.limited) {
    head.push(h('div', { class: 'notice warn' },
      'Vue limitée : seuls les 5 derniers messages de cette conversation signalée sont affichés. La conversation entière reste visible par le propriétaire.'));
  }

  const bubbles = c.messages.map((m) => {
    const mine = m.sender_id === a.user_id;
    const who = mine ? a : b;
    let content;
    if (m.kind === 'image' || m.kind === 'video') {
      content = h('a', { href: photoUrl(m.media_path, 'chat-media'), target: '_blank', rel: 'noopener' },
        m.kind === 'image' ? 'Photo envoyée (ouvrir)' : 'Vidéo envoyée (ouvrir)');
    } else if (m.kind === 'audio') {
      content = h('a', { href: photoUrl(m.media_path, 'voice'), target: '_blank', rel: 'noopener' }, 'Note vocale (écouter)');
    } else {
      content = h('div', { text: m.content });
    }
    return h('div', { class: `msg ${mine ? 'a' : 'b'}` },
      h('div', { class: 'who', text: who.display_name || 'Inconnu' }),
      content,
      h('div', { class: 'when', text: fmtFull(m.created_at) }));
  });

  openDrawer(head, [
    h('div', { class: 'card' },
      h('div', { class: 'conv-actions' },
        h('button', { class: 'btn ghost sm', onclick: () => openUser(a.user_id) }, `Fiche de ${a.display_name || 'A'}`),
        h('button', { class: 'btn ghost sm', onclick: () => openUser(b.user_id) }, `Fiche de ${b.display_name || 'B'}`)),
      c.messages.length
        ? h('div', { class: 'msg-list' }, ...bubbles)
        : h('p', { class: 'hint' }, 'Aucun message dans cette conversation.')),
  ]);
}

// ---------------------------------------------------------------------------
// Tiroir : signalement
// ---------------------------------------------------------------------------

export async function openReport(r) {
  const target = r.reported;
  const reload = async () => { closeDrawer(); await go(state.page); };

  const setStatus = async (status, resolution, notes) => {
    try {
      await rpc('admin_set_report_status', {
        p_id: r.id, p_status: status, p_resolution: resolution || null, p_notes: notes || null,
      });
      toast('Signalement mis à jour.');
      reload();
    } catch (e) { toast(errText(e), true); }
  };

  // Dossier « mineur suspecté » encore ouvert : délai d'une heure après réception.
  const delay = (() => {
    if (r.reason !== 'mineur' || !r.created_at || (r.status !== 'pending' && r.status !== 'in_review')) return null;
    const left = 3600e3 - (Date.now() - new Date(r.created_at).getTime());
    const m = Math.max(1, Math.round(Math.abs(left) / 60000));
    const t = m < 60 ? `${m} min` : m < 2880 ? `${Math.floor(m / 60)} h` : `${Math.floor(m / 1440)} j`;
    return left > 0 ? { late: false, text: `Reste ${t}` } : { late: true, text: `Hors délai de ${t}` };
  })();
  const sev = SEVERITIES[r.severity];
  const st = STATUSES[r.status];
  const targetName = `${target.display_name || 'Sans nom'}${target.age ? `, ${target.age} ans` : ''}`;

  const head = [
    avatar(target.photo, true),
    h('div', { class: 'rp-head' },
      h('h3', { text: targetName }),
      h('div', { class: 'hint', text: `${REASONS[r.reason] || r.reason} · signalé ${ago(r.created_at)}` }),
      h('div', { class: 'rp-pills' },
        pill(sev?.[0] || r.severity, `${sev?.[1] || 'grey'} dot`),
        pill(st?.[0] || r.status, st?.[1]),
        delay ? pill(delay.text, `${delay.late ? 'red' : 'orange'} dot`) : null)),
  ];

  const body = [];

  if (r.reason === 'mineur') {
    body.push(h('div', { class: 'rp-alert' },
      h('b', {}, 'Mineur suspecté, délai 1 heure.'),
      h('span', {}, 'Suspendre au moindre doute sérieux, ne rien supprimer (preuves), transmettre aux autorités.')));
  }

  // 1. Le signalement
  body.push(h('div', { class: 'card' },
    h('h2', { text: 'Signalement' }),
    h('dl', { class: 'kv', style: { marginTop: '10px' } },
      h('dt', {}, 'Motif'), h('dd', { text: REASONS[r.reason] || r.reason }),
      h('dt', {}, 'Reçu le'), h('dd', { text: fmtFull(r.created_at) }),
      h('dt', {}, 'Déclarant'), h('dd', { text: r.reporter?.display_name || 'Compte supprimé' }),
      r.resolution ? h('dt', {}, 'Décision') : null,
      r.resolution ? h('dd', { text: RESOLUTIONS[r.resolution] || r.resolution }) : null),
    r.details
      ? h('div', { class: 'rp-desc' }, r.details)
      : h('p', { class: 'hint', style: { marginTop: '10px' } }, 'Aucune description fournie.'),
    r.match_id
      ? h('div', { class: 'rp-links' },
          h('button', { class: 'btn ghost sm', onclick: () => openConversation(r.match_id) }, 'Lire la conversation'))
      : null));

  // 2. Le compte visé
  body.push(h('div', { class: 'card' },
    h('h2', { text: 'Compte visé' }),
    h('dl', { class: 'kv', style: { marginTop: '10px' } },
      h('dt', {}, 'Compte'), h('dd', { text: [targetName, target.city].filter(Boolean).join(' · ') }),
      h('dt', {}, 'État'), h('dd', {},
        h('span', { style: { display: 'inline-flex', gap: '6px', flexWrap: 'wrap' } },
          target.is_banned ? pill('Banni', 'red') : null,
          target.shadowbanned ? pill('Masqué', 'orange') : null,
          !target.is_banned && !target.shadowbanned ? pill('Actif', 'green') : null)),
      h('dt', {}, 'Antécédents'), h('dd', { text: `${target.reports_count} signalement(s) au total` })),
    h('div', { class: 'rp-links' },
      h('button', { class: 'btn ghost sm', onclick: () => openUser(target.user_id, r.id) }, 'Ouvrir la fiche complète'))));

  // 3. Historique du dossier (dates connues du signalement)
  const events = [
    [r.created_at, 'Signalement reçu', r.reporter?.display_name ? `Déposé par ${r.reporter.display_name}` : null],
    r.handled_at ? [r.handled_at, st ? `Dossier ${st[0].toLowerCase()}` : 'Dossier traité', r.resolution ? (RESOLUTIONS[r.resolution] || r.resolution) : null] : null,
    r.csae_escalated_at ? [r.csae_escalated_at, 'Transmis aux autorités', null] : null,
  ].filter((e) => e && e[0]).sort((a, b) => new Date(a[0]) - new Date(b[0]));
  body.push(h('div', { class: 'card' },
    h('h2', { text: 'Historique' }),
    h('ul', { class: 'timeline', style: { marginTop: '8px' } },
      ...events.map(([when, label, sub]) => h('li', {},
        h('div', {}, h('b', { style: { fontWeight: '500' } }, label), sub ? h('span', { class: 'hint' }, ` · ${sub}`) : null),
        h('div', { class: 'when', text: fmtFull(when) }))))));

  // Décisions groupées en bas du tiroir, par gravité croissante.
  const decide = h('div', { class: 'rp-decide' },
    h('div', { class: 'rp-dhead' },
      h('b', {}, 'Décision'),
      h('span', { class: 'hint' }, 'Une sanction clôt les signalements ouverts contre ce compte.')),
    h('div', { class: 'rp-row' },
      h('span', { class: 'group-label' }, 'Dossier'),
      r.status === 'pending'
        ? h('button', { class: 'btn sm', onclick: () => setStatus('in_review') }, 'Prendre en charge')
        : null,
      h('button', {
        class: 'btn ghost sm',
        onclick: async () => {
          const v = await ask({
            title: 'Classer sans suite',
            text: 'À utiliser quand le signalement ne révèle aucune infraction.',
            confirmLabel: 'Classer',
            fields: [{ name: 'notes', label: 'Note interne', type: 'text' }],
          });
          if (v) setStatus('dismissed', 'aucune_action', v.notes);
        },
      }, 'Classer sans suite'),
      h('button', {
        class: 'btn ghost sm',
        onclick: async () => {
          const v = await ask({
            title: 'Marquer comme traité',
            confirmLabel: 'Enregistrer',
            fields: [
              {
                name: 'resolution', label: 'Décision prise', type: 'select', options: Object.entries(RESOLUTIONS)
                  .filter(([k]) => k !== 'signale_autorites')
                  .map(([value, label]) => ({ value, label })),
              },
              { name: 'notes', label: 'Note interne', type: 'text' },
            ],
          });
          if (v) setStatus('actioned', v.resolution, v.notes);
        },
      }, 'Marquer traité')),
    h('div', { class: 'rp-row' },
      h('span', { class: 'group-label' }, 'Compte visé'),
      h('button', { class: 'btn ghost sm', onclick: () => actWarn(target.user_id, r.id, reload) }, 'Avertir'),
      h('button', {
        class: 'btn ghost sm',
        onclick: () => actShadowban(target.user_id, !target.shadowbanned, reload),
      }, target.shadowbanned ? 'Ne plus masquer' : 'Masquer le compte'),
      target.is_banned
        ? h('button', { class: 'btn ghost sm', onclick: () => actUnban(target.user_id, reload) }, 'Lever la sanction')
        : h('button', { class: 'btn danger sm', onclick: () => actBan(target.user_id, r.id, reload) }, 'Suspendre ou bannir')));

  if (r.reason === 'mineur') {
    body.push(h('div', { class: 'card' },
      h('h2', { text: 'Transmission aux autorités' }),
      h('p', { class: 'hint' },
        'En cas de soupçon sérieux, déposer auprès des autorités (NCMEC, police, procureur) puis noter la référence ici.'),
      r.csae_escalated_at
        ? h('div', { class: 'callout', style: { marginTop: '12px' } },
            h('b', {}, 'Déjà transmis '), `le ${fmtFull(r.csae_escalated_at)}.`)
        : h('div', { class: 'btn-row', style: { marginTop: '12px' } },
            h('button', {
              class: 'btn danger sm',
              onclick: async () => {
                const v = await ask({
                  title: 'Transmettre aux autorités',
                  text: 'Confirme que le signalement a été déposé auprès des autorités compétentes.',
                  confirmLabel: 'Confirmer la transmission',
                  danger: true,
                  fields: [{ name: 'ref', label: 'Référence du dépôt', type: 'text', required: true, placeholder: 'Ex. NCMEC-2026-000123' }],
                });
                if (!v) return;
                try {
                  await rpc('admin_escalate_csae', { p_id: r.id, p_ref: v.ref });
                  toast('Transmission enregistrée.');
                  reload();
                } catch (e) { toast(errText(e), true); }
              },
            }, 'Enregistrer la transmission'))));
  }

  body.push(decide);
  openDrawer(head, body);
}
