
import { Copyright } from '../components/Copyright';
import { createFileRoute } from '@tanstack/react-router';
import { ICON_AND_FONT_LINKS } from '../lib/head';
import Analytics from '../components/Analytics';
import css0 from '../styles/pages/404.css?raw';

export const Route = createFileRoute('/404')({
  head: () => ({
    meta: [
      { title: "Page introuvable | Zola" },
      { name: "robots", content: "noindex" },
      { name: "theme-color", content: "#ffffff" },
    ],
    links: [
      ...ICON_AND_FONT_LINKS,
      { rel: "stylesheet", href: "/theme.css" },
    ],
    styles: [{ children: css0 }],
    scripts: [],
  }),
  component: Page,
});

function Page() {
  return (
    <>
      <nav className="topbar">
        <div className="topbar-inner"><a className="brand" href="/">ZOLA</a> <a className="back" href="/">Accueil</a></div>
      </nav>
      <main>
        <div className="box">
          <div className="code">Erreur 404</div>
          <h1>Cette page n'existe pas.</h1>
          <p>Le lien est peut-être incomplet, ou la page a été déplacée. Le blog et l'accueil, eux, sont bien là.</p>
          <div className="btn-row" style={{ justifyContent: "center" }}><a className="btn" href="/">Retour à l'accueil</a> <a className="btn ghost" href="/blog">Voir le blog</a></div>
        </div>
      </main>
      <footer>
        <nav className="foot-nav"><a href="/blog">Blog</a> <a href="/faq">F.A.Q</a> <a href="/conditions">Conditions générales</a> <a href="/confidentialite">Confidentialité</a> <a href="/contact">Contact</a></nav>
        <p className="foot-copy"><Copyright /></p>
      </footer>
      <Analytics />
    </>
  );
}
