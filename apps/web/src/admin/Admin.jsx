// Backoffice Zola : le cadre (connexion, menu latéral, en-tête, navigation).
import { Fragment, useEffect, useLayoutEffect, useRef } from 'react';
import { PhotoViewer } from './photo-viewer.jsx';
import { createPortal } from 'react-dom';
import {
  h, rpc, errText, ui, set, useUi, state, nav, supabase, isPreview, loadPreview,
  collector, Modal, Drawer, closeDrawer,
} from './core.jsx';
import {
  pageDashboard, pageReports, pageVerifications, pageSafety, pageUsers, pageDepartures, pagePhotos, pageConversation,
  pageEconomy, pageNudges, pageAudit, pageTeam, pageWaitlist, pageTesters, pagePartners, pageGuide, pageRegistry, Compare,
} from './pages.jsx';
import { pageEvents } from './events.jsx';
import { pageBlog } from './blog.jsx';
import { pageTeamMessages } from './messages.jsx';
import { pageMailing } from './mailing.jsx';
import { pageMail } from './mail.jsx';
import { SEARCH, applyLocalSearch, setupSearch } from './search.jsx';
import { paintCounts, paintVerifCount, paintMailCount, paintPartnerCount } from './counts.jsx';
import { SECTIONS, PAGE_LABELS, PAGE_COUNT, sectionOf } from './nav.jsx';
import { Palette, openPalette } from './palette.jsx';

// Chaque page : [titre, fonction qui la construit]. Le titre vient du plan
// du menu (nav.jsx), le seul endroit qui nomme les pages.
const BUILDERS = {
  dashboard: pageDashboard,
  reports: pageReports,
  verifications: pageVerifications,
  safety: pageSafety,
  users: pageUsers,
  departures: pageDepartures,
  photos: pagePhotos,
  conversation: pageConversation,
  events: pageEvents,
  partners: pagePartners,
  blog: pageBlog,
  registry: pageRegistry,
  economy: pageEconomy,
  nudges: pageNudges,
  audit: pageAudit,
  team: pageTeam,
  waitlist: pageWaitlist,
  testers: pageTesters,
  messages: pageTeamMessages,
  mail: pageMail,
  mailing: pageMailing,
  guide: pageGuide,
};
const PAGES = Object.fromEntries(Object.entries(BUILDERS).map(([k, fn]) => [k, [PAGE_LABELS[k], fn]]));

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
  // La section de la page ouverte se déplie dans l'arbre (les autres sections
  // dépliées le restent : plusieurs branches peuvent rester ouvertes).
  set({ page, expanded: { ...ui.expanded, [sectionOf(page).id]: true } });
  setupSearch(page, samePage);
  location.hash = `#/${page}`;
  closeNav();
  window.scrollTo(0, 0);
  closeAccountMenu();
  if (ui.palette) set({ palette: false });
  document.title = `${PAGES[page][0]} | Backoffice Zola`;

  loadSeq += 1;
  const seq = loadSeq;
  document.querySelector('#page-root .search-empty')?.remove();
  set({ content: h('div', { class: 'page-loading', 'aria-label': 'Chargement' }), contentKey: ui.contentKey + 1, actions: null });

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

// Le compteur du Courrier reste juste même sans changer de page.
if (typeof window !== 'undefined') {
  setInterval(() => { if (state.me && !document.hidden) paintMailCount(); }, 60_000);
}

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

// Chevron de branche : pointe vers la droite, pivote vers le bas à l'ouverture.
const CARET = '<path d="M9 6l6 6-6 6"/>';

function Shell() {
  const u = ui;
  const me = u.me;
  const roleLabel = me ? ROLE_LABEL[me.role] || me.role : '';
  const email = me?.email ?? '';
  const search = SEARCH[u.page];
  const section = sectionOf(u.page);

  const countOf = (key) => u.counts[key]?.n || 0;
  const alertOf = (key) => (u.counts[key] ? u.counts[key].alert : ALERT_BY_DEFAULT.has(key));
  // Compteur d'une section de l'arbre : la somme de ses pages ; rouge si l'une
  // d'elles est en alerte (dossier mineur).
  const sectionCount = (s) => {
    let n = 0;
    let alert = false;
    for (const p of s.pages) {
      const k = PAGE_COUNT[p];
      if (!k) continue;
      n += countOf(k);
      if (countOf(k) && alertOf(k)) alert = true;
    }
    return n ? <span className={`tree-count${alert ? ' alert' : ''}`}>{String(n)}</span> : null;
  };
  // Pastille d'une feuille (page) de l'arbre.
  const leafCount = (p) => {
    const k = PAGE_COUNT[p];
    const n = k ? countOf(k) : 0;
    return n ? <span className={`tree-count${alertOf(k) ? ' alert' : ''}`}>{String(n)}</span> : null;
  };

  // Une branche est dépliée si l'état le dit. La page ouverte déplie la sienne
  // (géré dans go) ; l'utilisateur peut en ouvrir ou fermer plusieurs.
  const isOpen = (s) => !!u.expanded[s.id];
  const toggle = (s) => set({ expanded: { ...u.expanded, [s.id]: !u.expanded[s.id] } });

  const refresh = async () => {
    set({ spinning: true });
    await go(state.page);
    set({ spinning: false });
  };

  // Après chaque nouvelle page : la recherche locale s'applique au contenu.
  useLayoutEffect(() => { if (u.content) applyLocalSearch(); }, [u.contentKey]);

  // Une feuille cliquable : point + libellé + compteur éventuel.
  const leaf = (p) => (
    <button key={p} type="button"
      className={`tree-leaf${u.page === p ? ' on' : ''}`}
      aria-current={u.page === p ? 'page' : undefined}
      onClick={() => go(p)}>
      <span className="tree-dot" aria-hidden="true"></span>
      <span className="tree-label">{PAGE_LABELS[p]}</span>
      {leafCount(p)}
    </button>
  );

  // Une branche de l'arbre. Une section à page unique (Accueil, Contenu) est
  // une feuille de premier niveau : le clic ouvre directement sa page.
  const branch = (s) => {
    if (s.pages.length === 1) {
      const p = s.pages[0];
      return (
        <button key={s.id} type="button"
          className={`tree-sec solo${u.page === p ? ' on' : ''}`}
          aria-current={u.page === p ? 'page' : undefined}
          onClick={() => go(p)}>
          <span className="tree-caret-gap" aria-hidden="true"></span>
          <Icon className="tree-ico" d={s.icon} />
          <span className="tree-label">{s.label}</span>
          {sectionCount(s)}
        </button>
      );
    }
    const open = isOpen(s);
    return (
      <div key={s.id} className={`tree-branch${open ? ' open' : ''}${section.id === s.id ? ' current' : ''}`}>
        <button type="button" className="tree-sec"
          aria-expanded={String(open)} onClick={() => toggle(s)}>
          <Icon className={`tree-caret${open ? ' open' : ''}`} d={CARET} />
          <Icon className="tree-ico" d={s.icon} />
          <span className="tree-label">{s.label}</span>
          {sectionCount(s)}
        </button>
        {open ? <div className="tree-leaves">{s.pages.map(leaf)}</div> : null}
      </div>
    );
  };

  // Fil d'Ariane : « Section › Page ». Quand la page porte le nom de sa section
  // (Accueil, Membres), on ne répète pas.
  const pageLabel = PAGES[u.page][0];
  const crumb = section.label === pageLabel
    ? [section.label]
    : [section.label, pageLabel];

  return (
    <div className={`shell${u.view === 'app' ? '' : ' hidden'}`} id="view-app">
      <header className="c-top">
        <button className="icon-btn burger" id="btn-burger" aria-label="Ouvrir le menu" onClick={() => document.body.classList.toggle('nav-open')}>
          <Icon d='<path d="M4 7h16M4 12h16M4 17h16"/>' />
        </button>
        <div className="c-brand">
          <span className="c-mark" aria-hidden="true">Z</span>
          <span className="c-name"><b>Zola</b><small>Console</small></span>
        </div>
        {search ? (
          <form className="tb-search" id="tb-search" role="search" onSubmit={(e) => { e.preventDefault(); runSearch(true); }}>
            <Icon d='<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>' />
            <input type="search" id="tb-search-input" placeholder={search?.placeholder || 'Chercher'} aria-label={search?.placeholder || 'Chercher'} onInput={() => runSearch(false)} />
            <kbd aria-hidden="true">/</kbd>
          </form>
        ) : (
          <button type="button" className="c-jump" onClick={openPalette}>
            <Icon d='<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>' />
            <span>Aller à une page, chercher un membre…</span>
            <kbd>⌘K</kbd>
          </button>
        )}
        <div className="spacer"></div>
        <button className={`tb-urgent${u.urgent ? '' : ' hidden'}`} id="tb-urgent" type="button" onClick={() => go('safety')}>{u.urgent ? (u.urgent > 1 ? `${u.urgent} dossiers mineurs à traiter` : '1 dossier mineur à traiter') : ''}</button>
        {u.stamp ? <span className="tb-stamp">Mis à jour à {u.stamp}</span> : null}
        <button className={`icon-btn${u.spinning ? ' spin' : ''}`} id="btn-refresh" type="button" aria-label="Actualiser" title={u.refreshTitle} onClick={refresh}>
          <Icon d='<path d="M20 11a8 8 0 10-2.3 5.7"/><path d="M20 4v7h-7"/>' />
        </button>
        <div className="account">
          <button className="account-btn" id="account-btn" type="button" aria-haspopup="menu" aria-expanded={String(u.menuOpen)} onClick={(e) => { e.stopPropagation(); set({ menuOpen: !u.menuOpen }); }}>
            <span className="initials" id="who-initials">{me ? (email.trim()[0] || '·').toUpperCase() : '·'}</span>
            <span className="who"><b id="who-email">{email}</b><span id="who-role">{roleLabel}</span></span>
            <Icon className="chev" d='<path d="M8 9l4-4 4 4M8 15l4 4 4-4"/>' />
          </button>
          <div className={`account-menu${u.menuOpen ? '' : ' hidden'}`} id="account-menu" role="menu">
            <div className="am-head"><b id="menu-email">{email}</b><span id="menu-role">{roleLabel}</span></div>
            <button className="am-item" type="button" role="menuitem" onClick={() => go('guide')}>Guide de modération</button>
            <button className="am-item" type="button" role="menuitem" onClick={() => go('audit')}>Journal des actions</button>
            <button className="am-item danger" type="button" id="btn-logout" role="menuitem" onClick={() => { closeAccountMenu(); logout(); }}>Déconnexion</button>
          </div>
        </div>
      </header>

      <div className="c-body">
        <div className="nav-backdrop" id="nav-backdrop" onClick={closeNav}></div>
        <aside className="c-tree">
          <div className="c-tree-title">Sections</div>
          <nav className="c-tree-nav" aria-label="Sections du backoffice">
            {SECTIONS.map(branch)}
          </nav>
        </aside>

        <section className="c-panel">
          <nav className="c-crumb" aria-label="Fil d'Ariane">
            {crumb.map((label, i) => (
              <Fragment key={i}>
                {i ? <span className="c-crumb-sep" aria-hidden="true">›</span> : null}
                <span className={i === crumb.length - 1 ? 'c-crumb-cur' : undefined}>{label}</span>
              </Fragment>
            ))}
          </nav>
          <div className="page-head">
            <div className="ph-row">
              <div className="ph-titles">
                <h1 id="page-title">{pageLabel}</h1>
                {u.page === 'dashboard' ? <p className="ph-sub">{TODAY()}</p> : null}
              </div>
              {u.actions && u.actions.length ? <div className="ph-actions">{u.actions.map((n, i) => <Fragment key={i}>{n}</Fragment>)}</div> : null}
            </div>
          </div>
          <main className="page" id="page-root" key={u.contentKey}>{Array.isArray(u.content) ? u.content.map((n, i) => <Fragment key={i}>{n}</Fragment>) : u.content}</main>
        </section>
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
      // ⌘K / Ctrl+K : palette de commandes, depuis n'importe où.
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && ui.view === 'app') {
        e.preventDefault();
        set({ palette: !ui.palette });
        return;
      }
      // « / » place le curseur dans la recherche de l'en-tête, hors d'un champ.
      if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const t = e.target;
        const typing = t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
        const box = document.getElementById('tb-search');
        if (!typing && box && !box.classList.contains('hidden') && ui.view === 'app' && !ui.drawer && !ui.modal && !ui.palette) {
          e.preventDefault();
          document.getElementById('tb-search-input')?.focus();
        }
        return;
      }
      if (e.key !== 'Escape') return;
      if (ui.modal || ui.compare || ui.viewer || ui.palette) return;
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
      {layer && u.palette ? createPortal(<Palette />, layer) : null}
      {layer ? createPortal(u.toasts.map((t) => <div key={t.id} className={`toast${t.isError ? ' err' : ''}`}>{t.message}</div>), layer) : null}
    </>
  );
}
