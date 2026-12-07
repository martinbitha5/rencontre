// Lance l'app pour Expo Go sur un téléphone du même Wi-Fi.
//
// - `--go` : expo-dev-client est installé, sans ce drapeau le QR code ouvrirait
//   une « development build » au lieu d'Expo Go.
// - Compte Expo obligatoire des deux côtés (constaté le 07/12/2026, SDK 58) :
//   Expo Go refuse tout projet anonyme ou non signé (« You need to be signed in
//   to Expo Go and Expo CLI »). Ni EXPO_OFFLINE ni un projet sans projectId ne
//   passent. Il faut donc `eas login` (ou `npx expo login`) sur l'ordinateur et
//   le même compte dans Expo Go ; Expo CLI signe alors le manifeste.
// - EXPO_OFFLINE est retiré s'il traîne dans l'environnement Windows : hors
//   ligne, Expo CLI ne peut pas signer et Expo Go refuse le projet.
import { spawn } from 'node:child_process';

const env = { ...process.env };
delete env.EXPO_OFFLINE;

// Une seule ligne de commande : sous Windows, npx est un script .cmd qui
// demande un shell, et Node refuse désormais de concaténer des arguments
// séparés dans ce cas.
const extra = process.argv.slice(2).filter((a) => /^[\w=:.\/-]+$/.test(a)).join(' ');
const child = spawn(`npx expo start --go ${extra}`.trim(), { stdio: 'inherit', env, shell: true });
child.on('exit', (code) => process.exit(code ?? 0));
