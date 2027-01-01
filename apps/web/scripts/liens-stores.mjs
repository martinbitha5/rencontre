// Après la construction : écrit le lien App Store dans les pages statiques de
// public/ (telecharger, ouvrir, p), qui ne passent pas par React. Vide tant que
// IOS_LIVE vaut false dans src/lib/stores.js.
import { readFileSync, writeFileSync } from 'node:fs';
import { STORES } from '../src/lib/stores.js';

for (const nom of ['telecharger', 'ouvrir', 'p']) {
  const f = new URL(`../dist/client/${nom}.html`, import.meta.url);
  const html = readFileSync(f, 'utf8');
  if (html.split('data-ios=""').length !== 2) throw new Error(`${nom}.html : data-ios="" introuvable`);
  writeFileSync(f, html.replace('data-ios=""', `data-ios="${STORES.ios ?? ''}"`));
}
