// Barre du haut et pied de page communs aux pages d'article.
import { Copyright } from './Copyright';
import type { ReactNode } from 'react';

export function ArticleTopbar() {
  return (
    <nav className="topbar">
      <a className="brand" href="/">ZOLA</a>
      {' '}
      <span className="logo" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" xmlns="http://www.w3.org/2000/svg"><path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4" /><path d="M14 13.12c0 2.38 0 6.38-1 8.88" /><path d="M17.29 21.02c.12-.6.43-2.3.5-3.02" /><path d="M2 12a10 10 0 0 1 18-6" /><path d="M2 16h.01" /><path d="M21.8 16c.2-2 .131-5.354 0-6" /><path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2" /><path d="M8.65 22c.21-.66.45-1.32.57-2" /><path d="M9 6.8a6 6 0 0 1 9 5.2v2" /></svg>
      </span>
      {' '}
      <a className="back" href="/blog">Tous les articles</a>
    </nav>
  );
}

export function ArticleFooter() {
  return (
    <footer>
      <nav className="foot-nav"><a href="/blog">Blog</a> <a href="/faq">F.A.Q</a> <a href="/conditions">Conditions générales</a> <a href="/confidentialite">Confidentialité</a> <a href="/conseils">Conseils et sécurité</a> <a href="/securite-enfants">Sécurité des enfants</a> <a href="/mentions-legales">Mentions légales</a> <a href="/contact">Contact</a></nav>
      <p className="foot-copy"><Copyright /></p>
    </footer>
  );
}

export function ArticleLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <ArticleTopbar />
      <div className="wrap">{children}</div>
      <ArticleFooter />
    </>
  );
}
