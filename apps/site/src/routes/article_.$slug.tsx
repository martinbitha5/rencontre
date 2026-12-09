// Une page HTML par article, écrite à la construction : titre, texte,
// couverture réduite, balises de partage et données pour Google sont déjà
// dans la page. Les aperçus WhatsApp et Facebook montrent la vraie
// couverture de l'article.
import { createFileRoute, notFound } from '@tanstack/react-router';
import { ICON_AND_FONT_LINKS } from '../lib/head';
import { POSTS, articlePath, excerptOf, fmtDate, readTime } from '../lib/blog';
import Analytics from '../components/Analytics';
import { ArticleLayout } from '../components/ArticleChrome';
import css from '../styles/pages/article-page.css?raw';

export const Route = createFileRoute('/article_/$slug')({
  loader: ({ params }) => {
    const post = POSTS.find((p) => p.slug === params.slug);
    if (!post) throw notFound();
    return post;
  },
  head: ({ loaderData: post }) => {
    if (!post) return {};
    const excerpt = excerptOf(post);
    const canonical = 'https://zola-rdc.com' + articlePath(post.slug);
    const ogImage = post.cover?.og || 'https://zola-rdc.com/og-image.jpg';
    const jsonLd = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: post.title,
      description: excerpt,
      image: ogImage,
      datePublished: post.published_at,
      inLanguage: 'fr',
      mainEntityOfPage: canonical,
      author: { '@type': 'Organization', name: 'Zola', url: 'https://zola-rdc.com/' },
      publisher: { '@type': 'Organization', name: 'Zola', url: 'https://zola-rdc.com/' },
    });
    return {
      meta: [
        { title: post.title + ' | Blog Zola' },
        { name: 'description', content: excerpt },
        { property: 'og:site_name', content: 'Zola' },
        { property: 'og:locale', content: 'fr_CD' },
        { property: 'og:type', content: 'article' },
        { property: 'og:url', content: canonical },
        { property: 'og:title', content: post.title },
        { property: 'og:description', content: excerpt },
        { property: 'og:image', content: ogImage },
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:title', content: post.title },
        { name: 'twitter:description', content: excerpt },
        { name: 'twitter:image', content: ogImage },
        { name: 'theme-color', content: '#ffffff' },
      ],
      links: [
        { rel: 'canonical', href: canonical },
        ...ICON_AND_FONT_LINKS,
        { rel: 'stylesheet', href: '/theme.css' },
      ],
      styles: [{ children: css }],
      scripts: [{ type: 'application/ld+json', children: jsonLd }],
    };
  },
  component: Page,
});

function Page() {
  const post = Route.useLoaderData();
  const cover = post.cover;
  return (
    <>
      <ArticleLayout>
        <div id="article" className="">
          <p className="kicker">Article</p>
          <h1>{post.title}</h1>
          <p className="meta">{fmtDate(post.published_at) + ' · ' + readTime(post.content)}</p>
          {cover && (
            <img className="cover" src={cover.src} srcSet={cover.srcset}
              sizes="(max-width: 760px) 100vw, 712px" alt={post.title}
              loading="eager" fetchPriority="high" decoding="async" />
          )}
          {/* Texte déjà converti et nettoyé à la construction (prepare-blog). */}
          <div className="content" dangerouslySetInnerHTML={{ __html: post.html }} />
          <a className="backlink" href="/blog">Voir tous les articles</a>
        </div>
      </ArticleLayout>
      <Analytics />
    </>
  );
}
