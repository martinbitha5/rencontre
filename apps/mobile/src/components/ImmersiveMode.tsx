import { requireOptionalNativeModule } from 'expo';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// Mode immersif (Android) : la barre de navigation à boutons (retour, accueil,
// récents) est cachée dans toute l'app. Un glissement depuis le bas de l'écran
// la fait revenir quelques secondes, par-dessus le contenu. La barre d'état
// (heure, batterie) reste visible. Les Modal suivent d'elles-mêmes : React
// Native et expo-navigation-bar y recopient l'état de la fenêtre principale.
//
// Téléphones en navigation par gestes : on n'y touche pas. Leur barre n'est
// qu'un trait posé sur le contenu, et la cacher obligerait à faire le geste
// « retour » deux fois (le premier ne ferait que rappeler la barre).
//
// Les deux se distinguent par la hauteur : 48 dp environ pour les boutons,
// 24 dp au plus pour les gestes.
const BUTTON_BAR_MIN_HEIGHT = 36;

// Module natif d'expo-navigation-bar, absent des builds antérieurs à son ajout :
// importer la bibliothèque les ferait planter au démarrage.
const navigationBar =
  Platform.OS === 'android'
    ? requireOptionalNativeModule<{ setHidden(hidden: boolean): Promise<void> }>('ExpoNavigationBar')
    : null;

export function ImmersiveMode() {
  // Une fois la barre cachée, cette hauteur tombe à 0. Si le système la fait
  // réapparaître pour de bon, elle remonte et la barre est cachée de nouveau.
  const hasButtonBar = useSafeAreaInsets().bottom >= BUTTON_BAR_MIN_HEIGHT;

  useEffect(() => {
    if (hasButtonBar) navigationBar?.setHidden(true).catch(() => {});
  }, [hasButtonBar]);

  return null;
}
