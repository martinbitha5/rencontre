import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from '@/hooks/useRouter';
import { getMyPhotos, photoUrl } from '@/services/api';
import { useAuth } from '@/providers/auth';
import { brandRose, noPhotoBg } from '@/theme';
import type { MyPhoto } from '@/types';
import { cacheGet, cacheSet } from '@/utils/cache';
import { haptic } from '@/utils/haptics';

// Écran « C'est un match ! » (18/12/2026), commun à Rencontres, Activité et
// Historique. Ma photo arrive par la gauche, celle de l'autre par la droite ;
// elles se chevauchent au centre, le cœur rose éclate à leur jonction, puis
// le texte et les boutons montent. Toujours sombre, quel que soit le thème :
// c'est un moment plein écran, comme l'intro. Le rose reste réservé au cœur.
//
// Appel : showMatch({...}) depuis n'importe quel écran, l'hôte est monté une
// seule fois dans RootLayout (même principe que showToast).

export type MatchInfo = {
  matchId: string;
  otherUserId: string;
  name: string;
  photoPath?: string | null;
  // Laisse le temps à une fiche profil (Modal) de se fermer avant d'ouvrir
  // celle-ci : iOS ignore une Modal présentée pendant qu'une autre se ferme.
  delayMs?: number;
};

let listener: ((m: MatchInfo) => void) | null = null;

export function showMatch(info: MatchInfo) {
  listener?.(info);
}

const NOIR = '#101113';
const CARD_W = 150;
const CARD_H = 200;
const HEART = 72;
const PARTICLES = 12;
const BURST_RADIUS = 110;

export function MatchCelebrationHost() {
  const { profile } = useAuth();
  const router = useRouter();
  const [match, setMatch] = useState<MatchInfo | null>(null);
  const [myPhoto, setMyPhoto] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    listener = (m) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setMatch(m), m.delayMs ?? 0);
    };
    return () => {
      listener = null;
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  // Ma photo principale : celle gardée sur le téléphone tout de suite, puis
  // la liste fraîche du serveur (elle a pu changer depuis).
  useEffect(() => {
    if (!profile?.user_id) return;
    let alive = true;
    const pick = (list: MyPhoto[] | null) => {
      if (!alive || !list) return;
      const first = [...list].sort((a, b) => a.position - b.position)[0];
      setMyPhoto(first?.storage_path ?? null);
    };
    cacheGet<MyPhoto[]>('my-photos').then(pick);
    if (match) {
      getMyPhotos()
        .then((fresh) => {
          cacheSet('my-photos', fresh);
          pick(fresh);
        })
        .catch(() => {});
    }
    return () => {
      alive = false;
    };
  }, [profile?.user_id, match]);

  const close = () => setMatch(null);

  const openChat = () => {
    if (!match) return;
    const m = match;
    router.openFromModal(
      {
        pathname: '/chat/[matchId]',
        params: {
          matchId: m.matchId,
          name: m.name,
          otherUserId: m.otherUserId,
          photoPath: m.photoPath ?? '',
        },
      },
      close,
    );
  };

  return (
    <Modal
      visible={match !== null}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={close}
    >
      {match && (
        <Celebration
          // Une nouvelle animation à chaque match, même enchaîné.
          key={match.matchId}
          match={match}
          myName={profile?.display_name ?? ''}
          myPhoto={myPhoto}
          onMessage={openChat}
          onClose={close}
        />
      )}
    </Modal>
  );
}

function Celebration({
  match,
  myName,
  myPhoto,
  onMessage,
  onClose,
}: {
  match: MatchInfo;
  myName: string;
  myPhoto: string | null;
  onMessage: () => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();

  const cards = useSharedValue(reduce ? 1 : 0);
  const heart = useSharedValue(reduce ? 1 : 0);
  const burst = useSharedValue(reduce ? 1 : 0);
  const text = useSharedValue(reduce ? 1 : 0);
  const buttons = useSharedValue(reduce ? 1 : 0);
  const beat = useSharedValue(1);

  useEffect(() => {
    haptic.success();
    if (reduce) return;
    const spring = { damping: 13, stiffness: 120, mass: 0.9 };
    cards.set(withDelay(150, withSpring(1, spring)));
    heart.set(withDelay(750, withSpring(1, { damping: 9, stiffness: 180 })));
    burst.set(withDelay(800, withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) })));
    text.set(withDelay(1050, withTiming(1, { duration: 500, easing: Easing.out(Easing.cubic) })));
    buttons.set(withDelay(1350, withTiming(1, { duration: 450, easing: Easing.out(Easing.cubic) })));
    beat.set(
      withDelay(
        1500,
        withRepeat(
          withSequence(
            withTiming(1.14, { duration: 160 }),
            withTiming(1, { duration: 160 }),
            withTiming(1.08, { duration: 160 }),
            withTiming(1, { duration: 720 }),
          ),
          -1,
        ),
      ),
    );
  }, [reduce, cards, heart, burst, text, buttons, beat]);

  const leftStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: (1 - cards.get()) * -320 },
      { rotate: `${-30 + cards.get() * 21}deg` },
    ],
  }));
  const rightStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: (1 - cards.get()) * 320 },
      { translateY: cards.get() * 18 },
      { rotate: `${30 - cards.get() * 21}deg` },
    ],
  }));
  const heartStyle = useAnimatedStyle(() => ({
    transform: [{ scale: heart.get() * beat.get() }],
  }));
  const ringStyle = useAnimatedStyle(() => ({
    opacity: burst.get() > 0 && burst.get() < 1 ? 0.9 * (1 - burst.get()) : 0,
    transform: [{ scale: 0.6 + burst.get() * 2.6 }],
  }));
  const textStyle = useAnimatedStyle(() => ({
    opacity: text.get(),
    transform: [{ translateY: (1 - text.get()) * 18 }],
  }));
  const buttonsStyle = useAnimatedStyle(() => ({
    opacity: buttons.get(),
    transform: [{ translateY: (1 - buttons.get()) * 24 }],
  }));

  const subtitle = myName
    ? `${myName} et ${match.name}, vous vous plaisez mutuellement.`
    : `${match.name} et toi, vous vous plaisez mutuellement.`;

  return (
    <View style={styles.root}>
      {match.photoPath ? (
        <Image
          source={{ uri: photoUrl(match.photoPath, 'thumb') }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          blurRadius={40}
        />
      ) : null}
      <View style={[StyleSheet.absoluteFill, styles.veil]} />

      <Pressable
        onPress={onClose}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel="Fermer"
        style={[styles.close, { top: insets.top + 12 }]}
      >
        <Ionicons name="close" size={26} color="rgba(255,255,255,0.8)" />
      </Pressable>

      <View style={styles.middle}>
        <View style={styles.stage}>
          <Animated.View style={[styles.card, styles.cardLeft, leftStyle]}>
            <CardPhoto path={myPhoto} initial={myName} />
          </Animated.View>
          <Animated.View style={[styles.card, styles.cardRight, rightStyle]}>
            <CardPhoto path={match.photoPath ?? null} initial={match.name} />
          </Animated.View>

          <Animated.View pointerEvents="none" style={[styles.ring, ringStyle]} />
          {Array.from({ length: PARTICLES }, (_, i) => (
            <Particle key={i} index={i} progress={burst} />
          ))}
          <Animated.View style={[styles.heart, heartStyle]}>
            <Ionicons name="heart" size={34} color="#ffffff" />
          </Animated.View>
        </View>

        <Animated.View style={[styles.textBlock, textStyle]}>
          <Text style={styles.kicker}>NOUVEAU MATCH</Text>
          <Text style={styles.title} accessibilityRole="header">
            {"C'est un match !"}
          </Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
        </Animated.View>
      </View>

      <Animated.View style={[styles.buttons, { paddingBottom: insets.bottom + 24 }, buttonsStyle]}>
        <Pressable
          onPress={onMessage}
          accessibilityRole="button"
          style={({ pressed }) => [styles.btn, styles.btnWhite, pressed && styles.pressed]}
        >
          <Text style={styles.btnWhiteText}>Envoyer un message</Text>
        </Pressable>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          style={({ pressed }) => [styles.btn, styles.btnOutline, pressed && styles.pressed]}
        >
          <Text style={styles.btnOutlineText}>Continuer à découvrir</Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

function CardPhoto({ path, initial }: { path: string | null; initial: string }) {
  if (!path) {
    return (
      <View style={[StyleSheet.absoluteFill, styles.noPhoto]}>
        <Text style={styles.noPhotoText}>{initial.trim().charAt(0).toUpperCase() || '?'}</Text>
      </View>
    );
  }
  return (
    <Image
      source={{ uri: photoUrl(path) }}
      placeholder={{ uri: photoUrl(path, 'thumb') }}
      style={StyleSheet.absoluteFill}
      contentFit="cover"
      transition={150}
    />
  );
}

// Petites billes blanches et roses projetées en cercle depuis le cœur.
function Particle({ index, progress }: { index: number; progress: SharedValue<number> }) {
  const angle = (index / PARTICLES) * Math.PI * 2;
  const dx = Math.cos(angle) * BURST_RADIUS;
  const dy = Math.sin(angle) * BURST_RADIUS;
  const style = useAnimatedStyle(() => {
    const p = progress.get();
    return {
      opacity: p > 0 && p < 1 ? 1 - p : 0,
      transform: [{ translateX: dx * p }, { translateY: dy * p }, { scale: 1 - p * 0.7 }],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.particle, { backgroundColor: index % 2 ? brandRose : '#ffffff' }, style]}
    />
  );
}

const STAGE_H = CARD_H + 40;
const CENTER_Y = CARD_H * 0.62;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: NOIR, overflow: 'hidden' },
  veil: { backgroundColor: 'rgba(16,17,19,0.72)' },
  close: { position: 'absolute', right: 16, zIndex: 2, padding: 4 },
  middle: { flex: 1, justifyContent: 'center' },
  stage: { height: STAGE_H, alignSelf: 'stretch' },
  card: {
    position: 'absolute',
    top: 0,
    width: CARD_W,
    height: CARD_H,
    borderRadius: 20,
    borderWidth: 4,
    borderColor: '#ffffff',
    overflow: 'hidden',
    backgroundColor: noPhotoBg,
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 14 },
    elevation: 12,
  },
  cardLeft: { left: '50%', marginLeft: -CARD_W + 12 },
  cardRight: { left: '50%', marginLeft: -12 },
  noPhoto: { alignItems: 'center', justifyContent: 'center', backgroundColor: noPhotoBg },
  noPhotoText: { color: '#ffffff', fontSize: 56, fontWeight: '800' },
  heart: {
    position: 'absolute',
    left: '50%',
    top: CENTER_Y - HEART / 2,
    marginLeft: -HEART / 2,
    width: HEART,
    height: HEART,
    borderRadius: HEART / 2,
    backgroundColor: brandRose,
    borderWidth: 4,
    borderColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 14,
  },
  ring: {
    position: 'absolute',
    left: '50%',
    top: CENTER_Y - HEART / 2,
    marginLeft: -HEART / 2,
    width: HEART,
    height: HEART,
    borderRadius: HEART / 2,
    borderWidth: 3,
    borderColor: brandRose,
    elevation: 13,
  },
  particle: {
    position: 'absolute',
    left: '50%',
    top: CENTER_Y - 5,
    marginLeft: -5,
    width: 10,
    height: 10,
    borderRadius: 5,
    elevation: 13,
  },
  textBlock: { marginTop: 36, paddingHorizontal: 28, alignItems: 'center' },
  kicker: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 3,
    marginBottom: 10,
  },
  title: {
    color: '#ffffff',
    fontSize: 38,
    fontWeight: '900',
    letterSpacing: -1,
    textAlign: 'center',
  },
  subtitle: {
    marginTop: 12,
    color: 'rgba(255,255,255,0.75)',
    fontSize: 16,
    lineHeight: 22,
    textAlign: 'center',
  },
  buttons: { paddingHorizontal: 24, gap: 12 },
  btn: { height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  btnWhite: { backgroundColor: '#ffffff' },
  btnWhiteText: { color: NOIR, fontSize: 16, fontWeight: '800' },
  btnOutline: { borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.45)' },
  btnOutlineText: { color: '#ffffff', fontSize: 16, fontWeight: '800' },
  pressed: { opacity: 0.85 },
});
