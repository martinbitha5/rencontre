import AsyncStorage from '@react-native-async-storage/async-storage';
import { Mascot } from '@/components/mascot';
import { LinearGradient } from 'expo-linear-gradient';
import { usePathname } from 'expo-router';
import { useRouter } from '@/hooks/useRouter';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '@/providers/auth';
import { getMyPhotos, getMyVerification } from '@/services/api';
import { onIntroDone } from '@/utils/introState';
import { colors, flame } from '@/theme';

// Rappels pour un profil complet, à l'écran, par-dessus ce que fait le membre.
//   - Photos : moins de 3 photos, on demande d'en ajouter. Prioritaire.
//   - Vérification : profil non vérifié et aucune demande en cours.
// Chaque rappel propose d'agir tout de suite ou « Plus tard », qui le referme
// sans rien bloquer.
//
// Le rythme : souvent, sans harceler.
//   - vérifié au lancement (après l'intro) et à chaque retour de l'app au
//     premier plan, avec un court délai pour ne pas surgir pendant le
//     chargement ni sur la fenêtre de mise à jour ;
//   - un même rappel revient au plus toutes les 3 heures ;
//   - deux rappels, quels qu'ils soient, sont espacés d'au moins 45 minutes ;
//   - jamais pendant que le membre est justement en train de modifier son
//     profil ou de se faire vérifier.
// Les horodatages sont gardés par compte dans AsyncStorage.

export const RECOMMENDED_PHOTOS = 3;
const SAME_NUDGE_MS = 3 * 60 * 60 * 1000;
const ANY_NUDGE_MS = 45 * 60 * 1000;
const CHECK_DELAY_MS = 8000;

type Kind = 'photos' | 'verify';

const INK = '#101113';

// Écrans où un rappel serait hors de propos.
const QUIET_PATHS = ['/profile/edit', '/verify-profile', '/onboarding', '/app-lock', '/chat'];

function keyFor(uid: string, kind: Kind | 'any') {
  return `nudge:${kind}:${uid}`;
}

async function readTime(key: string): Promise<number> {
  const v = await AsyncStorage.getItem(key).catch(() => null);
  const n = v ? Number(v) : 0;
  return Number.isFinite(n) ? n : 0;
}

export function ProfileNudge() {
  const router = useRouter();
  const pathname = usePathname();
  const { session, profile } = useAuth();
  const uid = session?.user.id ?? null;
  const [nudge, setNudge] = useState<{ kind: Kind; missing: number } | null>(null);

  // Lus dans les rappels asynchrones sans relancer les effets.
  const pathRef = useRef(pathname);
  pathRef.current = pathname;
  const verifiedRef = useRef(!!profile?.is_verified);
  verifiedRef.current = !!profile?.is_verified;
  const showingRef = useRef(false);
  showingRef.current = nudge !== null;

  const check = useCallback(async () => {
    if (!uid || showingRef.current) return;
    if (QUIET_PATHS.some((p) => pathRef.current.startsWith(p))) return;

    const now = Date.now();
    if (now - (await readTime(keyFor(uid, 'any'))) < ANY_NUDGE_MS) return;

    let pick: { kind: Kind; missing: number } | null = null;

    if (now - (await readTime(keyFor(uid, 'photos'))) >= SAME_NUDGE_MS) {
      try {
        const photos = await getMyPhotos();
        if (photos.length < RECOMMENDED_PHOTOS) {
          pick = { kind: 'photos', missing: RECOMMENDED_PHOTOS - photos.length };
        }
      } catch {
        // Hors ligne : on réessaiera au prochain retour au premier plan.
      }
    }

    if (
      !pick &&
      !verifiedRef.current &&
      now - (await readTime(keyFor(uid, 'verify'))) >= SAME_NUDGE_MS
    ) {
      try {
        const v = await getMyVerification();
        if (!v.is_verified && v.status !== 'pending') pick = { kind: 'verify', missing: 0 };
      } catch {
        // idem
      }
    }

    if (!pick) return;
    // Le membre a pu ouvrir un écran calme pendant les requêtes.
    if (QUIET_PATHS.some((p) => pathRef.current.startsWith(p))) return;

    const stamp = String(Date.now());
    await AsyncStorage.multiSet([
      [keyFor(uid, pick.kind), stamp],
      [keyFor(uid, 'any'), stamp],
    ]).catch(() => {});
    setNudge(pick);
  }, [uid]);

  useEffect(() => {
    if (!uid) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void check(), CHECK_DELAY_MS);
    };
    const stop = onIntroDone(schedule);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') schedule();
      else if (timer) clearTimeout(timer);
    });
    return () => {
      stop();
      sub.remove();
      if (timer) clearTimeout(timer);
    };
  }, [uid, check]);

  if (!nudge) return null;

  const later = () => setNudge(null);
  const act = () => {
    const kind = nudge.kind;
    setNudge(null);
    router.push(kind === 'photos' ? '/(tabs)/profile/edit' : '/verify-profile');
  };

  const isPhotos = nudge.kind === 'photos';
  const title = isPhotos ? 'Ajoute des photos' : 'Fais vérifier ton profil';
  const text = isPhotos
    ? `Ton profil n’a pas encore assez de photos. Il ne sera donc pas recommandé aux autres membres. Ajoute au moins ${nudge.missing} nouvelle${nudge.missing > 1 ? 's' : ''} photo${nudge.missing > 1 ? 's' : ''}, en respectant nos CGU. On recommande ${RECOMMENDED_PHOTOS} photos.`
    : 'Un profil vérifié inspire confiance et reçoit plus de réponses. Ça prend une minute, avec un simple selfie.';
  const cta = isPhotos ? 'Ajouter maintenant' : 'Vérifier maintenant';

  return (
    <Modal visible transparent animationType="fade" onRequestClose={later}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.halo} />
          <View style={styles.mascot}>
            <Mascot variant={isPhotos ? 'photos' : 'verify'} size={130} />
          </View>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.text}>{text}</Text>
          <Pressable onPress={later} style={styles.later} accessibilityRole="button">
            <Text style={styles.laterText}>Plus tard</Text>
          </Pressable>
          <Pressable
            onPress={act}
            style={({ pressed }) => [styles.btnWrap, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
          >
            <LinearGradient colors={flame} style={styles.btn} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
              <Text style={styles.btnText}>{cta}</Text>
            </LinearGradient>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  sheet: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 28,
    backgroundColor: INK,
    paddingHorizontal: 22,
    paddingTop: 28,
    paddingBottom: 20,
    gap: 14,
    overflow: 'hidden',
  },
  halo: {
    position: 'absolute',
    top: -90,
    right: -70,
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: colors.primary,
    opacity: 0.35,
  },
  // Mascotte 3D en tête de l'alerte, à la place de l'ancienne pastille.
  mascot: { alignSelf: 'center', marginTop: -8 },
  icon: {
    alignSelf: 'center',
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 24,
    fontWeight: '900',
    color: '#ffffff',
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  text: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.85)',
    textAlign: 'center',
  },
  later: {
    height: 50,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  laterText: { fontSize: 16, fontWeight: '700', color: '#ffffff' },
  btnWrap: { borderRadius: 999, overflow: 'hidden' },
  btn: { height: 52, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: 16, fontWeight: '800', color: '#ffffff' },
});
