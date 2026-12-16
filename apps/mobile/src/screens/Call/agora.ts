// Module natif Agora chargé à la demande : il n'existe pas dans Expo Go, où un
// import en tête ferait tomber l'app au chargement de la route. La version
// web (agora.web.ts) ne l'importe pas du tout : le paquet ne se compile pas
// pour le web.
import { IS_EXPO_GO } from '@/utils/expoGo';

export type AgoraModule = typeof import('react-native-agora');
let agoraModule: AgoraModule | null | undefined;

export function loadAgora(): AgoraModule | null {
  if (agoraModule !== undefined) return agoraModule;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    agoraModule = IS_EXPO_GO ? null : (require('react-native-agora') as AgoraModule);
  } catch {
    agoraModule = null;
  }
  return agoraModule;
}
