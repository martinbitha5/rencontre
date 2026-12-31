import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useState,
} from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { isSavingData } from '@/utils/dataSaver';
import { prefetchPhotos } from '@/utils/preload';
import { haptic } from '@/utils/haptics';
import { onLight, radius } from '@/theme';
import type { FeedProfile } from '@/types';
import { ProfileCard } from './ProfileCard';

interface SwipeDeckProps {
  profiles: FeedProfile[];
  onSwipe: (profile: FeedProfile, liked: boolean) => void;
  onOpenProfile?: (profile: FeedProfile) => void;
  isFavorite?: (profile: FeedProfile) => boolean;
  onToggleFavorite?: (profile: FeedProfile) => void;
  // Carte plein écran : place prise en haut (barre d'état, en-tête) et en
  // bas (boutons, barre d'onglets), transmise aux cartes.
  topInset?: number;
  bottomInset?: number;
}

// Commandes exposées à l'écran : Like et Passer partent des boutons, et c'est
// le paquet qui joue l'envol de la carte.
export interface SwipeDeckHandle {
  swipeOut: (liked: boolean) => void;
}

// Le glissement horizontal fait défiler les photos du profil, comme un
// carrousel : la bande de photos suit le doigt et se cale sur la suivante ou
// la précédente au relâchement. Il ne décide jamais d'un like ou d'un non :
// ces décisions passent par les boutons. La flèche de la carte, et elle seule,
// ouvre le profil complet.
// Coins réservés aux boutons de la carte, en points : le toucher pour
// changer de photo les ignore.
const CORNER_W = 80;
const CORNER_TOP_H = 64;
const CORNER_BOTTOM_H = 76;
const PAGE_RATIO = 0.18; // part de la largeur à franchir pour changer de photo
const PAGE_VELOCITY = 450; // un geste vif change de photo même sur une courte course
const EDGE_RESIST = 0.3; // résistance au-delà de la première ou dernière photo
const STAMP_FROM = 0.06; // le tampon commence à paraître
const STAMP_FULL = 0.26; // le tampon est entièrement visible

// Pile de cartes : la suivante dépasse en bas de la carte du dessus, une
// troisième affleure derrière elle. Chaque rang est décrit par sa position de
// repos ; pendant l'envol de la carte du dessus, chaque carte glisse vers le
// rang au-dessus. Les valeurs d'arrivée du rang N sont exactement celles de
// repos du rang N-1 : à la fin de l'animation, la promotion des cartes se fait
// sans le moindre saut visible.
const STACK = {
  next: { translateY: 18, scale: 0.96, opacity: 1 },
  third: { translateY: 34, scale: 0.92, opacity: 0.6 },
};

export const SwipeDeck = forwardRef<SwipeDeckHandle, SwipeDeckProps>(function SwipeDeck(
  { profiles, onSwipe, onOpenProfile, isFavorite, onToggleFavorite, topInset = 0, bottomInset = 0 },
  ref,
) {
  const { width } = useWindowDimensions();
  const translateX = useSharedValue(0);
  // Position du carrousel de photos, en nombre de photos (0 = la première).
  // Elle suit le doigt en continu, l'index affiché se met à jour au calage.
  const photoPos = useSharedValue(0);
  const dragStart = useSharedValue(0);
  // Largeur réelle de la carte, mesurée : une page du carrousel.
  const [cardWidth, setCardWidth] = useState(width);
  const pageW = useSharedValue(width);
  const pageH = useSharedValue(0);
  // Vrai pendant l'envol d'une carte : ignore les commandes en rafale et fige
  // le geste. Shared value : lue depuis les worklets du geste (thread UI).
  const leaving = useSharedValue(false);
  // Décision en cours, posée par les boutons : 1 pour un Like, -1 pour un
  // Passer, 0 sinon. `pop` fait paraître le tampon et la teinte dès l'appui,
  // avec un rebond, sans attendre que la carte ait parcouru de la distance.
  const decision = useSharedValue(0);
  const pop = useSharedValue(0);
  const reduceMotion = useReducedMotion();

  const top = profiles[0];
  const next = profiles[1];
  const third = profiles[2];
  const photoCount = top?.photos?.length ?? 0;

  // Préchargement des cartes qui attendent leur tour, une fois que la grande
  // photo regardée est arrivée : elle passe avant tout le reste.
  //   - la carte suivante charge sa première grande photo (elle est montée
  //     derrière), prête quand la carte du dessus part ;
  //   - en Wi-Fi, s'y ajoutent sa deuxième photo et la première des deux
  //     cartes d'après ;
  //   - en économie de données, rien de plus : les autres cartes n'ont que
  //     leur miniature, et leurs photos se chargent quand on les regarde.
  const [readyFor, setReadyFor] = useState<string | null>(null);
  const topReady = !!top && (readyFor === top.user_id || photoCount === 0);
  useEffect(() => {
    if (!topReady || isSavingData()) return;
    prefetchPhotos(
      [
        next?.photos?.[0]?.path,
        next?.photos?.[1]?.path,
        ...profiles.slice(2, 4).map((p) => p.photos?.[0]?.path),
      ],
      'full',
    );
  }, [profiles, next, topReady]);

  // La photo affichée appartient au paquet, pas à la carte : c'est ici que le
  // geste est capté. Elle repart à la première dès que la carte du dessus
  // change.
  const [photoIndex, setPhotoIndex] = useState(0);
  useEffect(() => {
    setPhotoIndex(0);
    photoPos.set(0);
  }, [top?.user_id, photoPos]);

  const finishSwipe = useCallback(
    (liked: boolean) => {
      leaving.set(false);
      decision.set(0);
      pop.set(0);
      translateX.set(0);
      if (top) onSwipe(top, liked);
    },
    [top, onSwipe, translateX, leaving, decision, pop],
  );

  // Envol de la carte, lancé par les boutons, d'un seul geste continu : le
  // tampon et la teinte paraissent dès l'appui, avec un rebond, pendant que
  // la carte part en accélérant (à droite pour un Like, à gauche pour un
  // Passer). Pas de temps d'arrêt. Un Passer est un peu plus vif.
  // Avec « réduire les animations », la carte part simplement, tampon visible.
  const swipeOut = useCallback(
    (liked: boolean) => {
      if (!top || leaving.value) return;
      // Les boutons vibrent déjà de leur côté : pas de second retour ici.
      leaving.set(true);
      const dir = liked ? 1 : -1;
      const exit = dir * width * 1.4;
      const done = () => runOnJS(finishSwipe)(liked);
      decision.set(dir);
      if (reduceMotion) {
        pop.set(1);
        translateX.set(withTiming(exit, { duration: 200 }, done));
        return;
      }
      pop.set(withSpring(1, { damping: liked ? 9 : 14, stiffness: 340, mass: 0.7 }));
      translateX.set(withTiming(exit, {
        duration: liked ? 380 : 330,
        easing: Easing.bezier(0.45, 0, 0.75, 0.5),
      }, done));
    },
    [top, width, translateX, leaving, decision, pop, reduceMotion, finishSwipe],
  );

  useImperativeHandle(ref, () => ({ swipeOut }), [swipeOut]);

  // Calage terminé sur une photo : l'index affiché (repères, compteur) suit.
  const settlePhoto = useCallback((i: number) => {
    setPhotoIndex((prev) => {
      if (prev !== i) haptic.select();
      return i;
    });
  }, []);

  const pan = Gesture.Pan()
    // Le geste ne prend la main qu'au-delà de dix points à l'horizontale : en
    // deçà, l'appui reste un appui (il change de photo), et un geste vertical
    // laisse défiler l'écran.
    .activeOffsetX([-10, 10])
    .failOffsetY([-24, 24])
    .enabled(photoCount > 1)
    .onBegin(() => {
      dragStart.set(photoPos.value);
    })
    .onUpdate((e) => {
      if (leaving.value) return;
      const w = pageW.value || 1;
      let pos = dragStart.value - e.translationX / w;
      const last = photoCount - 1;
      // Au-delà des bords, la bande résiste : on sent qu'il n'y a plus rien.
      if (pos < 0) pos = pos * EDGE_RESIST;
      else if (pos > last) pos = last + (pos - last) * EDGE_RESIST;
      photoPos.set(pos);
    })
    .onEnd((e) => {
      if (leaving.value) return;
      const w = pageW.value || 1;
      const from = Math.round(dragStart.value);
      let target = from;
      if (e.translationX < -w * PAGE_RATIO || e.velocityX < -PAGE_VELOCITY) target = from + 1;
      else if (e.translationX > w * PAGE_RATIO || e.velocityX > PAGE_VELOCITY) target = from - 1;
      target = Math.max(0, Math.min(photoCount - 1, target));
      photoPos.set(withSpring(target, { damping: 26, stiffness: 260, mass: 0.8 }));
      runOnJS(settlePhoto)(target);
    });

  // Toucher la photo à gauche ou à droite change de photo (20/12/2026),
  // comme glisser. Le favori (en haut à droite) et la flèche du profil (en
  // bas à droite) gardent leurs appuis : ces deux coins sont exclus.
  const tap = Gesture.Tap()
    .maxDistance(12)
    .enabled(photoCount > 1)
    .onEnd((e, success) => {
      if (!success || leaving.value) return;
      const w = pageW.value || 1;
      const h = pageH.value;
      const rightCorner = e.x > w - CORNER_W;
      if (rightCorner && e.y < topInset + CORNER_TOP_H) return;
      if (rightCorner && h > 0 && e.y > h - bottomInset - CORNER_BOTTOM_H) return;
      const from = Math.round(photoPos.value);
      const target = Math.max(0, Math.min(photoCount - 1, from + (e.x < w / 2 ? -1 : 1)));
      if (target === from) return;
      photoPos.set(withSpring(target, { damping: 26, stiffness: 260, mass: 0.8 }));
      runOnJS(settlePhoto)(target);
    });
  const photoGesture = Gesture.Race(pan, tap);

  const topStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { rotate: `${interpolate(translateX.value, [-width, width], [-12, 12])}deg` },
    ],
  }));

  // Les tampons grandissent en même temps qu'ils apparaissent. Après un appui
  // sur un bouton, `pop` les montre tout de suite ; son rebond (valeur qui
  // dépasse 1 un instant) se lit dans l'échelle, l'opacité reste plafonnée.
  const likeStyle = useAnimatedStyle(() => {
    const p = decision.value === 1 ? pop.value : 0;
    const drag = interpolate(translateX.value, [width * STAMP_FROM, width * STAMP_FULL], [0, 1], Extrapolation.CLAMP);
    const t = Math.max(drag, p);
    return { opacity: Math.min(t, 1), transform: [{ rotate: '-14deg' }, { scale: 0.8 + t * 0.25 }] };
  });
  const nopeStyle = useAnimatedStyle(() => {
    const p = decision.value === -1 ? pop.value : 0;
    const drag = interpolate(translateX.value, [-width * STAMP_FULL, -width * STAMP_FROM], [1, 0], Extrapolation.CLAMP);
    const t = Math.max(drag, p);
    return { opacity: Math.min(t, 1), transform: [{ rotate: '14deg' }, { scale: 0.8 + t * 0.25 }] };
  });
  // Teinte de toute la carte : verte vers le like, rouge vers le non.
  const likeTint = useAnimatedStyle(() => {
    const p = decision.value === 1 ? Math.min(pop.value, 1) * 0.2 : 0;
    const drag = interpolate(translateX.value, [0, width * 0.5], [0, 0.2], Extrapolation.CLAMP);
    return { opacity: Math.max(drag, p) };
  });
  const nopeTint = useAnimatedStyle(() => {
    const p = decision.value === -1 ? Math.min(pop.value, 1) * 0.2 : 0;
    const drag = interpolate(translateX.value, [-width * 0.5, 0], [0.2, 0], Extrapolation.CLAMP);
    return { opacity: Math.max(drag, p) };
  });
  // Avancement de l'envol : 0 au repos, 1 quand la carte du dessus est sortie.
  // Chaque carte de la pile glisse d'un rang pendant ce trajet.
  const nextStyle = useAnimatedStyle(() => {
    const progress = Math.min(Math.abs(translateX.value) / (width * 0.6), 1);
    return {
      transform: [
        { translateY: interpolate(progress, [0, 1], [STACK.next.translateY, 0]) },
        { scale: interpolate(progress, [0, 1], [STACK.next.scale, 1]) },
      ],
      opacity: STACK.next.opacity,
    };
  });
  const thirdStyle = useAnimatedStyle(() => {
    const progress = Math.min(Math.abs(translateX.value) / (width * 0.6), 1);
    return {
      transform: [
        {
          translateY: interpolate(
            progress,
            [0, 1],
            [STACK.third.translateY, STACK.next.translateY],
          ),
        },
        { scale: interpolate(progress, [0, 1], [STACK.third.scale, STACK.next.scale]) },
      ],
      opacity: interpolate(progress, [0, 1], [STACK.third.opacity, STACK.next.opacity]),
    };
  });

  if (!top) return null;

  return (
    <View
      style={styles.container}
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        setCardWidth(w);
        pageW.set(w);
        pageH.set(e.nativeEvent.layout.height);
      }}
    >
      {third && (
        <Animated.View style={[styles.cardWrapper, thirdStyle]} pointerEvents="none">
          <ProfileCard profile={third} topInset={topInset} bottomInset={bottomInset} full={false} />
        </Animated.View>
      )}
      {next && (
        <Animated.View style={[styles.cardWrapper, nextStyle]} pointerEvents="none">
          <ProfileCard profile={next} topInset={topInset} bottomInset={bottomInset} full={topReady} />
        </Animated.View>
      )}
      <GestureDetector gesture={photoGesture}>
        <Animated.View style={[styles.cardWrapper, topStyle]}>
          <ProfileCard
            profile={top}
            photoIndex={photoIndex}
            onOpenDetail={onOpenProfile ? () => onOpenProfile(top) : undefined}
            favorite={isFavorite?.(top)}
            onToggleFavorite={onToggleFavorite ? () => onToggleFavorite(top) : undefined}
            photoPos={photoPos}
            pageWidth={cardWidth}
            topInset={topInset}
            bottomInset={bottomInset}
            onPhotoReady={() => setReadyFor(top.user_id)}
          />
          <Animated.View
            pointerEvents="none"
            style={[styles.tint, { backgroundColor: onLight.success }, likeTint]}
          />
          <Animated.View
            pointerEvents="none"
            style={[styles.tint, { backgroundColor: onLight.danger }, nopeTint]}
          />
          {/* Tampons posés sur une pastille blanche : couleurs fixes, les
              variantes claires du thème sombre s'y délavaient. */}
          <Animated.View style={[styles.stamp, styles.likeStamp, { top: topInset + 60 }, likeStyle]}>
            <Text style={[styles.stampText, { color: onLight.success }]}>{"J'AIME"}</Text>
          </Animated.View>
          <Animated.View style={[styles.stamp, styles.nopeStamp, { top: topInset + 60 }, nopeStyle]}>
            <Text style={[styles.stampText, { color: onLight.danger }]}>NON</Text>
          </Animated.View>
        </Animated.View>
      </GestureDetector>
    </View>
  );
});

const styles = StyleSheet.create({
  container: { flex: 1 },
  cardWrapper: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  stamp: {
    position: 'absolute',
    borderWidth: 4,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 4,
    // Pastille crème Velours plutôt que blanc pur : mêmes encres fixes.
    backgroundColor: 'rgba(255, 255, 255,.88)',
  },
  // La rotation des tampons est posée par leur style animé (avec l'échelle).
  likeStamp: { left: 20, borderColor: onLight.success },
  nopeStamp: { right: 20, borderColor: onLight.danger },
  tint: { ...StyleSheet.absoluteFill }, // carte plein écran, sans arrondi
  stampText: { fontSize: 26, fontWeight: '800', letterSpacing: 2 },
});
