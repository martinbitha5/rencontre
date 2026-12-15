import { requireOptionalNativeModule } from 'expo';
import * as Application from 'expo-application';
import React, { useEffect, useRef, useState } from 'react';
import { AppState, Image, Linking, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { onIntroDone } from '@/utils/introState';
import { colors, isDark } from '@/theme';

// Mise à jour OBLIGATOIRE, détectée automatiquement auprès du store : rien à
// saisir nulle part quand une nouvelle version est publiée.
//   - Android : Google Play (API « in-app updates » de Play Core) compare la
//     version installée à celle du store pour cet appareil ;
//   - iPhone  : l'App Store (iTunes Search API).
// Dès qu'une version plus récente existe, un écran plein et sobre (icône,
// titre, une phrase, un bouton ; clair ou sombre selon le thème) recouvre
// toute l'app, connexion comprise : pas de « Plus tard », le bouton
// retour d'Android ne le ferme pas. « Mettre à jour » lance la mise à jour
// immédiate de Google Play (l'app redémarre toute seule à la fin) ou la fiche
// App Store. Si la personne annule l'écran de Google, le nôtre reste.
//
// Vérifié après l'intro, puis à chaque retour de l'app au premier plan.
// Store injoignable (pas de réseau, app installée hors store) : l'app s'ouvre
// normalement, personne n'est bloqué par une panne. Rien en développement ni
// sur le web : Expo Go n'est pas installé depuis un store.

// Le module natif n'existe que dans un build EAS (pas dans Expo Go, ni dans un
// build plus ancien que son ajout). On ne charge donc la bibliothèque que si
// son module natif est présent : sinon l'import seul fait planter l'app au
// démarrage (« Cannot find native module 'ExpoInAppUpdates' »).
type InAppUpdates = typeof import('expo-in-app-updates');
const inAppUpdates: InAppUpdates | null = requireOptionalNativeModule('ExpoInAppUpdates')
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('expo-in-app-updates') as InAppUpdates)
  : null;

const ICON = require('../../assets/images/icon.png');

// Clair ou sombre selon le thème de l'app (celui du téléphone par défaut).
const palette = isDark
  ? { bg: '#000000', title: '#ffffff', text: '#a1a1aa', btn: '#ffffff', btnText: '#000000', muted: '#71717a' }
  : { bg: '#ffffff', title: '#111111', text: '#6b6b72', btn: colors.primary, btnText: '#ffffff', muted: '#9a9aa2' };
const ANDROID_PACKAGE = 'com.zolardc.app';

async function openStorePage() {
  if (Platform.OS !== 'android') return;
  try {
    await Linking.openURL(`market://details?id=${ANDROID_PACKAGE}`);
  } catch {
    await Linking.openURL(`https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}`).catch(() => {});
  }
}

export function UpdatePrompt() {
  const [visible, setVisible] = useState(false);
  const [starting, setStarting] = useState(false);
  const immediateAllowed = useRef(true);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (__DEV__ || Platform.OS === 'web' || !inAppUpdates) return;
    const updates = inAppUpdates;

    const check = async () => {
      try {
        const info = await updates.checkForUpdate();
        if (info.updateInProgress && Platform.OS === 'android') {
          // Mise à jour déjà lancée puis app quittée : Google demande de
          // reprendre l'écran de mise à jour au retour.
          setVisible(true);
          void updates.startUpdate(true).catch(() => {});
          return;
        }
        if (!info.updateAvailable) return;
        immediateAllowed.current = info.immediateAllowed !== false;
        setVisible(true);
      } catch {
        // Store injoignable : on réessaiera au prochain retour dans l'app.
        // Un écran déjà affiché reste affiché.
      }
    };

    const stop = onIntroDone(() => {
      void check();
    });
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check();
    });
    return () => {
      stop();
      sub.remove();
    };
  }, []);

  if (!visible) return null;

  const update = async () => {
    setStarting(true);
    try {
      // Android : mise à jour immédiate (écran Google Play, redémarrage
      // automatique). iPhone : fiche App Store par-dessus l'app. L'écran
      // reste affiché derrière : annuler chez Google ramène ici.
      const started = inAppUpdates
        ? await inAppUpdates.startUpdate(
            Platform.OS === 'android' ? immediateAllowed.current : undefined,
          )
        : false;
      if (!started) await openStorePage();
    } catch {
      await openStorePage();
    } finally {
      setStarting(false);
    }
  };

  const version = [Application.nativeApplicationVersion, Application.nativeBuildVersion]
    .filter(Boolean)
    .join(' (');
  const versionLabel = Application.nativeBuildVersion ? `${version})` : version;

  return (
    <Modal
      visible
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      // Bouton retour d'Android : sans effet, l'écran ne se ferme pas.
      onRequestClose={() => {}}
    >
      <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom + 22 }]}>
        <View style={styles.content}>
          <Image source={ICON} style={styles.icon} accessibilityIgnoresInvertColors />
          <Text style={styles.title} accessibilityRole="header">
            Mise à jour nécessaire
          </Text>
          <Text style={styles.text}>
            Cette version de Zola n’est plus prise en charge. Installe la dernière version pour
            continuer.
          </Text>
        </View>
        <Pressable
          onPress={() => void update()}
          disabled={starting}
          style={({ pressed }) => [styles.btn, (pressed || starting) && { opacity: 0.8 }]}
          accessibilityRole="button"
        >
          <Text style={styles.btnText}>{starting ? 'Ouverture…' : 'Mettre à jour'}</Text>
        </Pressable>
        {versionLabel ? <Text style={styles.version}>Version {versionLabel}</Text> : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.bg, paddingHorizontal: 24 },
  content: {
    flex: 1,
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  icon: { width: 72, height: 72, borderRadius: 16 },
  title: {
    marginTop: 28,
    fontSize: 22,
    fontWeight: '700',
    color: palette.title,
    textAlign: 'center',
    letterSpacing: -0.2,
  },
  text: { marginTop: 10, fontSize: 15, lineHeight: 22, color: palette.text, textAlign: 'center' },
  btn: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    height: 50,
    borderRadius: 12,
    backgroundColor: palette.btn,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { fontSize: 16, fontWeight: '600', color: palette.btnText },
  version: { marginTop: 14, fontSize: 12.5, color: palette.muted, textAlign: 'center' },
});
