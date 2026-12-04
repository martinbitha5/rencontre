import { Platform } from 'react-native';

// Protection contre les captures d'écran (02/12/2026). Les profils, les photos
// et les conversations ne doivent pas pouvoir être capturés puis partagés.
//
//   Android : drapeau système FLAG_SECURE. Une capture ou un enregistrement
//             de l'écran sort noir, et l'aperçu dans les applis récentes est
//             vide.
//   iOS 13+ : captures et enregistrements bloqués, et un flou recouvre l'app
//             dans le sélecteur d'applis (l'aperçu ne montre rien).
//
// La protection est posée une fois au démarrage, pour toute l'app. Le module
// natif n'existe que dans les versions de l'app construites après son ajout :
// sur une ancienne version, on ne fait rien plutôt que de planter.

type ScreenCaptureModule = {
  preventScreenCaptureAsync: (key?: string) => Promise<void>;
  enableAppSwitcherProtectionAsync?: (blurIntensity?: number) => Promise<void>;
};

let started = false;

export function protectScreen(): void {
  if (started || Platform.OS === 'web') return;
  started = true;
  let mod: ScreenCaptureModule | null = null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    mod = require('expo-screen-capture') as ScreenCaptureModule;
  } catch {
    return;
  }
  mod.preventScreenCaptureAsync('zola').catch(() => {});
  if (Platform.OS === 'ios') {
    mod.enableAppSwitcherProtectionAsync?.(1).catch(() => {});
  }
}
