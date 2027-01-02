// Backoffice Zola : articles du blog (section Contenu).
//
// Page autonome, aux couleurs de Zola : une liste d'articles (filtre + panneau)
// et un éditeur en tiroir. Le style est scopé à la page par un <style> injecté
// une seule fois (classe racine .zb), comme registry.jsx : rien n'est ajouté à
// admin.css / console.css, et la page ne dépend plus des classes partagées.
// La logique (RPC, création, édition, publication) est inchangée.
import { useRef, useState } from 'react';
import {
  h, toast, ago, fmtDate, openDrawer, closeDrawer, go, supabase, COVER_CACHE_SECONDS,
  pageActions, state, isPreview, preview,
} from './core.jsx';
import { ImagePicker } from './image-picker.jsx';

// ---------------------------------------------------------------------------
// Style scopé, aux couleurs de Zola (accent #fd267a, dégradé flamme, rose doux
// #ffe1ea, Montserrat). Injecté une seule fois, partagé par la liste et le
// tiroir d'édition.
// ---------------------------------------------------------------------------
const STYLE_ID = 'zola-blog-style';
const CSS = `
.zb { --zb-accent: #fd267a; --zb-accent-2: #ff6036; --zb-accent-hover: #e6175f;
  --zb-soft: #ffe1ea; --zb-line-pink: #ffc2d6;
  --zb-ink: #24262a; --zb-muted: #6b6676; --zb-faint: #9b95a6; --zb-line: #ece7ee;
  font-family: 'Montserrat', ui-sans-serif, system-ui, sans-serif; color: var(--zb-ink); min-width: 0; }

/* ---------- Filtre (segmented, pilules) ---------- */
.zb .zb-filters { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
.zb .zb-chip { display: inline-flex; align-items: center; gap: 7px;
  padding: 7px 14px; border-radius: 999px; border: 1px solid var(--zb-line);
  background: #fff; color: var(--zb-ink); font: inherit; font-size: .85rem;
  font-weight: 600; cursor: pointer; transition: background .1s ease, border-color .1s ease, color .1s ease; }
.zb .zb-chip:hover { background: #fff5f8; border-color: var(--zb-line-pink); }
.zb .zb-chip.on { background: var(--zb-soft); color: var(--zb-accent); border-color: var(--zb-accent); }
.zb .zb-chip .zb-n { font-variant-numeric: tabular-nums; font-weight: 700; font-size: .78rem;
  color: var(--zb-muted); background: #fff; border: 1px solid var(--zb-line);
  border-radius: 999px; min-width: 18px; padding: 0 6px; text-align: center; line-height: 1.55; }
.zb .zb-chip.on .zb-n { color: var(--zb-accent); border-color: var(--zb-line-pink); background: #fff; }

/* ---------- Panneau : carte + en-tête + tableau ---------- */
.zb .zb-panel { border: 1px solid var(--zb-line); border-radius: 12px; background: #fff;
  overflow: hidden; min-width: 0; }
.zb .zb-panel-head { padding: 14px 18px; border-bottom: 1px solid var(--zb-line);
  display: flex; align-items: baseline; gap: 10px;
  background: linear-gradient(90deg, #fff7fa, #fff); }
.zb .zb-panel-head h2 { margin: 0; font-size: 1.02rem; font-weight: 800; color: var(--zb-ink); }
.zb .zb-panel-head span { color: var(--zb-muted); font-size: .8rem; }

.zb .zb-scroll { overflow-x: auto; }
.zb table { width: 100%; border-collapse: collapse; }
.zb thead th { text-align: left; font-size: .72rem; font-weight: 700; letter-spacing: .04em;
  text-transform: uppercase; color: var(--zb-muted); padding: 10px 18px;
  border-bottom: 1px solid var(--zb-line); white-space: nowrap; }
.zb thead th.zb-go-h { width: 30px; }
.zb tbody td { padding: 12px 18px; border-bottom: 1px solid var(--zb-line);
  vertical-align: middle; font-size: .88rem; }
.zb tbody tr:last-child td { border-bottom: 0; }
.zb tbody tr.zb-click { cursor: pointer; transition: background .1s ease; }
.zb tbody tr.zb-click:hover { background: #fff8fb; }

/* Cellule « Article » : vignette + titre + adresse */
.zb .zb-art { display: flex; align-items: center; gap: 12px; min-width: 0; }
.zb .zb-thumb { width: 66px; height: 42px; flex: 0 0 66px; border-radius: 8px;
  object-fit: cover; background: #f1ecf4; border: 1px solid var(--zb-line); display: block; }
.zb .zb-thumb.ph { display: grid; place-items: center; color: var(--zb-faint);
  background: linear-gradient(135deg, #fff1f6, #fff); }
.zb .zb-thumb.ph svg { width: 20px; height: 20px; }
.zb .zb-art-txt { min-width: 0; }
.zb .zb-title { font-weight: 700; color: var(--zb-ink); line-height: 1.3;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.zb .zb-slug { font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace;
  font-size: .74rem; color: var(--zb-muted); margin-top: 2px;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

/* Statut */
.zb .zb-status { display: inline-flex; align-items: center; gap: 7px; white-space: nowrap;
  padding: 3px 11px; border-radius: 999px; font-size: .75rem; font-weight: 700; }
.zb .zb-status .dot { width: 7px; height: 7px; border-radius: 50%; flex: 0 0 7px; }
.zb .zb-status.pub { background: #e7f6ec; color: #15803d; }
.zb .zb-status.pub .dot { background: #16a34a; }
.zb .zb-status.draft { background: #f1ecf4; color: var(--zb-muted); }
.zb .zb-status.draft .dot { background: var(--zb-faint); }

.zb .zb-date { color: var(--zb-muted); white-space: nowrap; font-variant-numeric: tabular-nums; }
.zb .zb-go { color: var(--zb-faint); text-align: right; font-size: 1.1rem; line-height: 1; }

.zb .zb-empty { padding: 34px 18px; text-align: center; color: var(--zb-muted); font-size: .9rem; }

/* ---------- Éditeur (tiroir) ---------- */
.zb.zb-editor { display: flex; flex-direction: column; gap: 18px; padding: 2px; }
.zb .zb-f { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.zb .zb-f > label.zb-label { font-weight: 700; font-size: .82rem; color: var(--zb-ink); margin: 0; }
.zb .zb-f input[type=text], .zb .zb-f textarea { width: 100%; }
.zb .zb-hint { color: var(--zb-muted); font-size: .78rem; margin: 0; line-height: 1.45; }
.zb .zb-text { min-height: 320px; font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace;
  font-size: .82rem; line-height: 1.6; }

/* Interrupteur « Publié » sous forme de carte cliquable */
.zb .zb-check { display: flex; align-items: flex-start; gap: 11px; cursor: pointer;
  padding: 13px 15px; border: 1px solid var(--zb-line); border-radius: 10px; background: #faf8fb; }
.zb .zb-check:hover { border-color: var(--zb-line-pink); }
.zb .zb-check input { margin-top: 2px; }
.zb .zb-check-txt { display: flex; flex-direction: column; gap: 2px; }
.zb .zb-check-txt b { font-size: .88rem; font-weight: 700; color: var(--zb-ink); }
.zb .zb-check-txt span { font-size: .78rem; color: var(--zb-muted); }

.zb .zb-foot { display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
  margin-top: 2px; padding-top: 16px; border-top: 1px solid var(--zb-line); }
.zb .zb-foot .zb-sp { flex: 1; }

/* ---------- Téléphone et tablette : le tableau se replie en fiches ---------- */
@media (max-width: 900px) {
  .zb thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  .zb tbody tr { display: grid; grid-template-columns: auto 1fr; gap: 6px 12px;
    padding: 14px 16px; border-bottom: 1px solid var(--zb-line); }
  .zb tbody tr:last-child { border-bottom: 0; }
  .zb tbody td { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; padding: 0; border: 0; }
  .zb tbody td.zb-art-cell { grid-column: 1 / -1; flex-direction: row; align-items: center; }
  .zb tbody td.zb-go-cell { display: none; }
  .zb tbody td[data-l]::before { content: attr(data-l); color: var(--zb-muted);
    font-size: .7rem; font-weight: 700; text-transform: uppercase; letter-spacing: .03em; }
  .zb .zb-title { white-space: normal; }
}
`;

function ensureStyle() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ID)) return;
  const el = document.createElement('style');
  el.id = STYLE_ID;
  el.textContent = CSS;
  document.head.append(el);
}

// Icône « image manquante » pour les articles sans couverture.
const IMG_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>';

function slugify(text) {
  return text.toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

export async function pageBlog(root) {
  ensureStyle();
  pageActions(h('button', { key: 'new', class: 'btn', onclick: () => openPostEditor(null) }, 'Nouvel article'));

  const { data: posts, error } = isPreview()
    ? { data: structuredClone(preview.data.posts || []), error: null }
    : await supabase
      .from('posts')
      .select('id, slug, title, published, published_at, updated_at, cover_url')
      .order('updated_at', { ascending: false });

  if (error) {
    root.append(h('div', { class: 'zb' }, h('div', { class: 'zb-panel' }, h('div', { class: 'zb-empty', text: 'Erreur de chargement.' }))));
    return;
  }
  root.append(h(PostList, { posts: posts || [] }));
}

const POST_TABS = [['all', 'Tous'], ['published', 'Publiés'], ['draft', 'Brouillons']];

function PostList({ posts }) {
  const [tab, setTab] = useState(state.blogFilter || 'all');
  const by = { all: posts.length, published: posts.filter((p) => p.published).length };
  by.draft = posts.length - by.published;
  const shown = tab === 'all' ? posts : posts.filter((p) => (tab === 'published') === !!p.published);
  const pick = (v) => { state.blogFilter = v; setTab(v); };

  const thumb = (p) => (p.cover_url
    ? h('img', { class: 'zb-thumb', src: p.cover_url, alt: '', loading: 'lazy' })
    : h('span', { class: 'zb-thumb ph', svg: IMG_ICON, 'aria-hidden': 'true' }));

  const statusCell = (p) => (p.published
    ? h('span', { class: 'zb-status pub' }, h('span', { class: 'dot' }), 'Publié')
    : h('span', { class: 'zb-status draft' }, h('span', { class: 'dot' }), 'Brouillon'));

  const rows = shown.map((p) => h('tr', { key: p.id, class: 'zb-click', onclick: () => openPostEditor(p.id) },
    h('td', { class: 'zb-art-cell' }, h('div', { class: 'zb-art' },
      thumb(p),
      h('div', { class: 'zb-art-txt' },
        h('div', { class: 'zb-title', text: p.title }),
        h('div', { class: 'zb-slug', text: `zola-rdc.com/article/${p.slug}` })))),
    h('td', { 'data-l': 'Statut' }, statusCell(p)),
    h('td', { 'data-l': 'Publié le', class: 'zb-date', text: p.published_at ? fmtDate(p.published_at) : '—' }),
    h('td', { 'data-l': 'Modifié', class: 'zb-date', text: ago(p.updated_at) }),
    h('td', { class: 'zb-go zb-go-cell', 'aria-hidden': 'true', text: '›' })));

  const filters = h('div', { class: 'zb-filters' },
    ...POST_TABS.map(([v, label]) => h('button', { key: v, type: 'button', class: `zb-chip${tab === v ? ' on' : ''}`, onclick: () => pick(v) },
      label, h('span', { class: 'zb-n', text: String(by[v]) }))));

  const body = rows.length
    ? h('div', { class: 'zb-panel' },
        h('div', { class: 'zb-panel-head' },
          h('h2', { text: 'Articles' }),
          h('span', { text: `${shown.length} article${shown.length > 1 ? 's' : ''}` })),
        h('div', { class: 'zb-scroll' }, h('table', {},
          h('thead', {}, h('tr', {},
            h('th', {}, 'Article'), h('th', {}, 'Statut'), h('th', {}, 'Publié le'),
            h('th', {}, 'Modifié'), h('th', { class: 'zb-go-h' }))),
          h('tbody', {}, ...rows))))
    : h('div', { class: 'zb-panel' },
        h('div', { class: 'zb-empty', text: posts.length ? 'Aucun article dans cette liste.' : 'Aucun article. Créez le premier avec « Nouvel article ».' }));

  return h('div', { class: 'zb' }, filters, body);
}

function PostEditor({ initial }) {
  const post = useRef(initial);
  const [title, setTitle] = useState(initial?.title || '');
  const [slug, setSlug] = useState(initial?.slug || '');
  const excerpt = useRef(null);
  const cover = useRef(null);
  const content = useRef(null);
  const published = useRef(null);

  const onTitle = (e) => {
    setTitle(e.target.value);
    if (!post.current) setSlug(slugify(e.target.value));
  };

  const save = async () => {
    const t = title.trim();
    const s = slug.trim();
    const cur = post.current;
    if (!t) { toast('Le titre est obligatoire.', true); return; }
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s)) { toast('Adresse invalide : minuscules, chiffres et tirets seulement.', true); return; }
    let cover_url = cur?.cover_url ?? null;
    let savedNote = '';
    try {
      // undefined : couverture gardée ; null : retirée ; objet : nouvelle image.
      const img = await cover.current.result();
      if (img === null) cover_url = null;
      if (img) {
        const path = `covers/${Date.now()}.${img.ext}`;
        const { error } = await supabase.storage.from('blog').upload(path, img.blob, {
          contentType: img.type,
          cacheControl: COVER_CACHE_SECONDS,
        });
        if (error) throw error;
        cover_url = supabase.storage.from('blog').getPublicUrl(path).data.publicUrl;
        savedNote = img.note;
      }
      const isPublished = published.current.checked;
      const payload = {
        title: t, slug: s, excerpt: excerpt.current.value.trim(), content: content.current.value, cover_url, published: isPublished,
        published_at: isPublished ? (cur?.published_at ?? new Date().toISOString()) : null,
      };
      let error;
      if (cur) ({ error } = await supabase.from('posts').update(payload).eq('id', cur.id));
      else {
        const res = await supabase.from('posts').insert(payload).select('*').single();
        error = res.error;
        if (!error) post.current = res.data;
      }
      if (error) throw error;
      toast('Enregistré.' + savedNote);
      go('blog');
      closeDrawer();
    } catch (e) {
      toast(e?.code === '23505' ? 'Cette adresse est déjà utilisée par un autre article.' : "Erreur lors de l'enregistrement.", true);
    }
  };

  const remove = async () => {
    if (!confirm('Supprimer définitivement cet article ?')) return;
    const { error } = await supabase.from('posts').delete().eq('id', initial.id);
    if (error) { toast('Suppression impossible.', true); return; }
    closeDrawer();
    toast('Article supprimé.');
    go('blog');
  };

  return h('div', { class: 'zb zb-editor' },
    h('div', { class: 'zb-f' },
      h('label', { class: 'zb-label' }, 'Titre'),
      h('input', { type: 'text', maxLength: 200, value: title, onChange: onTitle })),
    h('div', { class: 'zb-f' },
      h('label', { class: 'zb-label' }, "Adresse de l'article dans le lien"),
      h('input', { type: 'text', maxLength: 200, value: slug, onChange: (e) => setSlug(e.target.value) }),
      h('p', { class: 'zb-hint', text: slug ? `Lien : zola-rdc.com/article/${slug} · minuscules, chiffres et tirets` : 'Minuscules, chiffres et tirets. Exemple : reussir-son-premier-rendez-vous' })),
    h('div', { class: 'zb-f' },
      h('label', { class: 'zb-label' }, 'Extrait'),
      h('input', { ref: excerpt, type: 'text', maxlength: '400', value: initial?.excerpt || '' })),
    h('div', { class: 'zb-f' },
      h('label', { class: 'zb-label' }, 'Image de couverture'),
      h(ImagePicker, {
        handle: cover, aspect: 16 / 10, currentUrl: initial?.cover_url || null,
        hint: 'Format 16:10, celui des cartes du blog. Sur la page de l’article, le haut et le bas sont légèrement rognés.',
      })),
    h('div', { class: 'zb-f' },
      h('label', { class: 'zb-label' }, "Texte de l'article"),
      h('textarea', { ref: content, class: 'zb-text', value: initial?.content || '' })),
    h('label', { class: 'zb-check' },
      h('input', { ref: published, type: 'checkbox', checked: !!initial?.published }),
      h('span', { class: 'zb-check-txt' },
        h('b', { text: 'Publié' }),
        h('span', { text: "Visible sur le site. Décoché, l'article reste un brouillon." }))),
    h('div', { class: 'zb-foot' },
      initial ? h('button', { class: 'btn danger sm', onclick: remove }, "Supprimer l'article") : null,
      h('span', { class: 'zb-sp' }),
      h('button', { class: 'btn ghost', onclick: closeDrawer }, 'Annuler'),
      h('button', { class: 'btn', onclick: save }, 'Enregistrer')));
}

async function openPostEditor(postId) {
  ensureStyle();
  let post = null;
  if (postId) {
    const { data, error } = isPreview()
      ? { data: structuredClone((preview.data.posts || []).find((p) => p.id === postId) || null), error: null }
      : await supabase.from('posts').select('*').eq('id', postId).single();
    if (error) { toast('Chargement impossible.', true); return; }
    post = data;
  }
  openDrawer(
    [h('div', {}, h('h2', { text: post ? "Modifier l'article" : 'Nouvel article' }),
      post ? h('div', { class: 'hint', text: post.published ? 'Publié' : 'Brouillon' }) : null)],
    [h(PostEditor, { initial: post })],
  );
}
