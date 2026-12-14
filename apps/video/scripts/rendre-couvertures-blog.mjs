// Rend les couvertures des guides du blog dans apps/web/public/img/blog/.
//   node scripts/rendre-couvertures-blog.mjs [fichier]
// PNG rendu par Remotion dans out/blog/, puis WebP 1600 x 1000 pour le site.
import { bundle } from "@remotion/bundler";
import { getCompositions, renderStill } from "@remotion/renderer";
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ici = path.dirname(fileURLToPath(import.meta.url));
const web = path.resolve(ici, "..", "..", "web");
// sharp vient du site, qui l'utilise déjà pour préparer le blog.
const sharp = createRequire(path.join(web, "package.json"))("sharp");
const png = path.join(ici, "..", "out", "blog");
const sortie = path.join(web, "public", "img", "blog");
mkdirSync(png, { recursive: true });

const seul = process.argv[2];
const serveUrl = await bundle({ entryPoint: path.join(ici, "..", "src", "blog", "index.tsx") });
const compositions = (await getCompositions(serveUrl)).filter((c) => !seul || c.id === `Blog-${seul}`);
for (const composition of compositions) {
  const nom = composition.id.replace(/^Blog-/, "");
  const fichierPng = path.join(png, `${nom}.png`);
  await renderStill({ composition, serveUrl, output: fichierPng, imageFormat: "png", overwrite: true });
  await sharp(fichierPng).webp({ quality: 80 }).toFile(path.join(sortie, `${nom}.webp`));
  console.log("ok", nom);
}
