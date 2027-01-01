// Fabrique le « Secret Key » attendu par Supabase (Auth > Providers > Apple) à
// partir de la clé .p8 téléchargée chez Apple, et le place dans le
// presse-papiers sans l'afficher. Apple limite sa durée à 6 mois : à relancer
// avant l'échéance, sinon « Continuer avec Apple » cesse de marcher.
//
//   node scripts/apple-secret.mjs [chemin/vers/AuthKey_XXXXXXXXXX.p8]
//
// La clé .p8 est secrète : elle ne doit jamais entrer dans le dépôt.
import { spawnSync } from 'node:child_process';
import { createPrivateKey, sign } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

const TEAM_ID = '9627GHXUCH';
const KEY_ID = 'NXKK22C5R5';
const SERVICES_ID = 'com.zolardc.app.web';
const DAYS = 180;

const file = process.argv[2] ?? path.join(homedir(), 'Downloads', `AuthKey_${KEY_ID}.p8`);
if (!existsSync(file)) {
  console.error(`Clé introuvable : ${file}`);
  console.error('Relance la commande en ajoutant le chemin du fichier .p8 à la fin.');
  process.exit(1);
}

const now = Math.floor(Date.now() / 1000);
const exp = now + DAYS * 24 * 3600;
const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const body = `${encode({ alg: 'ES256', kid: KEY_ID })}.${encode({
  iss: TEAM_ID,
  iat: now,
  exp,
  aud: 'https://appleid.apple.com',
  sub: SERVICES_ID,
})}`;
const signature = sign('sha256', Buffer.from(body), {
  key: createPrivateKey(readFileSync(file)),
  dsaEncoding: 'ieee-p1363',
}).toString('base64url');

const copy = process.platform === 'win32' ? 'clip' : 'pbcopy';
const result = spawnSync(copy, { input: `${body}.${signature}` });
if (result.status !== 0) {
  console.error('Impossible de copier le code dans le presse-papiers.');
  process.exit(1);
}
console.log('Code copié dans le presse-papiers. Colle-le dans Supabase, champ « Secret Key ».');
console.log(`À renouveler avant le ${new Date(exp * 1000).toLocaleDateString('fr-FR')}.`);
