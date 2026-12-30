// Recherche de l'en-tête : elle cherche toujours dans la page ouverte.
//   server : la liste vient de la base, limitée à 100 lignes. La recherche
//            repart donc vers la base (Utilisateurs, Signalements).
//   items  : sinon on filtre ce qui est affiché. Par défaut les lignes des
//            tableaux ; certaines pages listent des cartes ou du texte.
// Pas de recherche sur le tableau de bord : il n'y a rien à y chercher.
import { state } from './core.jsx';

export const SEARCH = {
  dashboard: null,
  safety: { placeholder: 'Chercher un dossier (pseudo, motif)' },
  reports: {
    placeholder: 'Chercher un signalement (pseudo)',
    value: () => state.reportFilter.search,
    server: (q) => { state.reportFilter.search = q; },
  },
  verifications: { placeholder: 'Chercher une vérification (pseudo)', items: '.grid > .card' },
  photos: { placeholder: 'Chercher une photo (pseudo)', items: '.grid > .card' },
  users: {
    placeholder: 'Chercher un membre (pseudo, e-mail, DW-…)',
    value: () => state.userFilter.search,
    server: (q) => { state.userFilter.search = q; },
  },
  departures: { placeholder: 'Chercher un départ (pseudo, e-mail, DW-…)' },
  conversation: { placeholder: 'Chercher dans les signalements avec conversation' },
  events: { placeholder: 'Chercher une soirée (nom, lieu)' },
  partners: { placeholder: 'Chercher un partenaire (lieu, ville, contact)' },
  blog: { placeholder: 'Chercher un article' },
  mail: { placeholder: 'Chercher un message (expéditeur, objet, texte)', items: '.mx-item' },
  waitlist: { placeholder: 'Chercher une adresse e-mail' },
  messages: { placeholder: 'Chercher un message' },
  testers: undefined,
  team: { placeholder: 'Chercher un administrateur' },
  audit: { placeholder: 'Chercher une action (auteur, compte, motif)' },
  guide: { placeholder: 'Chercher dans le guide', items: '.doc > p, .doc li, .doc tbody tr' },
  economy: { placeholder: 'Chercher un réglage ou une opération' },
  nudges: { placeholder: 'Chercher' },
};

const fold = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const $ = (id) => document.getElementById(id);

// Filtre ce qui est affiché dans la page. Un message remplace la liste quand
// plus rien ne correspond.
export function applyLocalSearch() {
  const cfg = SEARCH[state.page];
  const root = $('page-root');
  const input = $('tb-search-input');
  if (!root || !input) return;
  root.querySelector('.search-empty')?.remove();
  if (!cfg || cfg.server) return;
  const q = fold(input.value.trim());
  const items = [...root.querySelectorAll(cfg.items || 'tbody tr')];
  let shown = 0;
  for (const el of items) {
    const hit = !q || fold(el.textContent).includes(q);
    el.classList.toggle('search-hidden', !hit);
    if (hit) shown += 1;
  }
  // Un tableau dont toutes les lignes sont masquées ne garde pas ses titres
  // de colonnes à vide.
  for (const table of root.querySelectorAll('table')) {
    const visible = table.querySelector('tbody tr:not(.search-hidden)');
    table.querySelector('thead')?.classList.toggle('search-hidden', !!q && !visible);
  }
  if (q && items.length && !shown) {
    const div = document.createElement('div');
    div.className = 'search-empty';
    div.textContent = `Aucun résultat pour « ${input.value.trim()} » dans cette page.`;
    root.prepend(div);
  }
}

// Prépare la barre pour la page ouverte : texte d'aide, valeur, visibilité.
export function setupSearch(page, keepQuery) {
  const cfg = SEARCH[page];
  const input = $('tb-search-input');
  document.body.classList.toggle('has-search', !!cfg);
  if (!cfg || !input) return;
  if (cfg.server) input.value = cfg.value() || '';
  else if (!keepQuery) input.value = '';
}
