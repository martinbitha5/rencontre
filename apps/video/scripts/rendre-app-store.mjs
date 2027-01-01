// Rend les images de la fiche App Store dans <racine>/app-store/.
//   node scripts/rendre-app-store.mjs
// Pour utiliser un Chrome déjà installé au lieu de celui que Remotion
// télécharge : CHROME="C:/Program Files/Google/Chrome/Application/chrome.exe".
// Pour ne refaire qu'une partie : node scripts/rendre-app-store.mjs Duo
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ici = path.dirname(fileURLToPath(import.meta.url));
const racine = path.resolve(ici, "..", "..", "..");
const sortie = path.join(racine, "app-store");

const cibles = [
  { id: "AppStore-EnTete", fichier: path.join(sortie, "1-en-tete", "en-tete-3840x1646.png") },
  { id: "AppStore-Universel", fichier: path.join(sortie, "1-en-tete", "universel-5244x2950.png") },
  { id: "AppStore-Recherche", fichier: path.join(sortie, "2-resultats-recherche", "recherche-3840x2560.png") },
];

// Captures d'écran, dans l'ordre d'affichage (voir src/appstore/EcranIphone.tsx).
const captures = ["rencontres", "profil", "likes", "discussion", "premier-message", "intention", "filtres"];
for (const [nom, dossier] of [["Iphone", "3-captures-iphone-1206x2622"], ["Duo", "4-captures-iphone-duo-2007x2853"]]) {
  captures.forEach((c, i) =>
    cibles.push({ id: `AppStore-${nom}-${i + 1}`, fichier: path.join(sortie, dossier, `${i + 1}-${c}.png`) }),
  );
}

const navigateur = process.env.CHROME
  ? { browserExecutable: process.env.CHROME, chromeMode: "chrome-for-testing" }
  : {};

const serveUrl = await bundle({ entryPoint: path.join(ici, "..", "src", "index.ts") });
const filtre = process.argv[2] ?? "";

// Les polices viennent de Google Fonts : une coupure réseau fait échouer le
// rendu, on retente avant d'abandonner.
async function rendre(c, essais = 4) {
  try {
    const composition = await selectComposition({ serveUrl, id: c.id, ...navigateur });
    await renderStill({ composition, serveUrl, output: c.fichier, imageFormat: "png", overwrite: true, ...navigateur });
  } catch (e) {
    if (essais <= 1) throw e;
    await rendre(c, essais - 1);
  }
}

for (const c of cibles.filter((x) => x.id.includes(filtre))) {
  mkdirSync(path.dirname(c.fichier), { recursive: true });
  await rendre(c);
  console.log("ok", path.relative(racine, c.fichier));
}
