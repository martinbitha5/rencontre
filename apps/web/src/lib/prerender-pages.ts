// Liste des pages écrites en HTML à la construction, avec le nom de fichier
// attendu par le .htaccess de Hostinger (/faq -> faq.html). Les articles du
// blog viennent de src/generated/posts.json (scripts/prepare-blog.mjs) : une
// page par article publié.
import { readFileSync } from 'node:fs';

const FIXED = [
  '/partenaires', '/admin',
  '/', '/blog', '/article', '/faq', '/conseils', '/contact', '/conditions', '/confidentialite',
  '/securite-enfants', '/mentions-legales', '/404',
];

export async function prerenderPages() {
  const posts: { slug: string }[] = JSON.parse(readFileSync(new URL('../generated/posts.json', import.meta.url), 'utf8'));
  const page = (path: string, file: string) => ({ path, prerender: { enabled: true, outputPath: file } });
  return [
    ...FIXED.map((p) => page(p, p === '/' ? '/index.html' : `${p}.html`)),
    ...posts.map((p) => page(`/article/${encodeURIComponent(p.slug)}`, `/article/${p.slug}.html`)),
    page('/sitemap.xml', '/sitemap.xml'),
  ];
}
