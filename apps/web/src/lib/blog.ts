// Articles du blog, préparés à la construction par scripts/prepare-blog.mjs.
import posts from '../generated/posts.json';

export type Cover = { src: string; srcset: string; og?: string };
export type Post = {
  slug: string; title: string; excerpt: string | null; content: string | null;
  cover_url: string | null; published_at: string; cover?: Cover | null; html?: string;
};

export const POSTS = posts as Post[];

export function fmtDate(iso?: string | null) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function readTime(text?: string | null) {
  const words = String(text || '').split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200)) + ' min de lecture';
}

export const cardMeta = (post: Post) => fmtDate(post.published_at) + ' · ' + readTime(post.content || post.excerpt);

export const articlePath = (slug: string) => '/article/' + encodeURIComponent(slug);

export function excerptOf(post: Post) {
  return String(post.excerpt || post.content || '')
    .replace(/[#*_>\[\]]/g, '').replace(/\s+/g, ' ').trim().slice(0, 160);
}

export const POSTS_QUERY =
  '/rest/v1/posts?select=slug,title,excerpt,content,cover_url,published_at' +
  '&published=eq.true&order=published_at.desc&limit=200';
