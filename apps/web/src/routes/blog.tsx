import { Copyright } from '../components/Copyright';
import { useEffect, useRef, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { SUPABASE_URL, SUPABASE_KEY } from '../lib/supabase-public.js';
import { storeNote } from '../lib/stores.js';
import { POSTS, POSTS_QUERY, articlePath, cardMeta, type Post } from '../lib/blog';
import { ICON_AND_FONT_LINKS } from '../lib/head';
import Analytics from '../components/Analytics';
import css0 from '../styles/pages/blog.css?raw';

export const Route = createFileRoute('/blog')({
  head: () => ({
    meta: [
      { title: "Blog Zola | Rencontres, conseils et nouveautés de l'app dans les deux Congo" },
      { name: "description", content: "Le blog de Zola, l'app de rencontre de la RDC et du Congo-Brazzaville. Conseils pour bien se rencontrer, nouveautés de l'app, soirées à venir et histoires de la communauté." },
      { property: "og:site_name", content: "Zola" },
      { property: "og:locale", content: "fr_CD" },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://zola-rdc.com/blog" },
      { property: "og:title", content: "Blog Zola | Rencontres, conseils et nouveautés" },
      { property: "og:description", content: "Conseils pour bien se rencontrer, nouveautés de l'app, soirées à venir et histoires de la communauté Zola." },
      { property: "og:image", content: "https://zola-rdc.com/og-image.jpg" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "theme-color", content: "#ffffff" },
    ],
    links: [
      { rel: "canonical", href: "https://zola-rdc.com/blog" },
      { rel: "preconnect", href: "https://sbsxgwdpdjxsrxcccwno.supabase.co", crossOrigin: "anonymous" },
      { rel: "dns-prefetch", href: "https://sbsxgwdpdjxsrxcccwno.supabase.co" },
      ...ICON_AND_FONT_LINKS,
      { rel: "stylesheet", href: "/theme.css" },
    ],
    styles: [{ children: css0 }],
    scripts: [],
  }),
  component: Page,
});

// Blog : les articles sont lus dans Supabase pendant la construction
// (scripts/prepare-blog.mjs) et écrits directement dans la page. Le visiteur
// reçoit une page déjà remplie, avec des couvertures réduites. Ensuite, sans
// rien bloquer, la page branche la recherche et vérifie discrètement auprès
// de Supabase si un article a été publié ou retiré depuis la construction.

const BUILT = new Map(POSTS.map((p) => [p.slug, p]));

// Un article déjà construit a sa page statique ; un article publié depuis
// passe par la page de secours, qui le lit en direct.
const hrefOf = (post: Post) =>
  BUILT.has(post.slug) ? articlePath(post.slug) : 'article.html?slug=' + encodeURIComponent(post.slug);

const norm = (text: unknown) => String(text || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

const signature = (posts: Post[]) =>
  posts.map((p) => [p.slug, p.title, p.excerpt, p.cover_url, p.published_at].join('|')).join('\n');

// La couverture apparaît en fondu une fois chargée (classe « loaded »).
function Cover({ post, eager, onPaint }: { post: Post; eager: boolean; onPaint?: (src: string) => void }) {
  const img = useRef<HTMLImageElement>(null);
  const [loaded, setLoaded] = useState(false);
  const reveal = () => {
    setLoaded(true);
    if (onPaint && img.current?.naturalWidth) onPaint(img.current.currentSrc || img.current.src);
  };
  // Image déjà chargée avant que React ne prenne la main.
  useEffect(() => { if (img.current?.complete) reveal(); }, []);
  if (!post.cover_url) return <div className="cover" />;
  const sizes = eager ? '(max-width: 820px) 100vw, 560px' : '(max-width: 820px) 100vw, 540px';
  return (
    <div className={loaded ? 'cover loaded' : 'cover'}>
      <img ref={img} alt="" decoding="async" loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : 'low'}
        src={post.cover ? post.cover.src : encodeURI(post.cover_url)} srcSet={post.cover?.srcset}
        sizes={post.cover ? sizes : undefined} onLoad={reveal} onError={() => setLoaded(true)} />
    </div>
  );
}

function Card({ post }: { post: Post }) {
  return (
    <a className="post" href={hrefOf(post)}>
      <Cover post={post} eager={false} />
      <p className="kicker">Article</p>
      <h2>{post.title}</h2>
      <p className="excerpt">{post.excerpt || ''}</p>
      <p className="meta">{cardMeta(post)}</p>
    </a>
  );
}

function Page() {
  const [all, setAll] = useState<Post[]>(POSTS);
  const [announce, setAnnounce] = useState(true);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [heroBg, setHeroBg] = useState<string | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  // Actualisation en arrière-plan, après l'affichage, sans concurrencer les
  // images de la page.
  useEffect(() => {
    let alive = true;
    const refresh = async () => {
      try {
        const res = await fetch(SUPABASE_URL + POSTS_QUERY, {
          headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY },
        });
        if (!res.ok) return;
        const fresh: Post[] = await res.json();
        if (!alive || signature(fresh) === signature(POSTS)) return;
        // On garde les couvertures réduites des articles déjà construits.
        setAll(fresh.map((p) => {
          const b = BUILT.get(p.slug);
          return b && b.cover_url === p.cover_url ? { ...p, cover: b.cover } : p;
        }));
      } catch {
        /* hors ligne : la liste construite reste affichée */
      }
    };
    const id = 'requestIdleCallback' in window
      ? window.requestIdleCallback(refresh, { timeout: 4000 })
      : window.setTimeout(refresh, 1500);
    return () => { alive = false; 'cancelIdleCallback' in window ? window.cancelIdleCallback(id) : clearTimeout(id); };
  }, []);

  function toggleSearch() {
    const open = !searchOpen;
    setSearchOpen(open);
    if (open) {
      requestAnimationFrame(() => {
        input.current?.focus();
        panel.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    } else {
      setQuery('');
    }
  }

  const q = norm(query.trim());
  const hits = q ? all.filter((p) => norm(p.title).includes(q) || norm(p.excerpt).includes(q) || norm(p.content).includes(q)) : null;
  const [latest, ...rest] = all;

  let content;
  if (hits) {
    content = hits.length
      ? <div id="content" className=""><div className="grid">{hits.map((post) => <Card key={post.slug} post={post} />)}</div></div>
      : <div id="content" className="state">Aucun article ne correspond à votre recherche.</div>;
  } else if (!latest) {
    content = <div id="content" className="state">Les premiers articles arrivent très bientôt.</div>;
  } else {
    content = (
      <div id="content" className="">
        <a className="featured" href={hrefOf(latest)}>
          {/* Le héro reprend la couverture de l'article vedette, une fois
              l'image chargée : le navigateur réutilise le même fichier au
              lieu de le télécharger deux fois. */}
          <Cover key={latest.slug} post={latest} eager onPaint={setHeroBg} />
          <div>
            <p className="kicker">Article</p>
            <h2>{latest.title}</h2>
            <p className="excerpt">{latest.excerpt || ''}</p>
            <p className="meta">{cardMeta(latest)}</p>
          </div>
        </a>
        {rest.length > 0 && <div className="grid">{rest.map((post) => <Card key={post.slug} post={post} />)}</div>}
      </div>
    );
  }

  return (
    <>
      {announce && (
        <div className="announce" id="announce">{storeNote()}{' '}<button type="button" aria-label="Fermer" onClick={() => setAnnounce(false)}>✕</button></div>
      )}
      <header className="hero" id="hero" style={heroBg ? { backgroundImage: `url('${heroBg}')` } : undefined}>
        <nav className="hero-nav">
          <a className="brand" href="/">ZOLA</a>
          {' '}
          <span className="logo" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" xmlns="http://www.w3.org/2000/svg">
              <path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4" />
              <path d="M14 13.12c0 2.38 0 6.38-1 8.88" />
              <path d="M17.29 21.02c.12-.6.43-2.3.5-3.02" />
              <path d="M2 12a10 10 0 0 1 18-6" />
              <path d="M2 16h.01" />
              <path d="M21.8 16c.2-2 .131-5.354 0-6" />
              <path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2" />
              <path d="M8.65 22c.21-.66.45-1.32.57-2" />
              <path d="M9 6.8a6 6 0 0 1 9 5.2v2" />
            </svg>
          </span>
          <div className="nav-right">
            <button type="button" className="search-btn" id="search-btn" aria-label="Rechercher un article" aria-expanded={searchOpen} onClick={toggleSearch}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" xmlns="http://www.w3.org/2000/svg">
                <circle cx="11" cy="11" r="7" />
                <line x1="16.5" y1="16.5" x2="21" y2="21" />
              </svg>
            </button>
            {' '}
            <a className="back" href="/">Accueil</a>
          </div>
        </nav>
        <div className="hero-title">
          <h1>Des conseils, des histoires et des nouveautés pour se rencontrer dans les deux Congo</h1>
        </div>
      </header>
      <div className={searchOpen ? 'search-panel open' : 'search-panel'} id="search-panel" ref={panel}>
        <input type="search" id="search-input" ref={input} placeholder="Rechercher un article…" autoComplete="off"
          value={query} onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Escape') toggleSearch(); }} />
        <p className="search-count" id="search-count">{hits ? hits.length + (hits.length > 1 ? ' résultats' : ' résultat') : ''}</p>
      </div>
      <main>
        {content}
      </main>
      <footer>
        <nav className="foot-nav"><a href="/blog">Blog</a> <a href="/faq">F.A.Q</a> <a href="/conditions">Conditions générales</a> <a href="/confidentialite">Confidentialité</a> <a href="/conseils">Conseils et sécurité</a> <a href="/securite-enfants">Sécurité des enfants</a> <a href="/mentions-legales">Mentions légales</a> <a href="/contact">Contact</a></nav>
        <p className="foot-copy"><Copyright /></p>
      </footer>
      <Analytics />
    </>
  );
}
