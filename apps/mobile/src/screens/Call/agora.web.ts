// Web : pas d'appels (react-native-agora est un module natif). L'écran d'appel
// se ferme proprement s'il est ouvert ici.
export type AgoraModule = typeof import('react-native-agora');

export function loadAgora(): AgoraModule | null {
  return null;
}
