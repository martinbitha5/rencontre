// Rend une pub : PubExplicative, ou celle que nomme PUB (PUB=PubNouvelAn).
//   node scripts/rendre-pub-explicative.mjs sortie.mp4
//   node scripts/rendre-pub-explicative.mjs dossier/ 1.5 9.8 ...   (images de contrôle, en secondes)
// NAVIGATEUR : chemin d'un Chromium déjà installé (facultatif).
import { bundle } from "@remotion/bundler";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [sortie, ...instants] = process.argv.slice(2);
const racine = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const nav = process.env.NAVIGATEUR
  ? { browserExecutable: process.env.NAVIGATEUR, chromeMode: "chrome-for-testing" }
  : {};
const serveUrl = await bundle({ entryPoint: path.join(racine, "src/index.ts") });
const composition = await selectComposition({ serveUrl, id: process.env.PUB ?? "PubExplicative", ...nav });

if (instants.length) {
  await Promise.all(
    instants.map((s) =>
      renderStill({
        serveUrl,
        composition,
        frame: Math.round(Number(s) * composition.fps),
        output: path.join(sortie, `${s}.png`),
        scale: 0.5,
        inputProps: { son: "" },
        ...nav,
      }),
    ),
  );
} else {
  await renderMedia({ serveUrl, composition, codec: "h264", crf: 19, pixelFormat: "yuv420p", audioCodec: "aac", colorSpace: "bt709", concurrency: "100%", outputLocation: sortie, ...nav });
}
