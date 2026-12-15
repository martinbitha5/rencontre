// Backoffice Zola : Modération : signalements, sécurité des enfants, vérifications, photos.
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

function reportRow(r) {
  return h('tr', { class: 'clickable', onclick: () => openReport(r) },
    h('td', { 'data-l': 'Gravité' }, pill(SEVERITIES[r.severity]?.[0] || r.severity, SEVERITIES[r.severity]?.[1])),
    h('td', { 'data-l': 'Motif', text: REASONS[r.reason] || r.reason }),
    h('td', { 'data-l': 'Visé' }, h('div', { class: 'who-cell' }, avatar(r.reported.photo),
      h('div', {},
        h('div', { class: 'nm', text: r.reported.display_name || 'Sans nom' }),
        h('div', { class: 'meta' },
          [r.reported.age ? `${r.reported.age} ans` : null, r.reported.city].filter(Boolean).join(' · '),
          r.reported.reports_count > 1 ? ` · ${r.reported.reports_count} signalements` : '')))),
    h('td', { 'data-l': 'Compte' },
      r.reported.is_banned ? pill('Banni', 'red') : null,
      r.reported.shadowbanned ? pill('Masqué', 'orange') : null,
      !r.reported.is_banned && !r.reported.shadowbanned ? h('span', { class: 'hint' }, 'Actif') : null),
    h('td', { 'data-l': 'Déclarant', class: 'hint', text: r.reporter?.display_name || 'Compte supprimé' }),
    h('td', { 'data-l': 'Reçu', class: 'hint', text: ago(r.created_at) }),
    h('td', { 'data-l': 'Statut' }, pill(STATUSES[r.status]?.[0] || r.status, STATUSES[r.status]?.[1])));
}

function reportTable(items) {
  if (!items.length) return empty('Aucun signalement dans cette file.');
  return h('div', { class: 'table-wrap' },
    h('table', {},
      h('thead', {}, h('tr', {},
        h('th', {}, 'Gravité'), h('th', {}, 'Motif'), h('th', {}, 'Compte visé'),
        h('th', {}, 'État du compte'), h('th', {}, 'Déclarant'), h('th', {}, 'Reçu'), h('th', {}, 'Statut'))),
      h('tbody', {}, ...items.map(reportRow))));
}

export async function pageReports(root) {
  const f = state.reportFilter;

  const chips = [
    ['open', 'Ouverts'],
    ['pending', 'En attente'],
    ['in_review', 'En cours'],
    ['closed', 'Clos'],
    [null, 'Tous'],
  ].map(([value, label]) => h('button', {
    class: `chip${f.status === value ? ' on' : ''}`,
    onclick: () => { f.status = value; go('reports'); },
  }, label));

  const reasonSelect = h('select', {
    style: { maxWidth: '220px' },
    onchange: (e) => { f.reason = e.target.value || null; go('reports'); },
  },
    h('option', { value: '' }, 'Tous les motifs'),
    ...Object.entries(REASONS).map(([v, l]) => h('option', { value: v, selected: f.reason === v }, l)));

  const data = await rpc('admin_list_reports', {
    p_status: f.status, p_severity: f.severity, p_reason: f.reason,
    p_search: f.search || null, p_limit: 100, p_offset: 0,
  });

  root.append(
    h('p', { class: 'page-intro' },
      "Tous les signalements déposés depuis l'application. Les cas « mineur suspecté » remontent automatiquement en tête et sont aussi listés dans Sécurité des enfants."),
    h('div', { class: 'chips' }, ...chips),
    h('div', { class: 'form-row' },
      h('div', { style: { flex: '0 0 auto' } }, reasonSelect),
      h('div', { class: 'hint', style: { flex: '1', textAlign: 'right' } }, `${data.total} résultat(s)`)),
    h('div', { class: 'card' }, reportTable(data.items)));
}

export async function pageSafety(root) {
  const data = await rpc('admin_list_reports', {
    p_status: null, p_severity: null, p_reason: 'mineur',
    p_search: null, p_limit: 200, p_offset: 0,
  });
  const open = data.items.filter((r) => r.status === 'pending' || r.status === 'in_review');
  const done = data.items.filter((r) => r.status !== 'pending' && r.status !== 'in_review');

  root.append(
    h('p', { class: 'page-intro' },
      "Zola est interdit aux moins de 18 ans. Cette file regroupe tout ce qui touche à la présence d'un mineur ou à l'exploitation d'un enfant. C'est la seule file avec un délai imposé : une heure."),
    h('div', { class: 'callout red', style: { marginBottom: '16px' } },
      h('b', {}, 'Procédure. '),
      "1. Suspendre le compte visé dès qu'il y a doute sérieux, sans attendre la preuve. ",
      "2. Ne supprimer ni photos ni messages : ce sont les preuves. ",
      "3. Transmettre aux autorités et enregistrer la référence du dépôt. ",
      "4. Une fois la transmission faite, supprimer le compte. ",
      h('a', { href: 'securite-enfants.html', target: '_blank', rel: 'noopener' }, 'Politique publique de Zola')),
    h('div', { class: 'grid k4', style: { marginBottom: '16px' } },
      statCard('En attente de traitement', num(open.length), 'Délai cible : 1 heure', open.length ? 'alert' : 'good'),
      statCard('Transmis aux autorités', num(data.items.filter((r) => r.csae_escalated_at).length)),
      statCard('Total historique', num(data.total)),
      statCard('Référent sécurité enfants', 'Martin Bitha', 'securite@zola-rdc.com')),
    h('div', { class: 'card' },
      h('h2', { text: 'À traiter' }),
      h('p', { class: 'hint' }, 'Priorité absolue sur toute autre tâche de modération.'),
      h('div', { style: { marginTop: '12px' } }, reportTable(open))),
    h('div', { class: 'card' },
      h('h2', { text: 'Dossiers clos' }),
      h('div', { style: { marginTop: '12px' } }, done.length ? reportTable(done) : empty('Aucun dossier clos.'))));
}

// Tranches d'âge du filtre Utilisateurs : [âge min, âge max], bornes incluses.
// Les clés doivent rester celles que renvoie by_age (migration 109).
const GESTURES = {
  main_ouverte: 'Main ouverte à côté du visage',
  pouce_leve: 'Pouce levé près de la joue',
  signe_v: 'Deux doigts levés, le signe V',
  main_joue: 'Main posée sur la joue',
  main_sur_tete: 'Main posée sur le haut de la tête',
  trois_doigts: 'Trois doigts levés',
  index_leve: 'Index levé vers le plafond',
  paume_face: 'Paume tournée vers la caméra',
};

// Le selfie vit dans un bucket privé : il faut une URL signée, valable le temps
// de l'examen. Elle n'est générée que pour un compte administrateur (policy
// storage), jamais partagée.
// Une seule requête pour toute la page. Un selfie déjà supprimé ne renvoie pas
// d'URL : la carte affiche alors « Selfie supprimé ».
async function selfieUrls(paths) {
  const list = paths.filter(Boolean);
  if (!list.length) return new Map();
  if (isPreview()) return new Map(list.filter((p) => p.startsWith('http')).map((p) => [p, p]));
  const { data } = await supabase.storage.from('verifications').createSignedUrls(list, 600);
  return new Map((data || []).filter((d) => d.signedUrl && !d.error).map((d) => [d.path, d.signedUrl]));
}

// Comparaison plein écran : le selfie à gauche, les photos du profil à droite,
// en grand et à la même hauteur. Un clic sur une image la grossit à l'endroit
// visé, pour comparer un détail (grain de beauté, oreilles, ligne des cheveux).
// Un clic sur une image la grossit à l'endroit visé, pour comparer un détail
// (grain de beauté, oreilles, ligne des cheveux).
function ZoomStage({ src, alt, resetKey }) {
  const [zoomed, setZoomed] = useState(false);
  const [origin, setOrigin] = useState('50% 50%');
  useEffect(() => { setZoomed(false); }, [resetKey]);
  const aim = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    setOrigin(`${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`);
  };
  return h('div', {
    class: `cmp-stage${zoomed ? ' zoomed' : ''}`,
    onclick: (e) => { aim(e); setZoomed(!zoomed); },
    onmousemove: (e) => { if (zoomed) aim(e); },
  }, h('img', { src, alt, style: { transformOrigin: origin } }));
}

// Image 3D du geste (Fluent Emoji, voir public/img/gestures/CREDITS.txt) :
// la même que celle que la personne a vue dans l'app avant son selfie.
const GESTURE_FILES = {
  main_ouverte: 'main_ouverte', pouce_leve: 'pouce_leve', signe_v: 'signe_v',
  main_joue: 'main_joue', main_sur_tete: 'paume_face', trois_doigts: 'trois_doigts',
  index_leve: 'index_leve', paume_face: 'paume_face',
};
function gestureImg(code, size) {
  const file = GESTURE_FILES[code];
  if (!file) return null;
  return h('img', {
    src: `/img/gestures/${file}.png`, alt: '', width: size, height: size,
    style: { width: `${size}px`, height: `${size}px`, objectFit: 'contain', flexShrink: '0' },
  });
}

export function Compare({ selfie, photos, name, gesture, gestureCode, pending, onDecide }) {
  const [idx, setIdx] = useState(0);
  const show = (i) => { if (photos.length) setIdx((i + photos.length) % photos.length); };
  const close = () => set({ compare: null });

  useEffect(() => {
    const onKey = (e) => {
      if (document.querySelector('.modal-wrap')) return; // une confirmation est ouverte
      if (e.key === 'Escape') { e.stopImmediatePropagation(); close(); }
      else if (e.key === 'ArrowRight') setIdx((i) => (photos.length ? (i + 1) % photos.length : 0));
      else if (e.key === 'ArrowLeft') setIdx((i) => (photos.length ? (i - 1 + photos.length) % photos.length : 0));
    };
    const prevOverflow = document.body.style.overflow;
    document.addEventListener('keydown', onKey, true);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  const decide = async (approve) => { if (await onDecide(approve)) close(); };
  const many = photos.length > 1;
  const selfieStage = selfie
    ? h(ZoomStage, { src: selfie, alt: 'Selfie envoyé' })
    : h('div', { class: 'cmp-stage cmp-empty' }, 'Selfie supprimé après examen');
  const photoStage = photos.length
    ? h(ZoomStage, { src: photos[idx], alt: 'Photo du profil', resetKey: idx })
    : h('div', { class: 'cmp-stage cmp-empty' }, 'Aucune photo de profil.');
  const counter = h('span', { class: 'cmp-count', text: photos.length ? `${idx + 1} / ${photos.length}` : '' });
  const thumbs = photos.map((url, i) => h('button', {
    class: `cmp-thumb${i === idx ? ' on' : ''}`, title: `Photo ${i + 1}`, onclick: () => show(i),
  }, sharpImg(url, 56, 70)));

  return h('div', { class: 'cmp-wrap', role: 'dialog', 'aria-label': `Comparer ${name}` },
    h('div', { class: 'cmp-top' },
      h('div', { class: 'cmp-title' },
        h('b', { text: name }),
        h('span', { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
          gestureImg(gestureCode, 34),
          h('span', {}, h('span', { class: 'cmp-muted' }, 'Geste demandé '), gesture))),
      h('button', { class: 'cmp-close', title: 'Fermer (Échap)', onclick: close }, '×')),
    h('div', { class: 'cmp-panes' },
      h('section', { class: 'cmp-pane' },
        h('div', { class: 'cmp-label' }, 'Selfie envoyé'),
        selfieStage),
      h('section', { class: 'cmp-pane' },
        h('div', { class: 'cmp-label' }, 'Photos du profil ', counter),
        h('div', { class: 'cmp-photo' },
          photoStage,
          many ? h('button', { class: 'cmp-nav prev', title: 'Photo précédente', onclick: () => show(idx - 1) }, '‹') : null,
          many ? h('button', { class: 'cmp-nav next', title: 'Photo suivante', onclick: () => show(idx + 1) }, '›') : null),
        many ? h('div', { class: 'cmp-thumbs' }, ...thumbs) : null)),
    h('div', { class: 'cmp-bottom' },
      h('span', { class: 'cmp-muted' }, 'Cliquez sur une image pour zoomer. Flèches pour changer de photo.'),
      pending
        ? h('div', { class: 'btn-row' },
            h('button', { class: 'btn danger', onclick: () => decide(false) }, 'Refuser'),
            h('button', { class: 'btn', onclick: () => decide(true) }, 'Valider'))
        : null));
}

function openCompare(props) { set({ compare: props }); }

export async function pageVerifications(root) {
  const status = state.verifFilter || 'pending';
  const data = await rpc('admin_list_verifications', { p_status: status, p_limit: 60, p_offset: 0 });
  const urls = await selfieUrls(data.items.map((v) => v.selfie_path));

  const chips = [
    ['pending', 'À traiter'],
    ['approved', 'Validées'],
    ['rejected', 'Refusées'],
    ['', 'Toutes'],
  ].map(([value, label]) => h('button', {
    class: `chip${status === value ? ' on' : ''}`,
    onclick: () => { state.verifFilter = value; go('verifications'); },
  }, label));

  const cards = await Promise.all(data.items.map(async (v) => {
    const u = v.user;
    const url = urls.get(v.selfie_path) || null;
    const photos = u.photos.map((p) => photoUrl(p)).filter(Boolean);
    const gesture = GESTURES[v.gesture] || v.gesture;

    const decide = async (approve) => {
      const v2 = await ask({
        title: approve ? 'Valider la vérification' : 'Refuser la vérification',
        text: approve
          ? `Le badge « vérifié » sera posé sur le profil de ${u.display_name || 'ce compte'}. Le selfie est supprimé dans la foulée.`
          : "La personne verra le motif et pourra recommencer. Restez factuel : c'est un texte qu'elle lit.",
        confirmLabel: approve ? 'Valider' : 'Refuser',
        danger: !approve,
        fields: approve ? [] : [{
          name: 'reason', label: 'Motif', type: 'text', required: true,
          placeholder: 'Visage peu visible, geste non reproduit, photo floue...',
        }],
      });
      if (!v2) return false;
      try {
        await rpc('admin_review_verification', { p_id: v.id, p_approve: approve, p_reason: v2.reason || null });
        // Le selfie part maintenant : la décision est prise, la donnée
        // biométrique n'a plus de raison d'exister. La RPC ne renvoie pas le
        // chemin et sa suppression SQL dans storage.objects est refusée par
        // Supabase : c'est donc ici, avec le chemin déjà connu, qu'on l'efface.
        if (v.selfie_path) {
          const { error } = await supabase.storage.from('verifications').remove([v.selfie_path]);
          if (error) toast("Décision enregistrée, mais le selfie n'a pas pu être supprimé.", true);
        }
        toast(approve ? 'Profil vérifié.' : 'Demande refusée.');
        go('verifications');
        return true;
      } catch (e) { toast(errText(e), true); return false; }
    };

    const compare = () => openCompare({
      selfie: url, photos, gesture, gestureCode: v.gesture,
      name: `${u.display_name || 'Sans nom'}${u.age ? `, ${u.age} ans` : ''}`,
      pending: v.status === 'pending',
      onDecide: decide,
    });

    return h('div', { class: 'card' },
      h('div', { style: { display: 'flex', gap: '14px', alignItems: 'flex-start', flexWrap: 'wrap' } },
        h('div', {},
          h('div', { class: 'hint', style: { marginBottom: '4px', fontWeight: '700' } }, 'Selfie envoyé'),
          url
            ? h('img', {
                src: url, alt: 'Selfie envoyé', title: 'Voir en plein écran', onclick: compare,
                style: { width: '170px', height: '215px', objectFit: 'cover', borderRadius: '12px', background: '#f7e4ee', cursor: 'zoom-in' },
              })
            : h('div', {
                class: 'hint',
                style: {
                  width: '170px', height: '215px', borderRadius: '12px', background: '#faf1f6',
                  display: 'grid', placeItems: 'center', textAlign: 'center', padding: '10px',
                },
              }, 'Selfie supprimé après examen')),
        h('div', { style: { flex: '1 1 260px', minWidth: 0 } },
          h('div', { class: 'hint', style: { marginBottom: '4px', fontWeight: '700' } }, 'Photos du profil'),
          h('div', { class: 'photo-strip' },
            ...(photos.length
              ? photos.slice(0, 4).map((p) => sharpImg(p, 104, 132, {
                  title: 'Voir en plein écran', onclick: compare,
                  style: { width: '104px', height: '132px', objectFit: 'cover', borderRadius: '10px', background: '#f7e4ee', cursor: 'zoom-in' },
                }))
              : [h('span', { class: 'hint' }, 'Aucune photo de profil.')])))),

      h('div', { style: { marginTop: '14px' } },
        h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' } },
          h('b', { text: `${u.display_name || 'Sans nom'}${u.age ? `, ${u.age} ans` : ''}` }),
          u.city ? h('span', { class: 'hint', text: u.city }) : null,
          u.is_verified ? pill('Déjà vérifié', 'green') : null,
          u.is_banned ? pill('Banni', 'red') : null,
          v.status === 'approved' ? pill('Validée', 'green') : null,
          v.status === 'rejected' ? pill('Refusée', 'grey') : null),
        h('div', { class: 'hint', style: { marginTop: '2px' } },
          `Demande reçue ${ago(v.created_at)}`,
          v.reviewed_at ? ` · traitée ${ago(v.reviewed_at)}` : ''),
        h('div', { class: 'callout', style: { marginTop: '10px', display: 'flex', alignItems: 'center', gap: '10px' } },
          gestureImg(v.gesture, 44),
          h('span', {}, h('b', {}, 'Geste demandé : '), gesture)),
        v.reject_reason
          ? h('div', { class: 'hint', style: { marginTop: '8px' } }, `Motif du refus : ${v.reject_reason}`)
          : null,
        h('div', { class: 'btn-row', style: { marginTop: '12px' } },
          h('button', { class: 'btn ghost sm', onclick: compare }, 'Comparer en plein écran'),
          h('button', { class: 'btn ghost sm', onclick: () => openUser(u.user_id) }, 'Fiche du compte'),
          v.status === 'pending' ? h('button', { class: 'btn sm', onclick: () => decide(true) }, 'Valider') : null,
          v.status === 'pending' ? h('button', { class: 'btn danger sm', onclick: () => decide(false) }, 'Refuser') : null)));
  }));

  root.append(
    h('p', { class: 'page-intro' },
      "La personne prend un selfie en reproduisant un geste tiré au sort par l'application. Comparez-le aux photos du profil : c'est le même visage, et le geste est bien celui demandé ? Alors validez. Le selfie est supprimé dès la décision, on ne conserve pas de données biométriques."),
    h('div', { class: 'chips' }, ...chips),
    h('p', { class: 'hint', style: { marginBottom: '12px' } },
      `${data.total} demande(s) · ${data.pending} en attente`),
    cards.length ? h('div', { class: 'grid' }, ...cards) : h('div', { class: 'card' }, empty('Aucune demande dans cette file.')));
}

export async function pagePhotos(root) {
  const data = await rpc('admin_list_photos', { p_status: state.photoFilter, p_limit: 120, p_offset: 0 });

  const chips = [
    [null, 'Toutes'],
    ['flagged', 'Signalées'],
    ['approved', 'Validées'],
  ].map(([value, label]) => h('button', {
    class: `chip${state.photoFilter === value ? ' on' : ''}`,
    onclick: () => { state.photoFilter = value; go('photos'); },
  }, label));

  const toggleFlag = async (p) => {
    try {
      await rpc('admin_flag_photo', { p_photo_id: p.id, p_status: p.status === 'flagged' ? 'approved' : 'flagged' });
      toast(p.status === 'flagged' ? 'Photo validée.' : 'Photo signalée.');
      go('photos');
      return true;
    } catch (e) { toast(errText(e), true); return false; }
  };
  // Toutes les photos de la page dans la visionneuse, avec leurs actions.
  const viewerItems = data.items.map((p) => ({
    url: photoUrl(p.path),
    title: p.display_name || 'Sans nom',
    sub: [p.age ? `${p.age} ans` : '', `ajoutée ${ago(p.created_at)}`, p.status === 'flagged' ? 'signalée' : ''].filter(Boolean).join(' · '),
    actions: [
      { label: 'Fiche', run: () => { openUser(p.user_id); return true; } },
      { label: p.status === 'flagged' ? 'Valider' : 'Signaler', run: () => toggleFlag(p) },
      { label: 'Supprimer', cls: 'danger', run: () => new Promise((res) => {
        actDeletePhoto(p.id, () => { go('photos'); res(true); }).then(() => res(false));
      }) },
    ],
  }));

  const cards = data.items.map((p, i) => h('div', { class: 'card', style: { padding: '10px' } },
    photoButton(photoUrl(p.path), 280, 190, () => openPhotoViewer(viewerItems, i), {
      style: { width: '100%', height: '190px', objectFit: 'cover', borderRadius: '10px', background: '#f7e4ee' },
    }),
    h('div', { style: { marginTop: '8px', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } },
      h('b', { style: { fontSize: '.85rem' }, text: p.display_name || 'Sans nom' }),
      p.age ? h('span', { class: 'hint', text: `${p.age} ans` }) : null,
      p.is_banned ? pill('Banni', 'red') : null,
      p.status === 'flagged' ? pill('Signalée', 'orange') : null,
      p.open_reports ? pill(`${p.open_reports} signalement(s)`, 'red') : null),
    h('div', { class: 'hint', style: { marginTop: '2px' }, text: `Ajoutée ${ago(p.created_at)}` }),
    h('div', { class: 'btn-row', style: { marginTop: '10px' } },
      h('button', { class: 'btn ghost sm', onclick: () => openUser(p.user_id) }, 'Fiche'),
      h('button', { class: 'btn ghost sm', onclick: () => toggleFlag(p) }, p.status === 'flagged' ? 'Valider' : 'Signaler'),
      h('button', { class: 'btn danger sm', onclick: () => actDeletePhoto(p.id, () => go('photos')) }, 'Supprimer'))));

  root.append(
    h('p', { class: 'page-intro' },
      "Les photos les plus récentes en premier. Cliquez sur une photo pour la voir entière, en grand. Marquez « signalée » ce qui demande un deuxième avis, supprimez ce qui viole les règles. La suppression retire aussi le fichier du stockage."),
    h('div', { class: 'chips' }, ...chips),
    h('p', { class: 'hint', style: { marginBottom: '12px' } }, `${data.total} photo(s)`),
    data.items.length
      ? h('div', { class: 'grid k4' }, ...cards)
      : h('div', { class: 'card' }, empty('Aucune photo.')));
}
