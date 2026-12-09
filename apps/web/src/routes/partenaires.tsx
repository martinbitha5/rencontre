// Espace partenaire : inscription, connexion, dossier, soirées et chiffres.
// Les écrans vivent dans src/partner/. Les données passent par des RPC
// `partner_*` (migration 103) : la clé publique ne lit rien d'autre.
//
// Parcours : créer un compte (e-mail + mot de passe, code de confirmation
// reçu par e-mail) ou se connecter, déposer son dossier, attendre la
// validation de l'équipe, puis suivre ses soirées.
import { useEffect, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { rpc, supabase, type Partner } from '../partner/shared';
import Auth from '../partner/Auth';
import Space from '../partner/Space';
import { ApplyForm, Pending, Recovery, Suspended, type ApplyMode } from '../partner/Dossier';
import { ICON_AND_FONT_LINKS } from '../lib/head';
import Analytics from '../components/Analytics';
import css0 from '../styles/pages/partenaires.css?raw';

export const Route = createFileRoute('/partenaires')({
  head: () => ({
    meta: [
      { title: "Espace partenaire | Zola" },
      { property: "og:site_name", content: "Zola" },
      { property: "og:locale", content: "fr_CD" },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://zola-rdc.com/partenaires" },
      { property: "og:title", content: "Devenir partenaire Zola" },
      { property: "og:description", content: "Bars, restaurants, salles et marques : organisez des soirées Zola, posez l'affiche à l'entrée et suivez les entrées et les matchs." },
      { property: "og:image", content: "https://zola-rdc.com/og-image.jpg" },
      { name: "description", content: "Bars, restaurants, salles et marques : créez votre compte partenaire Zola, organisez des soirées, téléchargez l'affiche avec le code QR et suivez les entrées et les matchs." },
      { name: "theme-color", content: "#ffffff" },
    ],
    links: [
      { rel: "canonical", href: "https://zola-rdc.com/partenaires" },
      ...ICON_AND_FONT_LINKS,
      { rel: "preconnect", href: "https://sbsxgwdpdjxsrxcccwno.supabase.co" },
      { rel: "stylesheet", href: "/theme.css" },
      { rel: "stylesheet", href: "/legal.css" },
    ],
    styles: [{ children: css0 }],
    scripts: [],
  }),
  component: Page,
});

type View =
  | { name: 'loading'; error?: boolean }
  | { name: 'auth' }
  | { name: 'recovery' }
  | { name: 'apply'; mode: ApplyMode }
  | { name: 'pending' }
  | { name: 'suspended' }
  | { name: 'space' };

const HERO_SUB_DEFAULT = "Bar, restaurant, salle, marque. Créez votre compte, déposez votre dossier, et une fois validé par l'équipe, suivez vos soirées et leurs chiffres ici.";

function Page() {
  const [view, setView] = useState<View>({ name: 'loading' });
  const [email, setEmail] = useState<string | null>(null);
  const [partner, setPartner] = useState<Partner | null>(null);
  const [recovering, setRecovering] = useState(false);

  // Aiguillage : selon la session et l'état du dossier.
  async function route(isRecovering = recovering) {
    const { data: { session } } = await supabase().auth.getSession();
    setEmail(session?.user?.email || null);
    if (isRecovering && session) { setView({ name: 'recovery' }); return; }
    if (!session) { setPartner(null); setView({ name: 'auth' }); return; }

    let p: Partner | null;
    try {
      p = await rpc<Partner | null>('partner_me');
    } catch {
      setView({ name: 'loading', error: true });
      return;
    }
    setPartner(p);
    if (!p) setView({ name: 'apply', mode: 'new' });
    else if (p.status === 'pending') setView({ name: 'pending' });
    else if (p.status === 'rejected') setView({ name: 'apply', mode: 'rejected' });
    else if (p.status === 'suspended') setView({ name: 'suspended' });
    else setView({ name: 'space' });
  }

  useEffect(() => {
    // Lien « mot de passe oublié » : Supabase ouvre la session de
    // récupération depuis l'adresse et prévient par cet événement.
    const { data: sub } = supabase().auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setRecovering(true);
        setView({ name: 'recovery' });
      }
    });
    // Le lien de confirmation d'inscription ou de récupération arrive avec
    // les jetons dans l'adresse : on laisse le client les lire avant
    // d'aiguiller.
    const fromLink = /type=(recovery|signup)/.test(location.hash) || location.search.includes('code=');
    const rec = /type=recovery/.test(location.hash);
    if (rec) setRecovering(true);
    const t = setTimeout(() => route(rec), fromLink ? 300 : 0);
    return () => { clearTimeout(t); sub.subscription.unsubscribe(); };
  }, []);

  // Page d'accueil des visiteurs : carte plein écran, sans le bandeau titre.
  useEffect(() => {
    document.body.classList.toggle('auth-mode', view.name === 'auth');
  }, [view.name]);

  async function logout() {
    await supabase().auth.signOut();
    setPartner(null);
    await route(false);
  }

  const heroTitle = !email ? 'Devenir partenaire Zola' : !partner ? 'Votre dossier partenaire' : partner.venue_name;
  const heroSub = !partner ? HERO_SUB_DEFAULT : ({
    pending: 'Votre dossier est en cours d’examen par l’équipe Zola.',
    rejected: 'Votre dossier est à corriger avant validation.',
    suspended: 'Votre partenariat est suspendu.',
  }[partner.status] || 'Vos soirées Zola, leurs affiches et leurs chiffres.');

  return (
    <>
      <nav className="topbar">
        <a className="brand" href="/">ZOLA</a>
        {' '}
        <span className={email ? 'who' : 'who hidden'} id="who">{email || ''}</span>
        {' '}
        <a className={email ? 'back hidden' : 'back'} href="/" id="nav-home">Accueil</a>
        {' '}
        <button className={email ? 'link' : 'link hidden'} type="button" id="btn-logout" onClick={logout}>Se déconnecter</button>
      </nav>
      <div className="hero">
        <div className="hero-inner">
          <span className="kicker">Organisateurs</span>
          <h1 id="hero-title">{heroTitle}</h1>
          <p className="updated" id="hero-sub">{heroSub}</p>
        </div>
      </div>
      <main>
        {view.name === 'loading' && (
          <p className="empty" id="view-loading">{view.error ? 'Chargement impossible. Rechargez la page dans un instant.' : 'Chargement…'}</p>
        )}
        {view.name === 'auth' && (
          <Auth initial={typeof location !== 'undefined' && location.hash === '#connexion' ? 'login' : 'signup'} onSignedIn={() => route()} />
        )}
        {view.name === 'recovery' && <Recovery onDone={() => { setRecovering(false); route(false); }} />}
        {view.name === 'apply' && (
          <ApplyForm partner={partner} mode={view.mode} onSaved={() => route()} onCancel={() => route()} />
        )}
        {view.name === 'pending' && partner && <Pending partner={partner} onEdit={() => setView({ name: 'apply', mode: 'pending' })} />}
        {view.name === 'suspended' && partner && <Suspended partner={partner} />}
        {view.name === 'space' && partner && <Space partner={partner} onEditProfile={() => setView({ name: 'apply', mode: 'approved' })} />}
      </main>
      <Analytics />
    </>
  );
}
