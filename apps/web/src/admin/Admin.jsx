// Backoffice Zola : le cadre (connexion, menu latéral, en-tête, navigation).
import { useEffect, useLayoutEffect, useRef } from 'react';
import { PhotoViewer } from './photo-viewer.jsx';
import { createPortal } from 'react-dom';
import {
  h, rpc, errText, ui, set, useUi, state, nav, supabase, isPreview, loadPreview,
  collector, Modal, Drawer, closeDrawer,
} from './core.jsx';
import {
  pageDashboard, pageReports, pageVerifications, pageSafety, pageUsers, pagePhotos, pageConversation,
  pageEconomy, pageAudit, pageTeam, pageWaitlist, pageTesters, pagePartners, pageGuide, Compare,
} from './pages.jsx';
import { pageEvents } from './events.jsx';
import { pageBlog } from './blog.jsx';
import { pageTeamMessages } from './messages.jsx';
import { pageMail } from './mail.jsx';
import { SEARCH, applyLocalSearch, setupSearch } from './search.jsx';
import { paintCounts, paintVerifCount, paintMailCount, paintPartnerCount } from './counts.jsx';

const PAGES = {
  dashboard: ['Tableau de bord', pageDashboard],
  reports: ['Signalements', pageReports],
  verifications: ['Vérifications de profil', pageVerifications],
  safety: ['Sécurité des enfants', pageSafety],
  users: ['Utilisateurs', pageUsers],
  photos: ['Photos', pagePhotos],
  conversation: ['Conversations', pageConversation],
  events: ['Soirées', pageEvents],
  partners: ['Partenaires', pagePartners],
  blog: ['Blog', pageBlog],
  economy: ['Économie', pageEconomy],
  audit: ['Historique des actions', pageAudit],
  team: ['Administrateurs', pageTeam],
  waitlist: ["Liste d'attente", pageWaitlist],
  testers: ['Testeurs', pageTesters],
  messages: ['Messages Zola', pageTeamMessages],
  mail: ['Courrier', pageMail],
  guide: ['Guide de modération', pageGuide],
};

// Rubrique de chaque page, affichée au-dessus du titre dans l'en-tête. Même
// découpage que le menu latéral.
const GROUPS = {
  dashboard: 'Pilotage',
  safety: 'Modération', reports: 'Modération', verifications: 'Modération', photos: 'Modération',
  users: 'Communauté', conversation: 'Communauté', testers: 'Communauté', messages: 'Communauté',
  events: 'Contenu', partners: 'Contenu', blog: 'Contenu',
  mail: 'Contacts', waitlist: 'Contacts',
  team: 'Équipe et réglages', audit: 'Équipe et réglages', guide: 'Équipe et réglages', economy: 'Équipe et réglages',
};

// Menu latéral : [titre de rubrique] ou [page, libellé, tracé de l'icône, compteur].
const NAV = [
  ['dashboard', 'Tableau de bord', '<path d="M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 9h8V3h-8z"/>'],
  ['Modération'],
  ['safety', 'Sécurité des enfants', '<path d="M12 3l7 3v5c0 4.4-3 8.4-7 10-4-1.6-7-5.6-7-10V6z"/><path d="M12 9v4M12 16h.01"/>', 'safety'],
  ['reports', 'Signalements', '<path d="M4 21V4h9l.6 2H20v9h-7l-.6-2H4"/>', 'reports'],
  ['verifications', 'Vérifications', '<path d="M12 3l7 3v5c0 4.4-3 8.4-7 10-4-1.6-7-5.6-7-10V6z"/><path d="M9 12l2 2 4-4"/>', 'verif'],
  ['photos', 'Photos', '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M4 18l5-4 3 2 3-3 5 5"/>', 'photos'],
  ['Communauté'],
  ['users', 'Utilisateurs', '<path d="M16 20v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2"/><circle cx="9.5" cy="7" r="3.5"/><path d="M21 20v-2a4 4 0 00-3-3.9"/><path d="M15.5 3.6a4 4 0 010 6.8"/>'],
  ['conversation', 'Conversations', '<path d="M21 15a2 2 0 01-2 2H8l-5 4V5a2 2 0 012-2h14a2 2 0 012 2z"/>'],
  ['testers', 'Testeurs', '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 10h18M8 2v4M16 2v4"/><path d="M8 15l2 2 4-4"/>'],
  ['messages', 'Messages Zola', '<path d="M3 11l18-8-8 18-2-8-8-2z"/>'],
  ['Contenu'],
  ['events', 'Soirées', '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 10h18M8 2v4M16 2v4"/>'],
  ['partners', 'Partenaires', '<path d="M3 21h18M5 21V8l7-5 7 5v13"/><path d="M9 21v-6h6v6"/>', 'partners'],
  ['blog', 'Blog', '<path d="M4 4h11l5 5v11H4z"/><path d="M8 12h8M8 16h5"/>'],
  ['Contacts'],
  ['mail', 'Courrier', '<path d="M4 4h16v12H8l-4 4z"/><path d="M8 9h8M8 12h5"/>', 'mail'],
  ['waitlist', "Liste d'attente", '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>'],
  ['Équipe et réglages'],
  ['team', 'Administrateurs', '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0116 0"/>'],
  ['audit', 'Historique des actions', '<path d="M12 8v4l3 2"/><circle cx="12" cy="12" r="9"/>'],
  ['guide', 'Guide de modération', '<path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2z"/><path d="M8 7h8M8 11h6"/>'],
  ['economy', 'Économie', '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6"/><path d="M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>'],
];
// Pastilles rouges dès le départ, comme avant (Sécurité des enfants).
const ALERT_BY_DEFAULT = new Set(['safety']);

const ROLE_LABEL = { owner: 'Propriétaire', admin: 'Administrateur', moderator: 'Modérateur' };

const TODAY = () => {
  const s = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return s.charAt(0).toUpperCase() + s.slice(1);
};

const closeNav = () => document.body.classList.remove('nav-open');
const closeAccountMenu = () => { if (ui.menuOpen) set({ menuOpen: false }); };

let loadSeq = 0;
async function go(page) {
  if (!PAGES[page]) page = 'dashboard';
  const samePage = state.page === page;
  state.page = page;
  set({ page });
  setupSearch(page, samePage);
  location.hash = `#/${page}`;
  closeNav();
  window.scrollTo(0, 0);
  closeAccountMenu();
  document.title = `${PAGES[page][0]} | Backoffice Zola`;

  loadSeq += 1;
  const seq = loadSeq;
  document.querySelector('#page-root .search-empty')?.remove();
  set({ content: h('p', { class: 'hint', text: 'Chargement…' }), contentKey: ui.contentKey + 1 });

  let content;
  try {
    const root = collector();
    await PAGES[page][1](root);
    content = root.nodes;
  } catch (e) {
    content = [h('div', { class: 'card' },
      h('h2', { text: 'Chargement impossible' }),
      h('p', { class: 'hint', text: errText(e) }))];
  }
  if (seq !== loadSeq) return;
  document.querySelector('#page-root .search-empty')?.remove();
  const stamp = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  set({ content, contentKey: ui.contentKey + 1, stamp, refreshTitle: `Actualiser (dernière mise à jour à ${stamp})` });

  // Le tableau de bord rafraîchit déjà les compteurs ; ailleurs on les
  // recharge en arrière-plan pour que la file reste juste.
  if (page !== 'dashboard') {
    rpc('admin_dashboard').then((d) => { state.dashboard = d; paintCounts(d); }).catch(() => {});
    paintMailCount();
  }
  paintVerifCount();
  if (page !== 'partners') paintPartnerCount();
}
nav.go = go;

async function boot() {
  await loadPreview();
  const { data: { session } } = isPreview()
    ? { data: { session: { user: { id: 'apercu', email: 'equipe@zola-rdc.com' } } } }
    : await supabase.auth.getSession();
  if (!session) { set({ view: 'gate' }); return; }

  let role = null;
  try { role = await rpc('my_admin_role'); } catch { /* traité comme non autorisé */ }
  if (!role) { set({ view: 'denied', deniedEmail: session.user.email ?? '' }); return; }

  state.me = { user_id: session.user.id, email: session.user.email, role };
  set({ view: 'app', me: state.me });
  const fromHash = location.hash.replace('#/', '');
  await go(PAGES[fromHash] ? fromHash : 'dashboard');
}

async function logout() {
  await supabase.auth.signOut();
  state.me = null;
  set({ view: 'gate', me: null });
}

// Recherche de l'en-tête, liée à la page ouverte (voir SEARCH).
let searchTimer = 0;
function runSearch(now) {
  const cfg = SEARCH[state.page];
  if (!cfg) return;
  if (!cfg.server) { applyLocalSearch(); return; }
  clearTimeout(searchTimer);
  const q = document.getElementById('tb-search-input').value.trim();
  if (q === (cfg.value() || '')) return;
  searchTimer = setTimeout(() => { cfg.server(q); go(state.page); }, now ? 0 : 400);
}

const Icon = ({ d, className }) => <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" dangerouslySetInnerHTML={{ __html: d }} />;

function Gate() {
  const email = useRef(null);
  const password = useRef(null);
  const btn = useRef(null);
  const msg = useRef(null);
  const login = async () => {
    msg.current.classList.add('hidden');
    btn.current.disabled = true;
    const { error } = await supabase.auth.signInWithPassword({ email: email.current.value.trim(), password: password.current.value });
    btn.current.disabled = false;
    if (error) {
      msg.current.textContent = "Connexion impossible : vérifiez l'adresse et le mot de passe.";
      msg.current.classList.remove('hidden');
      return;
    }
    await boot();
  };
  return (
    <div className={`gate${ui.view === 'gate' ? '' : ' hidden'}`} id="view-gate">
      <div className="gate-card">
        <div className="gate-brand">ZOLA</div>
        <h1>Espace administration</h1>
        <p className="sub">Réservé à l'équipe. Chaque action est enregistrée avec le nom de son auteur.</p>
        <label className="field" htmlFor="l-email">Adresse e-mail</label>
        <input ref={email} type="email" id="l-email" autoComplete="username" style={{ marginBottom: '12px' }} />
        <label className="field" htmlFor="l-password">Mot de passe</label>
        <input ref={password} type="password" id="l-password" autoComplete="current-password" onKeyDown={(e) => { if (e.key === 'Enter') login(); }} />
        <button ref={btn} className="btn" id="btn-login" style={{ width: '100%', marginTop: '18px' }} onClick={login}>Se connecter</button>
        <p ref={msg} className="msg-line err hidden" id="login-msg"></p>
      </div>
    </div>
  );
}

function Shell() {
  const u = ui;
  const me = u.me;
  const roleLabel = me ? ROLE_LABEL[me.role] || me.role : '';
  const email = me?.email ?? '';
  const search = SEARCH[u.page];
  const count = (key) => {
    const c = u.counts[key];
    const n = c?.n || 0;
    const alert = c ? c.alert : ALERT_BY_DEFAULT.has(key);
    return <span className={`count${alert ? ' alert' : ''}${n ? '' : ' hidden'}`} id={`nav-count-${key}`}>{String(n)}</span>;
  };

  const refresh = async () => {
    set({ spinning: true });
    await go(state.page);
    set({ spinning: false });
  };

  // Après chaque nouvelle page : la recherche locale s'applique au contenu.
  useLayoutEffect(() => { if (u.content) applyLocalSearch(); }, [u.contentKey]);

  return (
    <div className={`shell${u.view === 'app' ? '' : ' hidden'}`} id="view-app">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <span className="mark" aria-hidden="true"></span>
          <span className="name">ZOLA<small>Backoffice</small></span>
        </div>
        <nav className="nav-group">
          {NAV.map((item) => (item.length === 1
            ? <div className="nav-title" key={item[0]}>{item[0]}</div>
            : (
              <button key={item[0]} className={`nav-item${u.view === 'app' && u.page === item[0] ? ' active' : ''}`} data-page={item[0]} onClick={() => go(item[0])}>
                <Icon d={item[2]} />
                {item[1]}
                {item[3] ? count(item[3]) : null}
              </button>
            )))}
        </nav>
        <div className="sidebar-foot">Chaque action est enregistrée avec sa date et son auteur.</div>
      </aside>

      <div className="nav-backdrop" id="nav-backdrop" onClick={closeNav}></div>

      <div className="main">
        <header className="topbar">
          <button className="icon-btn burger" id="btn-burger" aria-label="Ouvrir le menu" onClick={() => document.body.classList.toggle('nav-open')}>
            <Icon d='<path d="M4 7h16M4 12h16M4 17h16"/>' />
          </button>
          <div className="tb-title">
            <div className="tb-crumb" id="page-crumb">{GROUPS[u.page] || 'Pilotage'}</div>
            <h1 id="page-title">{PAGES[u.page][0]}</h1>
          </div>
          <div className="spacer"></div>
          <form className={`tb-search${u.view === 'app' && !search ? ' hidden' : ''}`} id="tb-search" role="search" onSubmit={(e) => { e.preventDefault(); runSearch(true); }}>
            <Icon d='<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>' />
            <input type="search" id="tb-search-input" placeholder={search?.placeholder || 'Chercher un membre'} aria-label={search?.placeholder || 'Chercher un membre'} onInput={() => runSearch(false)} />
            <kbd aria-hidden="true">/</kbd>
          </form>
          <button className={`tb-urgent${u.urgent ? '' : ' hidden'}`} id="tb-urgent" type="button" onClick={() => go('safety')}>{u.urgent ? (u.urgent > 1 ? `${u.urgent} urgents` : '1 urgent') : ''}</button>
          <button className={`icon-btn${u.spinning ? ' spin' : ''}`} id="btn-refresh" type="button" aria-label="Actualiser" title={u.refreshTitle} onClick={refresh}>
            <Icon d='<path d="M20 11a8 8 0 10-2.3 5.7"/><path d="M20 4v7h-7"/>' />
          </button>
          <div className="account">
            <button className="account-btn" id="account-btn" type="button" aria-haspopup="menu" aria-expanded={String(u.menuOpen)} onClick={(e) => { e.stopPropagation(); set({ menuOpen: !u.menuOpen }); }}>
              <span className="initials" id="who-initials">{me ? (email.trim()[0] || '·').toUpperCase() : '·'}</span>
              <span className="who"><b id="who-email">{email}</b><span id="who-role">{roleLabel}</span></span>
              <Icon className="chev" d='<path d="M6 9l6 6 6-6"/>' />
            </button>
            <div className={`account-menu${u.menuOpen ? '' : ' hidden'}`} id="account-menu" role="menu">
              <div className="am-head"><b id="menu-email">{email}</b><span id="menu-role">{roleLabel}</span></div>
              <button className="am-item" type="button" id="btn-menu-guide" role="menuitem" onClick={() => go('guide')}>Guide de modération</button>
              <button className="am-item" type="button" id="btn-menu-audit" role="menuitem" onClick={() => go('audit')}>Historique des actions</button>
              <button className="am-item danger" type="button" id="btn-logout" role="menuitem" onClick={() => { closeAccountMenu(); logout(); }}>Déconnexion</button>
            </div>
          </div>
        </header>

        <div className="page-head">
          <div>
            <h2>{PAGES[u.page][0]}</h2>
            {u.page === 'dashboard' ? <p className="ph-sub">{TODAY()}</p> : null}
          </div>
          {u.stamp ? <span className="ph-meta">Mis à jour à {u.stamp}</span> : null}
        </div>
        <main className="page" id="page-root" key={u.contentKey}>{u.content}</main>
      </div>
    </div>
  );
}

export default function Admin() {
  const u = useUi();

  useEffect(() => {
    boot();
    const onClick = (e) => { if (!e.target.closest('.account')) closeAccountMenu(); };
    const onKey = (e) => {
      // « / » place le curseur dans la recherche de l'en-tête, hors d'un champ.
      if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const t = e.target;
        const typing = t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
        const box = document.getElementById('tb-search');
        if (!typing && box && !box.classList.contains('hidden') && ui.view === 'app' && !ui.drawer && !ui.modal) {
          e.preventDefault();
          document.getElementById('tb-search-input')?.focus();
        }
        return;
      }
      if (e.key !== 'Escape') return;
      if (ui.modal || ui.compare || ui.viewer) return;
      if (ui.drawer) closeDrawer();
      else { closeNav(); closeAccountMenu(); }
    };
    // Bouton Retour du navigateur : l'adresse #/page ramène à la bonne page.
    const onHash = () => {
      const page = location.hash.replace('#/', '');
      if (state.me && PAGES[page] && page !== state.page) go(page);
    };
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    window.addEventListener('hashchange', onHash);
    return () => {
      document.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('hashchange', onHash);
    };
  }, []);

  const layer = typeof document !== 'undefined' ? document.body : null;
  return (
    <>
      <Gate />
      <div className={`gate${u.view === 'denied' ? '' : ' hidden'}`} id="view-denied">
        <div className="gate-card">
          <div className="gate-brand">ZOLA</div>
          <h1>Accès refusé</h1>
          <p className="sub">Le compte <b id="denied-email">{u.deniedEmail}</b> ne fait pas partie de l'équipe d'administration, ou son accès a été désactivé.</p>
          <button className="btn ghost" id="btn-denied-logout" style={{ width: '100%' }} onClick={logout}>Changer de compte</button>
        </div>
      </div>
      <Shell />
      <div id="layer"></div>
      {layer && u.drawer ? createPortal(h(Drawer, { key: u.drawerKey, ...u.drawer }), layer) : null}
      {layer && u.compare ? createPortal(h(Compare, u.compare), layer) : null}
      {layer && u.viewer ? createPortal(h(PhotoViewer, u.viewer), layer) : null}
      {layer && u.modal ? createPortal(h(Modal, u.modal), layer) : null}
      {layer ? createPortal(u.toasts.map((t) => <div key={t.id} className={`toast${t.isError ? ' err' : ''}`}>{t.message}</div>), layer) : null}
    </>
  );
}
