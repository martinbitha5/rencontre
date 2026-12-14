// Étape lancée avant `vite build` : lit les articles du blog dans Supabase
// et prépare tout ce qui ne doit pas être fait chez le visiteur.
//
//  - src/generated/posts.json : les articles publiés, leur texte déjà mis
//    en HTML (marked + nettoyage), leur couverture réduite ;
//  - public/blog-img/ : trois versions par couverture, 600 et 1200 px en WebP
//    pour les pages, 1000 px en JPEG pour les aperçus WhatsApp et Facebook
//    (plus compatibles, et sous les 300 Ko que WhatsApp accepte).
//
// Avant, chaque visiteur ouvrait une page vide qui demandait ensuite les
// articles à Supabase, puis téléchargeait la couverture d'origine (2,2 Mo).
// Ces deux dossiers sont produits à chaque construction et ne sont pas
// suivis par git.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { marked } from 'marked';
import sanitizeHtml from 'sanitize-html';
import { SUPABASE_URL, SUPABASE_KEY } from '../src/lib/supabase-public.js';

const POSTS_QUERY =
  '/rest/v1/posts?select=slug,title,excerpt,content,cover_url,published_at' +
  '&published=eq.true&order=published_at.desc&limit=200';
const IMG_DIR = 'public/blog-img';

// Si Supabase ne répond pas, la construction échoue au lieu de publier un
// blog vide.
async function getPosts() {
  let lastError;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await fetch(SUPABASE_URL + POSTS_QUERY, {
        headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY },
      });
      if (!res.ok) throw new Error('Supabase a répondu ' + res.status);
      return await res.json();
    } catch (error) {
      lastError = error;
      await new Promise((r) => setTimeout(r, attempt * 2000));
    }
  }
  throw new Error('Impossible de lire les articles du blog : ' + lastError?.message);
}

// Une image plus étroite que la taille demandée n'est jamais agrandie : le
// srcset annonce donc la largeur réellement produite. Orientation : une
// photo de téléphone est souvent enregistrée couchée avec une consigne de
// rotation (EXIF) ; sharp la redresse avant de réduire (.rotate()).
async function coverSet(url) {
  if (!url) return null;
  const src = encodeURI(url);
  // Une image du site lui-même (zola-rdc.com/img/...) est lue dans public/ :
  // elle est livrée avec le site, inutile de la retélécharger.
  const own = url.match(/^https:\/\/zola-rdc\.com(\/img\/[a-z0-9/_.-]+)$/i);
  let input;
  if (own) input = readFileSync('public' + own[1]);
  else {
    const res = await fetch(src);
    if (!res.ok) throw new Error('Couverture introuvable : ' + src);
    input = Buffer.from(await res.arrayBuffer());
  }
  const upright = await sharp(input).rotate().toBuffer({ resolveWithObject: true });
  const width = upright.info.width;
  const id = createHash('sha1').update(src).digest('hex').slice(0, 10);

  const make = async (w, format) => {
    const file = `${id}-${w}.${format === 'jpeg' ? 'jpg' : 'webp'}`;
    let img = sharp(upright.data).resize({ width: w, withoutEnlargement: true });
    img = format === 'jpeg' ? img.jpeg({ quality: 60, mozjpeg: true }) : img.webp({ quality: 62 });
    await img.toFile(`${IMG_DIR}/${file}`);
    return `/blog-img/${file}`;
  };
  const smallW = Math.min(600, width);
  const largeW = Math.min(1200, width);
  const [small, large, og] = await Promise.all([
    make(smallW, 'webp'), make(largeW, 'webp'), make(Math.min(1000, width), 'jpeg'),
  ]);
  const srcset = smallW >= largeW ? `${large} ${largeW}w` : `${small} ${smallW}w, ${large} ${largeW}w`;
  return { src: large, srcset, og: 'https://zola-rdc.com' + og };
}

// Même rendu que l'ancienne page (marked + nettoyage), fait une fois à la
// construction au lieu de charger deux librairies chez chaque visiteur.
function renderMarkdown(markdown) {
  return sanitizeHtml(marked.parse(markdown || ''), {
    allowedTags: sanitizeHtml.defaults.allowedTags.concat(['img', 'h1', 'h2']),
    allowedAttributes: {
      a: ['href', 'title', 'target', 'rel'],
      img: ['src', 'alt', 'title', 'width', 'height'],
    },
  });
}

rmSync(IMG_DIR, { recursive: true, force: true });
mkdirSync(IMG_DIR, { recursive: true });
mkdirSync('src/generated', { recursive: true });

const posts = await getPosts();
const out = await Promise.all(posts.map(async (p) => ({
  ...p,
  cover: await coverSet(p.cover_url),
  html: renderMarkdown(p.content),
})));
writeFileSync('src/generated/posts.json', JSON.stringify(out));
console.log(`Blog : ${out.length} article(s), couvertures dans ${IMG_DIR}/`);
