// Backoffice Zola : articles du blog.
import { useRef, useState } from 'react';
import {
  h, toast, ago, pill, empty, openDrawer, closeDrawer, go, supabase, COVER_CACHE_SECONDS,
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
  const { data: posts, error } = await supabase
    .from('posts')
    .select('id, slug, title, published, published_at, updated_at')
    .order('updated_at', { ascending: false });

  root.append(
    h('p', { class: 'page-intro' }, "Les articles publiés apparaissent sur zola-rdc.com/blog. Lien à partager pour un article : zola-rdc.com/article/son-identifiant. Le site les affiche aussitôt, et les rend plus rapides à la prochaine construction."),
    h('div', { class: 'card' },
      h('div', { style: { display: 'flex', alignItems: 'center', gap: '12px' } },
        h('h2', { text: 'Articles', style: { flex: '1' } }),
        h('button', { class: 'btn sm', onclick: () => openPostEditor(null) }, 'Nouvel article')),
      error
        ? empty('Erreur de chargement.')
        : (posts || []).length
          ? h('div', { class: 'table-wrap', style: { marginTop: '12px' } }, h('table', {},
              h('tbody', {}, ...posts.map((p) => h('tr', { class: 'clickable', onclick: () => openPostEditor(p.id) },
                h('td', { 'data-l': 'Article' }, h('b', { text: p.title }), h('div', { class: 'hint', text: `/${p.slug}` })),
                h('td', { 'data-l': 'Modifié', class: 'hint', text: ago(p.updated_at) }),
                h('td', { 'data-l': 'État' }, pill(p.published ? 'Publié' : 'Brouillon', p.published ? 'green' : 'grey')))))))
          : empty('Aucun article. Créez le premier.')));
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

  return h('div', { class: 'card' },
    h('label', { class: 'field' }, 'Titre'),
    h('input', { type: 'text', maxLength: 200, value: title, onChange: onTitle }),
    h('label', { class: 'field', style: { marginTop: '12px' } }, "Adresse de l'article dans le lien"),
    h('input', { type: 'text', maxLength: 200, value: slug, onChange: (e) => setSlug(e.target.value) }),
    h('p', { class: 'hint' }, 'Minuscules, chiffres et tirets. Exemple : reussir-son-premier-rendez-vous'),
    h('label', { class: 'field', style: { marginTop: '12px' } }, 'Extrait'),
    h('input', { ref: excerpt, type: 'text', maxlength: '400', value: initial?.excerpt || '' }),
    h('label', { class: 'field', style: { marginTop: '12px' } }, 'Image de couverture'),
    h(ImagePicker, {
      handle: cover, aspect: 16 / 10, currentUrl: initial?.cover_url || null,
      hint: 'Format 16:10, celui des cartes du blog. Sur la page de l’article, le haut et le bas sont légèrement rognés.',
    }),
    h('label', { class: 'field', style: { marginTop: '12px' } }, "Texte de l'article"),
    h('textarea', { ref: content, value: initial?.content || '', style: { minHeight: '320px', fontFamily: 'Consolas, monospace', fontSize: '.85rem' } }),
    h('label', { style: { display: 'flex', gap: '8px', alignItems: 'center', marginTop: '12px', fontWeight: '600' } },
      h('input', { ref: published, type: 'checkbox', checked: !!initial?.published }), 'Publié (visible sur le site)'),
    h('div', { class: 'btn-row', style: { marginTop: '16px' } },
      h('button', { class: 'btn', onclick: save }, 'Enregistrer'),
      initial ? h('button', { class: 'btn danger sm', onclick: remove }, "Supprimer l'article") : null));
}

async function openPostEditor(postId) {
  let post = null;
  if (postId) {
    const { data, error } = await supabase.from('posts').select('*').eq('id', postId).single();
    if (error) { toast('Chargement impossible.', true); return; }
    post = data;
  }
  openDrawer(
    [h('div', {}, h('div', { style: { fontWeight: '700', fontSize: '1.02rem' } }, post ? "Modifier l'article" : 'Nouvel article'))],
    [h(PostEditor, { initial: post })],
  );
}
