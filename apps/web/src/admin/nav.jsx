// Backoffice Zola : plan du menu (refonte du 15/12/2026).
//
// Le menu latéral ne montre que des SECTIONS (7 entrées). Chaque section
// regroupe des pages, affichées en onglets sous le titre. La première page de
// la liste est celle qu'ouvre un clic dans le menu.

// Libellé de chaque page : titre de l'onglet et de l'onglet du navigateur.
export const PAGE_LABELS = {
  dashboard: 'Accueil',
  safety: 'Sécurité des enfants',
  reports: 'Signalements',
  verifications: 'Vérifications',
  photos: 'Photos',
  users: 'Membres',
  departures: 'Départs',
  conversation: 'Conversations',
  testers: 'Testeurs',
  messages: 'Messages Zola',
  events: 'Soirées',
  partners: 'Partenaires',
  blog: 'Blog',
  mail: 'Courrier',
  mailing: 'Mails groupés',
  waitlist: "Liste d'attente",
  registry: 'Registre des réglages',
  team: 'Administrateurs',
  audit: 'Journal des actions',
  economy: 'Économie',
  nudges: 'Relances',
  guide: 'Guide de modération',
};

// Compteur affiché à côté d'un onglet : clé de ui.counts (counts.jsx).
export const PAGE_COUNT = {
  safety: 'safety', reports: 'reports', verifications: 'verif', photos: 'photos',
  partners: 'partners', mail: 'mail',
};

// Tracés d'icônes 24 × 24, trait fin.
const I = {
  home: '<path d="M3 10.5L12 3l9 7.5V21h-6v-6H9v6H3z"/>',
  inbox: '<path d="M4 13h4l2 3h4l2-3h4"/><path d="M4 13l2-8h12l2 8v6H4z"/>',
  members: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0113 0M16 4.5a3.5 3.5 0 010 7M18 14a5 5 0 013.5 6"/>',
  events: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  content: '<path d="M5 4h10l4 4v12H5z"/><path d="M9 12h6M9 16h4"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1"/>',
};

export const SECTIONS = [
  { id: 'home', label: 'Accueil', icon: I.home, pages: ['dashboard'] },
  { id: 'moderation', label: 'Modération', icon: I.inbox, pages: ['safety', 'reports', 'verifications', 'photos'] },
  { id: 'members', label: 'Membres', icon: I.members, pages: ['users', 'departures', 'conversation', 'testers', 'messages'] },
  { id: 'events', label: 'Soirées', icon: I.events, pages: ['events', 'partners'] },
  { id: 'content', label: 'Contenu', icon: I.content, pages: ['blog'] },
  { id: 'mail', label: 'Courrier', icon: I.mail, pages: ['mail', 'mailing', 'waitlist'] },
  { id: 'settings', label: 'Paramètres', icon: I.settings, pages: ['registry', 'team', 'audit', 'economy', 'nudges', 'guide'], bottom: true },
];

export const sectionOf = (page) => SECTIONS.find((s) => s.pages.includes(page)) || SECTIONS[0];
