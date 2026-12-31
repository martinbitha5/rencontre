import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Linking from 'expo-linking';

// Retour d'une connexion Google ou Apple : zola://auth-callback#access_token=…
//
// Sur Android, la page Google s'ouvre dans un onglet Chrome, à côté de l'app.
// Le lien de retour peut arriver APRÈS que l'app est repassée au premier plan,
// ou même dans une app relancée de zéro (Android ferme souvent Zola pendant ce
// temps sur les petits téléphones). On garde donc une trace de la demande : le
// lien est accepté quel que soit le moment où il arrive (providers/auth), et
// seulement si ce téléphone l'a demandé. Sans cette trace, un vieux lien
// rejoué par Android rouvrirait un compte déconnecté, et un lien fabriqué par
// quelqu'un d'autre pourrait connecter la personne à un compte qui n'est pas
// le sien.
const KEY = 'zola:oauth-pending';
const PENDING_MS = 15 * 60 * 1000;

export const oauthRedirect = Linking.createURL('/auth-callback');

export function isOAuthReturn(url: string | null | undefined): url is string {
  return !!url && /(^|\/)auth-callback\/?([?#]|$)/.test(url);
}

let pendingSince = 0;

export async function markOAuthPending(): Promise<void> {
  pendingSince = Date.now();
  await AsyncStorage.setItem(KEY, String(pendingSince)).catch(() => {});
}

export async function isOAuthPending(): Promise<boolean> {
  const since =
    pendingSince || Number(await AsyncStorage.getItem(KEY).catch(() => null)) || 0;
  const age = Date.now() - since;
  return since > 0 && age >= 0 && age < PENDING_MS;
}

export async function clearOAuthPending(): Promise<void> {
  pendingSince = 0;
  await AsyncStorage.removeItem(KEY).catch(() => {});
}

export function parseReturnParams(url: string): Record<string, string> {
  const out: Record<string, string> = {};
  const fragment = url.split('#')[1] || url.split('?')[1] || '';
  for (const pair of fragment.split('&')) {
    const [k, v] = pair.split('=');
    if (k && v) out[decodeURIComponent(k)] = decodeURIComponent(v);
  }
  return out;
}
