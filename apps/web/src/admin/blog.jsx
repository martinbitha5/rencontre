// Backoffice Zola : articles du blog.
import { useRef, useState } from 'react';
import {
  h, toast, ago, fmtDate, pill, empty, openDrawer, closeDrawer, go, supabase, COVER_CACHE_SECONDS,
  pageActions, state, isPreview, preview,
} from './core.jsx';
import { ImagePicker } from './image-picker.jsx';

function slugify(text) {
  return text.toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

export async function pageBlog(root) {
  pageActions(h('button', { key: 'new', class: 'btn', onclick: () => openPostEditor(null) }, 'Nouvel article'));

  const { data: posts, error } = isPreview()
    ? { data: structuredClone(preview.data.posts || []), error: null }
    : await supabase
      .from('posts')
      .select('id, slug, title, published, published_at, updated_at')
      .order('updated_at', { ascending: false });

  if (error) { root.append(h('div', { class: 'card' }, empty('Erreur de chargement.'))); return; }
  root.append(h(PostList, { posts: posts || [] }));
}

const POST_TABS = [['all', 'Tous'], ['published', 'Publiés'], ['draft', 'Brouillons']];

function PostList({ posts }) {
  const [tab, setTab] = useState(state.blogFilter || 'all');
  const by = { all: posts.length, published: posts.filter((p) => p.published).length };
  by.draft = posts.length - by.published;
  const shown = tab === 'all' ? posts : posts.filter((p) => (tab === 'published') === !!p.published);
  const pick = (v) => { state.blogFilter = v; setTab(v); };

  const rows = shown.map((p) => h('tr', { key: p.id, class: 'clickable', onclick: () => openPostEditor(p.id) },
    h('td', { 'data-l': 'Article', class: 'bl-name' }, h('b', { text: p.title }),
      h('div', { class: 'bl-slug', text: `zola-rdc.com/article/${p.slug}` })),
    h('td', { 'data-l': 'Statut' }, pill(p.published ? 'Publié' : 'Brouillon', p.published ? 'green dot' : 'grey dot')),
    h('td', { 'data-l': 'Publié le', class: 'ev-date', text: p.published_at ? fmtDate(p.published_at) : '—' }),
    h('td', { 'data-l': 'Modifié', class: 'ev-date', text: ago(p.updated_at) })));

  return h('div', {},
    h('div', { class: 'chips' },
      ...POST_TABS.map(([v, label]) => h('button', { key: v, class: `chip${tab === v ? ' on' : ''}`, onclick: () => pick(v) },
        label, h('span', { class: 'chip-n', text: ` ${by[v]}` })))),
    rows.length
      ? h('div', { class: 'table-wrap' }, h('table', { class: 'bl-table' },
          h('thead', {}, h('tr', {}, h('th', {}, 'Article'), h('th', {}, 'Statut'), h('th', {}, 'Publié le'), h('th', {}, 'Modifié'))),
          h('tbody', {}, ...rows)))
      : h('div', { class: 'card' }, empty(posts.length ? 'Aucun article dans cette liste.' : 'Aucun article. Créez le premier.')));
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

  return h('div', { class: 'card bl-editor' },
    h('div', { class: 'bl-f' },
      h('label', { class: 'field' }, 'Titre'),
      h('input', { type: 'text', maxLength: 200, value: title, onChange: onTitle })),
    h('div', { class: 'bl-f' },
      h('label', { class: 'field' }, "Adresse de l'article dans le lien"),
      h('input', { type: 'text', maxLength: 200, value: slug, onChange: (e) => setSlug(e.target.value) }),
      h('p', { class: 'hint', text: slug ? `Lien : zola-rdc.com/article/${slug} · minuscules, chiffres et tirets` : 'Minuscules, chiffres et tirets. Exemple : reussir-son-premier-rendez-vous' })),
    h('div', { class: 'bl-f' },
      h('label', { class: 'field' }, 'Extrait'),
      h('input', { ref: excerpt, type: 'text', maxlength: '400', value: initial?.excerpt || '' })),
    h('div', { class: 'bl-f' },
      h('label', { class: 'field' }, 'Image de couverture'),
      h(ImagePicker, {
        handle: cover, aspect: 16 / 10, currentUrl: initial?.cover_url || null,
        hint: 'Format 16:10, celui des cartes du blog. Sur la page de l’article, le haut et le bas sont légèrement rognés.',
      })),
    h('div', { class: 'bl-f' },
      h('label', { class: 'field' }, "Texte de l'article"),
      h('textarea', { ref: content, class: 'bl-text', value: initial?.content || '' })),
    h('div', { class: 'bl-f' },
      h('label', { class: 'bl-check' },
        h('input', { ref: published, type: 'checkbox', checked: !!initial?.published }), 'Publié (visible sur le site)')),
    h('div', { class: 'bl-foot' },
      initial ? h('button', { class: 'btn danger sm', onclick: remove }, "Supprimer l'article") : null,
      h('span', { class: 'sp' }),
      h('button', { class: 'btn ghost', onclick: closeDrawer }, 'Annuler'),
      h('button', { class: 'btn', onclick: save }, 'Enregistrer')));
}

async function openPostEditor(postId) {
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
