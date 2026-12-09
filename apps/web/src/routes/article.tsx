// Page de secours : elle ne sert qu'aux articles publiés depuis la dernière
// construction du site (les autres ont leur page statique dans /article/,
// le .htaccess y renvoie). Elle lit l'article en direct dans Supabase.
import { useEffect, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import { SUPABASE_URL, SUPABASE_KEY } from '../lib/supabase-public.js';
import { ICON_AND_FONT_LINKS } from '../lib/head';
import { excerptOf, fmtDate, readTime, type Post } from '../lib/blog';
import Analytics from '../components/Analytics';
import { ArticleLayout } from '../components/ArticleChrome';
import css from '../styles/pages/article-page.css?raw';

const DESCRIPTION = "Un article du blog de Zola, l'app de rencontre des deux Congo.";

export const Route = createFileRoute('/article')({
  head: () => ({
    meta: [
      { title: 'Article | Blog Zola' },
      { name: 'description', content: DESCRIPTION },
      { property: 'og:site_name', content: 'Zola' },
      { property: 'og:type', content: 'article' },
      { property: 'og:title', content: 'Article | Blog Zola' },
      { property: 'og:description', content: DESCRIPTION },
      { property: 'og:image', content: 'https://zola-rdc.com/og-image.jpg' },
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'theme-color', content: '#ffffff' },
    ],
    links: [
      { rel: 'preconnect', href: 'https://sbsxgwdpdjxsrxcccwno.supabase.co', crossOrigin: 'anonymous' },
      { rel: 'dns-prefetch', href: 'https://sbsxgwdpdjxsrxcccwno.supabase.co' },
      ...ICON_AND_FONT_LINKS,
      { rel: 'stylesheet', href: '/theme.css' },
    ],
    styles: [{ children: css }],
  }),
  component: Page,
});

type State =
  | { kind: 'loading' }
  | { kind: 'message'; text: string }
  | { kind: 'post'; post: Post; html: string };

// Balises pour Google (qui exécute le script) : description, adresse
// canonique et données structurées de l'article. Les aperçus de WhatsApp ou
// Facebook, eux, ne lisent que le HTML brut et gardent le visuel générique.
function describe(post: Post, slug: string) {
  document.title = post.title + ' | Blog Zola';
  const canonical = 'https://zola-rdc.com/article?slug=' + encodeURIComponent(slug);
  const setMeta = (sel: string, attr: Record<string, string>, value: string) => {
    let el = document.head.querySelector(sel);
    if (!el) { el = document.createElement('meta'); document.head.append(el); }
    for (const [k, v] of Object.entries(attr)) el.setAttribute(k, v);
    el.setAttribute('content', value);
  };
  const excerpt = excerptOf(post);
  setMeta('meta[name="description"]', { name: 'description' }, excerpt);
  setMeta('meta[property="og:title"]', { property: 'og:title' }, post.title);
  setMeta('meta[property="og:description"]', { property: 'og:description' }, excerpt);
  if (post.cover_url) setMeta('meta[property="og:image"]', { property: 'og:image' }, post.cover_url);
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) { link = document.createElement('link'); link.rel = 'canonical'; document.head.append(link); }
  link.href = canonical;
  const ld = document.createElement('script');
  ld.type = 'application/ld+json';
  ld.textContent = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: excerpt,
    image: post.cover_url || 'https://zola-rdc.com/og-image.jpg',
    datePublished: post.published_at,
    inLanguage: 'fr',
    mainEntityOfPage: canonical,
    author: { '@type': 'Organization', name: 'Zola', url: 'https://zola-rdc.com/' },
    publisher: { '@type': 'Organization', name: 'Zola', url: 'https://zola-rdc.com/' },
  });
  document.head.append(ld);
}

function Page() {
  const [state, setState] = useState<State>({ kind: 'loading' });

  useEffect(() => {
    // Le slug voyage dans la query string (?slug=), pas dans le fragment (#) :
    // WhatsApp, Messenger et les navigateurs intégrés coupent parfois ce qui
    // suit le « # ». L'ancienne forme #slug reste lue, puis l'adresse est
    // réécrite pour que la personne copie une URL solide.
    const fromHash = decodeURIComponent(location.hash.slice(1));
    const fromQuery = new URLSearchParams(location.search).get('slug');
    const slug = fromQuery || fromHash;
    if (fromHash && !fromQuery) history.replaceState(null, '', 'article.html?slug=' + encodeURIComponent(fromHash));
    if (!slug) { location.replace('blog.html'); return; }

    (async () => {
      try {
        const res = await fetch(
          SUPABASE_URL + '/rest/v1/posts?select=title,excerpt,content,cover_url,published_at' +
            '&published=eq.true&slug=eq.' + encodeURIComponent(slug) + '&limit=1',
          { headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY } },
        );
        if (!res.ok) throw new Error('http ' + res.status);
        const [post] = await res.json();
        if (!post) { setState({ kind: 'message', text: "Cet article n'existe pas ou n'est plus disponible." }); return; }
        describe(post, slug);
        setState({ kind: 'post', post, html: DOMPurify.sanitize(marked.parse(post.content || '') as string) });
      } catch {
        setState({ kind: 'message', text: "Impossible de charger l'article pour le moment. Réessayez dans un instant." });
      }
    })();
  }, []);

  return (
    <>
      <ArticleLayout>
        {state.kind === 'loading' && <div id="article" className="state">Chargement…</div>}
        {state.kind === 'message' && <div id="article" className="state">{state.text}</div>}
        {state.kind === 'post' && (
          <div id="article" className="">
            <p className="kicker">Article</p>
            <h1>{state.post.title}</h1>
            <p className="meta">{fmtDate(state.post.published_at) + ' · ' + readTime(state.post.content)}</p>
            {/* Décodage hors du fil principal : le texte reste manipulable
                pendant que la couverture se décode. */}
            {state.post.cover_url && (
              <img className="cover" src={state.post.cover_url} alt={state.post.title} loading="eager" fetchPriority="high" decoding="async" />
            )}
            <div className="content" dangerouslySetInnerHTML={{ __html: state.html }} />
            <a className="backlink" href="blog.html">Voir tous les articles</a>
          </div>
        )}
      </ArticleLayout>
      <Analytics />
    </>
  );
}
