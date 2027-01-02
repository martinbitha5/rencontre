// Données fictives de l'aperçu local du backoffice (/admin?apercu, en
// `npm run dev` seulement). Jamais incluses dans le site construit.
const day = (i) => new Date(Date.now() - (13 - i) * 864e5).toISOString().slice(0, 10);
const series = Array.from({ length: 14 }, (_, i) => ({
  day: day(i),
  signups: [0, 1, 0, 2, 1, 0, 3, 1, 2, 4, 1, 0, 2, 3][i],
  reports: [0, 0, 1, 0, 0, 2, 0, 1, 0, 0, 1, 0, 0, 1][i],
}));

const PREVIEW = {
  my_admin_role: 'owner',
  admin_dashboard: {
    reports: { pending: 3, in_review: 1, oldest_pending_hours: 5, critical_open: 1 },
    users: { total: 148, onboarded: 131, active_24h: 37, new_24h: 4, banned: 2, shadowbanned: 1, premium: 0 },
    safety: { csae_open: 1, photos_flagged: 2, bans_7d: 1, warnings_7d: 3, blocks_7d: 5 },
    activity: { swipes_24h: 412, matches_24h: 26, messages_24h: 318, photos_total: 512, events_active: 1 },
    economy: { coins_circulating: 0, spent_7d: 0, recharges_7d: 0, event_revenue_7d: 0 },
    series,
  },
  admin_list_verifications: { pending: 2, items: [] },
  admin_mailing_counts: { 0: 88, 3: 60, 7: 37, 14: 12, 30: 1 },
  admin_create_mailing: { id: 2 },
  admin_list_mailings: [],
  admin_inbound_mail_counts: { new: 4, securite_new: 0 },
  admin_list_waitlist: { total: 121, week: 9, items: [] },
};

const ago = (h) => new Date(Date.now() - h * 36e5).toISOString();
const people = [
  ['Grace M.', 24, 'Kinshasa', 'femme'], ['Patrick K.', 29, 'Lubumbashi', 'homme'],
  ['Merveille T.', 22, 'Kinshasa', 'femme'], ['Jonathan B.', 31, 'Goma', 'homme'],
  ['Sarah N.', 27, 'Kinshasa', 'femme'], ['Cédric L.', 26, 'Matadi', 'homme'],
];
const user = (i, extra = {}) => ({
  user_id: `u${i}`, display_name: people[i][0], age: people[i][1], city: people[i][2], gender: people[i][3],
  public_id: `DW-${48210 + i}`, photo: null, is_banned: false, shadowbanned: false, is_verified: i % 2 === 0,
  warnings_count: 0, open_reports: 0, reports_count: 0, created_at: ago(24 * (i + 2)), last_active_at: ago(i + 1), ...extra,
});

Object.assign(PREVIEW, {
  admin_list_reports: {
    total: 4,
    items: [
      { id: 'r1', severity: 'critical', reason: 'mineur', status: 'pending', created_at: ago(1), reported: user(2, { reports_count: 2 }), reporter: { display_name: 'Patrick K.' } },
      { id: 'r2', severity: 'high', reason: 'harcelement', status: 'pending', created_at: ago(5), reported: user(3, { reports_count: 1 }), reporter: { display_name: 'Grace M.' } },
      { id: 'r3', severity: 'normal', reason: 'faux_profil', status: 'in_review', created_at: ago(9), reported: user(5), reporter: { display_name: 'Sarah N.' } },
      { id: 'r4', severity: 'normal', reason: 'contenu_inapproprie', status: 'pending', created_at: ago(20), reported: user(1), reporter: null },
    ],
  },
  admin_list_users: {
    total: 6,
    items: people.map((_, i) => user(i, i === 3 ? { warnings_count: 1, open_reports: 1 } : i === 5 ? { shadowbanned: true } : {})),
  },
  admin_list_inbound_mail: {
    items: [
      { id: 'm1', category: 'partenaires', status: 'new', from_name: 'Le Bar Matonge', from_address: 'contact@barmatonge.cd', subject: 'Soirée Zola le 12 décembre', body_preview: 'Bonjour, nous aimerions organiser une soirée avec vous.', received_at: ago(2) },
      { id: 'm2', category: 'support', status: 'new', from_name: 'Grace M.', from_address: 'grace@example.com', subject: 'Je ne reçois pas le code', body_preview: 'Le SMS ne vient pas.', received_at: ago(6) },
      { id: 'm3', category: 'contact', status: 'handled', from_name: 'Radio Okapi', from_address: 'redaction@example.com', subject: 'Demande d\'interview', body_preview: 'Bonjour à l\'équipe.', received_at: ago(30), handled_by_email: 'equipe@zola-rdc.com', note: 'Répondu' },
    ],
  },
  admin_list_audit: {
    items: [
      { action: 'warn_user', actor: 'equipe@zola-rdc.com', created_at: ago(3), target_name: 'Jonathan B.', target_user_id: 'u3', reason: 'Messages insistants', metadata: {} },
      { action: 'review_verification', actor: 'equipe@zola-rdc.com', created_at: ago(7), target_name: 'Grace M.', target_user_id: 'u0', reason: null, metadata: { approved: true } },
    ],
  },
  // Photos fictives : images du site, pour essayer la visionneuse.
  admin_list_photos: {
    total: 4,
    items: ['profil', 'match', 'soiree', 'intentions'].map((n, i) => ({
      id: `ph${i}`, user_id: `u${i}`, path: `${location.origin}/img/scene-${n}-928.webp`,
      display_name: people[i][0], age: people[i][1], status: i === 1 ? 'flagged' : 'approved',
      is_banned: false, open_reports: i === 1 ? 1 : 0, created_at: ago(5 * i + 2),
    })),
  },
  admin_list_admins: [
    { user_id: 'a1', email: 'equipe@zola-rdc.com', full_name: 'Équipe Zola', role: 'owner', is_active: true, last_sign_in_at: ago(1) },
  ],
});
PREVIEW.admin_list_waitlist = {
  total: 121, week: 9,
  items: Array.from({ length: 8 }, (_, i) => ({ id: i + 1, email: `inscrit${i + 1}@example.com`, platform: ['android', 'ios', null][i % 3], source: 'site', created_at: ago(10 * i + 1), welcome_sent_at: ago(10 * i), notified_at: null })),
};

// Messages de l'équipe Zola (migrations 092 et 099).
PREVIEW.admin_get_team_inbox_delay = 24;
PREVIEW.admin_list_team_messages = [
  { id: 3, user_id: null, body: 'Ce week-end, l’entrée à la soirée Zola du Fleuve Congo est offerte aux 50 premiers. Scanne le QR code à l’accueil !', created_at: ago(2), cta_label: 'J’en profite', cta_url: '/scan', offer_title: 'Entrée offerte ce samedi', offer_image_url: `${location.origin}/img/scene-soiree-928.webp`, expires_at: new Date(Date.now() + 3 * 864e5).toISOString(), for_newcomers: false, recipient_name: null, author_email: 'equipe@zola-rdc.com' },
  { id: 2, user_id: 'u0', body: 'Ton profil est vérifié, bravo !', created_at: ago(30), cta_label: null, cta_url: null, expires_at: null, for_newcomers: false, recipient_name: 'Grace M.', author_email: 'equipe@zola-rdc.com' },
  { id: 1, user_id: null, body: 'Bienvenue sur Zola ! Ici, c’est l’équipe qui te parle.', created_at: ago(150), cta_label: null, cta_url: null, expires_at: null, for_newcomers: true, recipient_name: null, author_email: null },
];

export default PREVIEW;

// Recherche côté « base » : les deux listes paginées filtrent comme le
// ferait la vraie RPC.
const match = (q, ...fields) => !q || fields.some((f) => String(f || '').toLowerCase().includes(q.toLowerCase()));
const allUsers = PREVIEW.admin_list_users.items;
const allReports = PREVIEW.admin_list_reports.items;
PREVIEW.admin_list_users = ({ p_search } = {}) => {
  const items = allUsers.filter((u) => match(p_search, u.display_name, u.public_id, u.city));
  const count = (key) => items.reduce((o, u) => { const k = key(u) ?? 'none'; o[k] = (o[k] || 0) + 1; return o; }, {});
  const byCity = count((u) => u.city);
  return {
    total: items.length,
    items: structuredClone(items),
    by_gender: count((u) => u.gender),
    by_goal: { relation_serieuse: 3, amitie: 2, none: items.length - 5 > 0 ? items.length - 5 : 0 },
    by_age: count((u) => (u.age < 25 ? '18-24' : u.age < 35 ? '25-34' : '35-44')),
    by_city: Object.entries(byCity).map(([name, n], i) => ({ city_id: i + 1, name, country: 'CD', n })),
    cities: Object.keys(byCity).map((name, i) => ({ id: i + 1, name, country: 'CD' })),
  };
};
PREVIEW.admin_list_reports = ({ p_search } = {}) => {
  const items = allReports.filter((r) => match(p_search, r.reported.display_name));
  return { total: items.length, items: structuredClone(items) };
};

PREVIEW.events = [
  { id: 'e1', name: 'Soirée Zola au Fleuve Congo', price_cdf: 0, qr_token: '4f1c9a2e-demo', is_active: true, ends_at: new Date(Date.now() + 6 * 36e5).toISOString(), created_at: ago(30) },
  { id: 'e2', name: 'Le Bar Matonge', price_cdf: 10000, currency: 'XAF', qr_token: '8b2d7e11-demo', is_active: false, ends_at: ago(48), created_at: ago(200) },
];
// Les images du site servent de selfie et de photos de profil fictifs.
const shot = (name) => `${location.origin}/img/scene-${name}-928.webp`;
PREVIEW.admin_list_verifications = (args) => {
  const items = [
    { id: 'v1', status: 'pending', gesture: 'paume_face', selfie_path: shot('profil'), created_at: ago(2),
      user: { ...user(0), photos: [shot('match'), shot('intentions'), shot('soiree')] } },
    { id: 'v2', status: 'approved', gesture: 'index_leve', selfie_path: 'u1/old.jpg', created_at: ago(30), reviewed_at: ago(28),
      user: { ...user(1), photos: [shot('affiche')] } },
  ].filter((v) => !args.p_status || v.status === args.p_status);
  return { total: items.length, pending: 1, items };
};

// Partenaires et articles du blog (aperçu des pages Soirées > Partenaires et Contenu).
{
  const partners = [
    { user_id: 'p1', venue_name: 'Le Fleuve Lounge', venue_type: 'bar', city: 'Kinshasa', country: 'CD', contact_name: 'Patrick M.', phone: '+243 81 000 0001', email: 'contact@fleuve.cd', address: 'Av. du Fleuve, Gombe', website: 'fleuve.cd', expected_guests: 180, description: 'Lounge en bord de fleuve, soirées du vendredi.', status: 'approved', events: 3, pending_requests: 1, created_at: ago(400), reviewed_at: ago(380), reviewer_email: 'equipe@zola-rdc.com', review_note: null },
    { user_id: 'p2', venue_name: 'Chez Mama Kolo', venue_type: 'restaurant', city: 'Lubumbashi', country: 'CD', contact_name: 'Grace K.', phone: '+243 99 000 0002', email: 'mama.kolo@example.com', expected_guests: 60, status: 'pending', events: 0, pending_requests: 0, created_at: ago(5) },
    { user_id: 'p3', venue_name: 'Brazza Night', venue_type: 'club', city: 'Brazzaville', country: 'CG', contact_name: 'Serge O.', phone: '+242 06 000 0003', email: 'serge@brazzanight.cg', expected_guests: 300, status: 'pending', events: 0, pending_requests: 0, created_at: ago(20) },
    { user_id: 'p4', venue_name: 'Hôtel Memling', venue_type: 'hotel', city: 'Kinshasa', country: 'CD', contact_name: 'Alain B.', phone: '+243 82 000 0004', email: 'events@memling.example', status: 'suspended', events: 1, pending_requests: 0, created_at: ago(900), reviewed_at: ago(100), reviewer_email: 'nadege@zola-rdc.com', review_note: 'Soirée annulée sans prévenir.' },
  ];
  PREVIEW.admin_list_partners = ({ p_status } = {}) => {
    const items = partners.filter((p) => !p_status || p.status === p_status);
    const n = (s) => partners.filter((p) => p.status === s).length;
    return { items: structuredClone(items), counts: { pending: n('pending'), approved: n('approved'), rejected: n('rejected'), suspended: n('suspended'), requests: 1 } };
  };
  PREVIEW.admin_list_partner_requests = [
    { id: 'r1', name: 'Afterwork Zola', venue_name: 'Le Fleuve Lounge', city: 'Kinshasa', contact_name: 'Patrick M.', phone: '+243 81 000 0001', starts_at: new Date(Date.now() + 4 * 864e5).toISOString(), ends_at: new Date(Date.now() + 4 * 864e5 + 5 * 36e5).toISOString(), price: 15000, currency: 'CDF', expected_guests: 120, notes: 'Terrasse réservée, DJ à partir de 21 h.' },
  ];
  PREVIEW.posts = [
    { id: 'b1', slug: 'reussir-son-premier-rendez-vous', title: 'Réussir son premier rendez-vous à Kinshasa', excerpt: 'Lieux, horaires, sujets.', content: 'Texte de l’article…', cover_url: shot('soiree'), published: true, published_at: ago(72), updated_at: ago(30) },
    { id: 'b2', slug: 'soirees-zola-mode-d-emploi', title: 'Les soirées Zola, mode d’emploi', excerpt: '', content: '', cover_url: null, published: false, published_at: null, updated_at: ago(3) },
  ];
}

PREVIEW.admin_event_stats ={ entries: 42, verified: 30, matches: 11, likes: 96, revenue_cdf: 0, open: true, passes_live: 57, attendees: [] };

// Programme testeur (aperçu local uniquement, données fictives).
{
  const today = new Date().toISOString().slice(0, 10);
  const back = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const days = (n, skip = []) => Array.from({ length: n }, (_, i) => back(n - 1 - i)).filter((d, i) => !skip.includes(i));
  PREVIEW.admin_tester_overview = {
    today,
    program: { is_active: true, required_days: 14, starts_on: back(15), ends_on: null },
    people: [
      { email: 'testeur1@example.com', user_id: 'u1', display_name: 'Grace', public_id: 'DW-AAA111', last_active_at: ago(1), days: 14, last_checkin: today, dates: days(15, [6]), completed_at: ago(2), granted_at: null },
      { email: 'testeur2@example.com', user_id: 'u2', display_name: 'Patrick', public_id: 'DW-BBB222', last_active_at: ago(5), days: 9, last_checkin: back(1), dates: days(12, [2, 5, 9]).slice(0, 9), completed_at: null, granted_at: null },
      { email: 'testeur3@example.com', user_id: 'u3', display_name: 'Nadège', public_id: 'DW-CCC333', last_active_at: ago(30), days: 2, last_checkin: back(4), dates: [back(5), back(4)], completed_at: null, granted_at: null },
      { email: 'nouveau@example.com', invited: false, user_id: 'u4', display_name: 'Elmos', public_id: 'DW-DDD444', last_active_at: ago(2), days: 0, last_checkin: null, dates: [], completed_at: null, granted_at: null },
      { email: 'invite@example.com', user_id: null, display_name: null, public_id: null, last_active_at: null, days: 0, last_checkin: null, dates: [], completed_at: null, granted_at: null },
    ],
  };
}

// Courrier (aperçu local uniquement, données fictives).
{
  const mails = [
    { id: 'm1', category: 'partenaires', status: 'new', source: 'site', from_name: 'Le Bar Matonge', from_address: 'contact@barmatonge.example', to_addresses: ['partenaires@zola-rdc.com'], subject: 'Soirée Zola le 12 décembre', body_preview: "Bonjour l'équipe,\n\nNous aimerions organiser une soirée Zola dans notre bar le samedi 12 décembre, à partir de 20 h. Nous pouvons accueillir 150 personnes.\n\nPouvez-vous nous dire comment créer le code QR et fixer le prix d'entrée ?\n\nMerci,\nJoël", received_at: ago(0.3), read_at: null, replies: 0, form: { name: 'Joël', email: 'contact@barmatonge.example', phone: '+243 81 000 0000', topic: 'Organiser une soirée', details: { 'Lieu ou marque': 'Le Bar Matonge', Ville: 'Kinshasa' } } },
    { id: 'm2', category: 'support', status: 'new', source: 'mail', from_name: 'Grace M.', from_address: 'grace@example.com', to_addresses: ['support@zola-rdc.com'], subject: 'Je ne reçois pas le code de connexion', body_preview: "Bonjour,\nDepuis hier je ne reçois plus le code pour me connecter. J'ai vérifié mes spams.\nMerci de m'aider.", received_at: ago(3), read_at: null, replies: 0 },
    { id: 'm3', category: 'securite', status: 'new', source: 'mail', from_name: 'Parent inquiet', from_address: 'parent@example.com', to_addresses: ['securite@zola-rdc.com'], subject: 'Profil qui semble mineur', body_preview: 'Le profil DW-48213 semble appartenir à une adolescente.', received_at: ago(5), read_at: ago(4), replies: 0 },
    { id: 'm4', category: 'contact', status: 'handled', source: 'mail', from_name: 'Radio Okapi', from_address: 'redaction@example.com', to_addresses: ['contact@zola-rdc.com'], subject: "Demande d'interview", body_preview: "Bonjour à l'équipe, nous préparons un sujet sur les applications de rencontre à Kinshasa.", received_at: ago(30), read_at: ago(29), handled_at: ago(28), handled_by_email: 'equipe@zola-rdc.com', note: 'Répondu depuis le backoffice', replies: 1 },
  ];
  mails.push({ id: 'm5', category: 'other', status: 'new', source: 'mail', from_name: 'Promo Web', from_address: 'offres@spam.example', to_addresses: ['contact@zola-rdc.com'], subject: 'Boostez votre référencement', body_preview: 'Offre exceptionnelle.', received_at: ago(50), read_at: ago(49), deleted_at: ago(48), replies: 0 });
  PREVIEW.admin_list_inbound_mail = { items: mails };
  PREVIEW.admin_trash_inbound_mail = ({ p_ids, p_deleted }) => {
    for (const m of mails) if (p_ids.includes(m.id)) m.deleted_at = p_deleted ? new Date().toISOString() : null;
    return p_ids.length;
  };
  PREVIEW.admin_purge_inbound_mail = ({ p_ids }) => {
    const n = mails.filter((m) => p_ids.includes(m.id) && m.deleted_at).length;
    for (let i = mails.length - 1; i >= 0; i--) if (p_ids.includes(mails[i].id) && mails[i].deleted_at) mails.splice(i, 1);
    return n;
  };
  PREVIEW.admin_get_inbound_mail = ({ p_id }) => {
    const m = mails.find((x) => x.id === p_id) || mails[0];
    return {
      ...m, body: m.body_preview, mailbox: m.to_addresses[0], attachments: [],
      replies: m.replies ? [{ id: 1, to_address: m.from_address, subject: `Re: ${m.subject}`, body: 'Bonjour,\n\nAvec plaisir. Je vous propose un appel mardi à 10 h.\n\nL’équipe Zola', created_at: ago(28), sent_by_email: 'equipe@zola-rdc.com' }] : [],
    };
  };
  const sentMail = { id: 1, to_address: 'grace@example.com', to_name: 'Grace M.', subject: 'Ton compte Zola', body: 'Bonjour Grace,\n\nTon compte est de nouveau actif. Dis-nous si tout va bien.', created_at: ago(8), sent_by_email: 'equipe@zola-rdc.com' };
  const answer = { id: 6, category: 'support', status: 'new', source: 'mail', is_answer: true, from_name: 'Grace M.', from_address: 'grace@example.com', to_addresses: ['support@zola-rdc.com'], subject: 'Re: Ton compte Zola', body_preview: 'Merci, tout marche !', received_at: ago(1), read_at: null, replies: 0 };
  mails.push(answer);
  const thread = [
    { key: 'o1', dir: 'out', address: sentMail.to_address, subject: sentMail.subject, body: sentMail.body, at: sentMail.created_at, sent_by_email: sentMail.sent_by_email },
    { key: 'm6', dir: 'in', mail_id: 6, address: answer.from_address, subject: answer.subject, body: answer.body_preview, at: answer.received_at },
  ];
  answer.thread = thread;
  PREVIEW.admin_list_sent_mail = { items: [{ key: 'o1', outbound_id: 1, mail_id: null, to_address: sentMail.to_address, to_name: sentMail.to_name, subject: sentMail.subject, body_preview: sentMail.body, created_at: sentMail.created_at, answers: 1 }] };
  PREVIEW.admin_get_sent_mail = { ...sentMail, thread };
  PREVIEW.admin_mark_inbound_mail_unread = null;
  PREVIEW.admin_handle_inbound_mail = null;
}

// Fiche membre et conversation (aperçu local uniquement, données fictives).
PREVIEW.admin_list_departures = ({ p_view } = {}) => {
  const dep = (i, extra) => ({
    id: i, user_id: `u${i}`, public_id: `DW-${48210 + i}`, display_name: people[i][0], email: `membre${i}@example.com`,
    photo: null, kind: 'deleted', gender: people[i][3], city: people[i][2], signed_up_at: ago(24 * 40),
    created_at: ago(24 * 5), purge_at: ago(-24 * 25), closed_at: null, ...extra,
  });
  const views = {
    deleting: [dep(0, {}), dep(3, { created_at: ago(24 * 28), purge_at: ago(-24 * 2) })],
    paused: [dep(1, { kind: 'paused', purge_at: null })],
    purged: [dep(4, { user_id: null, display_name: null, email: null, closed_at: ago(48) })],
    restored: [dep(2, { closed_at: ago(20) })],
  };
  return {
    grace_days: 30, deletions_30d: 4, items: views[p_view] || [],
    counts: Object.fromEntries(Object.entries(views).map(([v, l]) => [v, l.length])),
  };
};
PREVIEW.admin_user_detail = ({ p_user_id } = {}) => {
  const i = Math.max(0, people.findIndex((_, k) => `u${k}` === p_user_id));
  const u = user(i, i === 3 ? { warnings_count: 1 } : i === 5 ? { shadowbanned: true } : {});
  return {
    profile: {
      ...u, email: `${people[i][0].split(' ')[0].toLowerCase()}@example.com`, commune: i === 0 ? 'Gombe' : null,
      birth_date: `${2026 - people[i][1]}-03-14`, looking_for: u.gender === 'femme' ? 'homme' : 'femme',
      relationship_goal: ['relation_serieuse', 'mariage', 'amitie'][i % 3], job_title: 'Comptable',
      bio: 'J’aime la musique, les sorties entre amis et les longues discussions.',
      is_onboarded: true, is_premium: false, incognito: false, incognito_until: null,
      last_sign_in_at: ago(i + 1), email_confirmed_at: ago(500), banned_until: null, ban_reason: null,
    },
    photos: ['profil', 'match', 'soiree'].map((n, k) => ({ id: `p${i}${k}`, path: `${location.origin}/img/scene-${n}-928.webp` })),
    stats: { likes_sent: 84, likes_received: 132, matches: 9, messages_sent: 412, reports_against: i === 3 ? 1 : 0, reports_filed: 0, blocked_by_count: i === 3 ? 2 : 0, events: 2 },
    wallet: { balance: 200, spent_total: 0 },
    sanctions: i === 3 ? [{ kind: 'warning', reason: 'Messages insistants après un refus', created_at: ago(3), by: 'equipe@zola-rdc.com', lifted_at: null, expires_at: null }] : [],
    notes: i === 3 ? [{ body: 'À surveiller : deuxième signalement pour le même motif.', created_at: ago(2), author: 'equipe@zola-rdc.com' }] : [],
    reports: i === 3 ? [{ reason: 'harcelement', severity: 'high', status: 'pending', details: 'Il continue d’écrire alors que j’ai dit non.', created_at: ago(5), reporter: 'Grace M.', resolution: null, match_id: 'c1' }] : [],
    conversations: [
      { match_id: 'c1', other_name: 'Grace M.', messages: 23, status: 'active', created_at: ago(120) },
      { match_id: 'c2', other_name: 'Sarah N.', messages: 4, status: 'pending', created_at: ago(30) },
    ],
  };
};
PREVIEW.admin_get_conversation = ({ p_match_id } = {}) => ({
  match: { id: p_match_id, created_at: ago(120) },
  limited: false,
  participants: { a: { user_id: 'u3', display_name: 'Jonathan B.' }, b: { user_id: 'u0', display_name: 'Grace M.' } },
  messages: [
    { sender_id: 'u3', kind: 'text', content: 'Salut, ça va ?', created_at: ago(100) },
    { sender_id: 'u0', kind: 'text', content: 'Bonjour, oui merci.', created_at: ago(99) },
    { sender_id: 'u3', kind: 'text', content: 'On se voit ce soir ?', created_at: ago(8) },
    { sender_id: 'u0', kind: 'text', content: 'Non merci, je préfère pas.', created_at: ago(7) },
  ],
});

// Paramètres : économie, équipe, journal (aperçu local uniquement, données fictives).
PREVIEW.admin_economy = {
  totals: { circulating: 18400, wallets: 131, spent_30d: 0, granted_30d: 2600 },
  config: { free_mode: 1, like_back_cost: 0, dm_cost: 0, free_dm_quota: 100000, welcome_coins: 200, filter_online_cost: 0, filter_goals_cost: 0, filter_dm_cost: 0, pack_prestige_days: 30, reward_verify_account: 100, reward_referral: 200 },
  by_kind: [{ kind: 'welcome', count: 12, volume: 2400 }, { kind: 'reward', count: 2, volume: 200 }],
  top_spenders: [],
  items: [
    { created_at: ago(2), user_id: 'u0', display_name: 'Grace M.', kind: 'welcome', amount: 200, balance: 200 },
    { created_at: ago(9), user_id: 'u1', display_name: 'Patrick K.', kind: 'reward', amount: 100, balance: 300 },
    { created_at: ago(40), user_id: 'u3', display_name: 'Jonathan B.', kind: 'admin', amount: -50, balance: 150 },
  ],
};
PREVIEW.admin_list_admins = [
  { user_id: 'a1', email: 'equipe@zola-rdc.com', full_name: 'Équipe Zola', role: 'owner', is_active: true, last_sign_in_at: ago(1), created_at: ago(2400), actions_30d: null },
  { user_id: 'a2', email: 'nadege@zola-rdc.com', full_name: 'Nadège K.', role: 'moderator', is_active: true, last_sign_in_at: ago(20), created_at: ago(900), actions_30d: 17, incognito_until: new Date(Date.now() + 60 * 864e5).toISOString(), incognito_on: true },
  { user_id: 'a3', email: 'moderation2@zola-rdc.com', full_name: null, role: 'admin', is_active: false, last_sign_in_at: null, created_at: ago(300), actions_30d: 0 },
];
PREVIEW.admin_list_audit.items.push(
  { action: 'ban_user', actor: 'nadege@zola-rdc.com', created_at: ago(26), target_name: 'Cédric L.', target_user_id: 'u5', reason: "Demande d'argent", metadata: {} },
  { action: 'view_conversation', actor: 'equipe@zola-rdc.com', created_at: ago(50), target_name: 'Sarah N.', target_user_id: 'u4', reason: 'Signalement harcèlement', metadata: {} },
);

PREVIEW.admin_engagement = {
  settings: { nudges_enabled: true, max_per_week: 2, inactive_hours: 24, updated_at: '2026-12-17T08:00:00Z' },
  schedule: 'Tous les jours à 18h30 (heure de Kinshasa)',
  sent_today: 14, sent_7d: 41, people_7d: 23, came_back_7d: 9,
  by_variant: [
    { variant: 'sky', title: 'Les matchs ne tombent pas du ciel…', count: 12 },
    { variant: 'likes', title: 'Quelqu’un t’a liké 💛', count: 10 },
    { variant: 'profiles', title: 'Des profils t’attendent 👀', count: 8 },
  ],
  days: [{ day: '2026-12-17', count: 14 }, { day: '2026-12-15', count: 27 }],
};

// Registre des réglages (migration 130). Rôle fictif : propriétaire, donc tout
// est modifiable dans l'aperçu. admin_set_setting est une fonction fictive :
// elle renvoie simplement un succès sans rien écrire.
PREVIEW.admin_settings_registry = {
  my_role: 'owner',
  categories: [
    { category: 'Monétisation', items: [
      { key: 'free_mode', label: 'Mode gratuit (paiement en pause)', type: 'bascule', unit: '', min: 0, max: 1, min_role: 'owner', description: 'Application 100 % gratuite quand actif.', value: 1, editable: true },
      { key: 'welcome_coins', label: "Bonus de bienvenue à l'inscription", type: 'nombre', unit: 'pièces', min: 0, max: 1000000, min_role: 'owner', description: 'Pièces créditées au nouveau compte.', value: 2000, editable: true },
      { key: 'free_dm_quota', label: 'Messages directs offerts (au total)', type: 'nombre', unit: 'messages', min: 0, max: 1000000, min_role: 'owner', description: 'Messages gratuits avant paiement.', value: 100000, editable: true },
      { key: 'pack_diamond_days', label: 'Validité des pièces du pack Prestige', type: 'duree', unit: 'jours', min: 0, max: 3650, min_role: 'owner', description: 'Expiration des pièces Prestige.', value: 30, editable: true },
    ] },
    { category: 'Coûts en pièces', items: [
      { key: 'like_back_cost', label: 'Liker en retour depuis Activité', type: 'nombre', unit: 'pièces', min: 0, max: 1000000, min_role: 'owner', description: 'Coût du like en retour.', value: 0, editable: true },
      { key: 'dm_cost', label: 'Message direct après le quota gratuit', type: 'nombre', unit: 'pièces', min: 0, max: 1000000, min_role: 'owner', description: 'Coût du message direct.', value: 0, editable: true },
      { key: 'rewind_cost', label: 'Liker un profil recalé (rewind)', type: 'nombre', unit: 'pièces', min: 0, max: 1000000, min_role: 'owner', description: 'Coût du rewind.', value: 0, editable: true },
    ] },
    { category: 'Limites de likes', items: [
      { key: 'free_daily_likes', label: 'Likes par jour — compte non vérifié', type: 'nombre', unit: 'likes', min: 0, max: 100000, min_role: 'admin', description: '0 = illimité.', value: 25, editable: true },
      { key: 'verified_daily_likes', label: 'Likes par jour — compte vérifié', type: 'nombre', unit: 'likes', min: 0, max: 100000, min_role: 'admin', description: '0 = illimité.', value: 200, editable: true },
    ] },
    { category: 'Relances (nudges)', items: [
      { key: 'nudges_enabled', label: 'Relances activées', type: 'bascule', unit: '', min: 0, max: 1, min_role: 'admin', description: 'Notifications de relance.', value: 1, editable: true },
      { key: 'max_per_week', label: 'Relances par semaine (maximum)', type: 'nombre', unit: 'par semaine', min: 0, max: 7, min_role: 'admin', description: 'Jamais deux jours de suite.', value: 2, editable: true },
    ] },
    { category: 'Appels', items: [
      { key: 'calls_enabled', label: 'Appels activés', type: 'bascule', unit: '', min: 0, max: 1, min_role: 'admin', description: 'Appels audio/vidéo ouverts.', value: 1, editable: true },
      { key: 'monthly_units', label: "Quota mensuel d'unités d'appel", type: 'nombre', unit: 'unités', min: 0, max: 100000000, min_role: 'admin', description: 'Enveloppe Agora mensuelle.', value: 10000, editable: true },
    ] },
  ],
};
PREVIEW.admin_set_setting = (args) => ({ ok: true, key: args?.p_key, value: args?.p_value, old: 0 });
