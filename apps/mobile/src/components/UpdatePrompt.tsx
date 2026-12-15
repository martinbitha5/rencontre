import { Mascot } from '@/components/mascot';
import { requireOptionalNativeModule } from 'expo';
import * as Application from 'expo-application';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef, useState } from 'react';
import { AppState, Linking, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { onIntroDone } from '@/utils/introState';
import { colors, flame } from '@/theme';

// Mise à jour OBLIGATOIRE, détectée automatiquement auprès du store : rien à
// saisir nulle part quand une nouvelle version est publiée.
//   - Android : Google Play (API « in-app updates » de Play Core) compare la
//     version installée à celle du store pour cet appareil ;
//   - iPhone  : l'App Store (iTunes Search API).
// Dès qu'une version plus récente existe, un écran plein aux couleurs de Zola
// recouvre toute l'app, connexion comprise : pas de « Plus tard », le bouton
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

const INK = '#101113';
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
      <View style={styles.screen}>
        <View style={styles.halo} />
        <View style={styles.halo2} />
        <View style={styles.content}>
          <Mascot variant="update" size={190} />
          <View style={styles.badge}>
            <Text style={styles.badgeText}>MISE À JOUR OBLIGATOIRE</Text>
          </View>
          <Text style={styles.title}>Une nouvelle version de Zola est là</Text>
          <Text style={styles.text}>
            Pour continuer à utiliser Zola, installe la dernière version. Elle apporte des
            corrections et des nouveautés, et ne prend qu’un instant.
          </Text>
          <Pressable
            onPress={() => void update()}
            disabled={starting}
            style={({ pressed }) => [styles.btnWrap, (pressed || starting) && { opacity: 0.85 }]}
            accessibilityRole="button"
          >
            <LinearGradient colors={flame} style={styles.btn} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
              <Text style={styles.btnText}>{starting ? 'Ouverture…' : 'Mettre à jour'}</Text>
            </LinearGradient>
          </Pressable>
          {versionLabel ? <Text style={styles.version}>Ta version : {versionLabel}</Text> : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: INK, overflow: 'hidden' },
  halo: {
    position: 'absolute',
    top: -120,
    right: -110,
    width: 360,
    height: 360,
    borderRadius: 180,
    backgroundColor: colors.primary,
    opacity: 0.35,
  },
  halo2: {
    position: 'absolute',
    bottom: -160,
    left: -140,
    width: 360,
    height: 360,
    borderRadius: 180,
    backgroundColor: '#ff6036',
    opacity: 0.18,
  },
  content: {
    flex: 1,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    gap: 16,
  },
  badge: {
    backgroundColor: 'rgba(253, 38, 122, 0.14)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  badgeText: { fontSize: 12, fontWeight: '800', letterSpacing: 1, color: colors.primary },
  title: {
    fontSize: 28,
    fontWeight: '900',
    color: '#ffffff',
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  text: {
    fontSize: 15.5,
    lineHeight: 22,
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.85)',
    textAlign: 'center',
  },
  btnWrap: { alignSelf: 'stretch', borderRadius: 999, overflow: 'hidden', marginTop: 10 },
  btn: { height: 56, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: 17, fontWeight: '800', color: '#ffffff' },
  version: { fontSize: 13, fontWeight: '700', color: 'rgba(255, 255, 255, 0.5)' },
});
