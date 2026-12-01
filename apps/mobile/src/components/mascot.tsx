import { Image } from 'expo-image';
import React, { useEffect } from 'react';
import { View } from 'react-native';
import { useAuth } from '@/providers/auth';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

// Mascottes Zola en rendu 3D (01/12/2026), aux couleurs de la marque. Deux
// personnages, choisis selon le profil de la personne connectée :
//   - une licorne (crinière du rose pâle à l'orange, corne dorée) pour les
//     femmes, et par défaut tant que le profil n'est pas connu ;
//   - un bébé léopard, l'animal de la RDC, foulard rose Zola, pour les hommes.
// Chaque situation a sa pose, la même pour les deux personnages : téléphone
// (DMs), coeur (likes), loupe (vues, plus de profils), étoile (favoris),
// fusée (mise à jour), appareil photo (ajouter des photos), bouclier bleu
// (vérification).
//
// Images détourées (fond transparent), 600 px de côté : nettes jusqu'à
// 200 points à l'écran sur un téléphone 3x. Chaque personnage est généré à
// partir d'un rendu de référence commun, il reste identique d'une pose à
// l'autre. Le chargement de l'app, lui, reste l'empreinte qui se dessine.

export type MascotVariant =
  | 'dm'
  | 'likes'
  | 'views'
  | 'favorites'
  | 'update'
  | 'photos'
  | 'verify';
type Character = 'unicorn' | 'leopard';

const SOURCES: Record<Character, Record<MascotVariant, number>> = {
  unicorn: {
    dm: require('../../assets/images/mascot/unicorn-dm.png'),
    likes: require('../../assets/images/mascot/unicorn-likes.png'),
    views: require('../../assets/images/mascot/unicorn-views.png'),
    favorites: require('../../assets/images/mascot/unicorn-favorites.png'),
    update: require('../../assets/images/mascot/unicorn-update.png'),
    photos: require('../../assets/images/mascot/unicorn-photos.png'),
    verify: require('../../assets/images/mascot/unicorn-verify.png'),
  },
  leopard: {
    dm: require('../../assets/images/mascot/leopard-dm.png'),
    likes: require('../../assets/images/mascot/leopard-likes.png'),
    views: require('../../assets/images/mascot/leopard-views.png'),
    favorites: require('../../assets/images/mascot/leopard-favorites.png'),
    update: require('../../assets/images/mascot/leopard-update.png'),
    photos: require('../../assets/images/mascot/leopard-photos.png'),
    verify: require('../../assets/images/mascot/leopard-verify.png'),
  },
};

const NAMES: Record<Character, string> = { unicorn: 'La licorne Zola', leopard: 'Le léopard Zola' };
const ACTIONS: Record<MascotVariant, string> = {
  dm: 'regarde son téléphone',
  likes: 'serre un coeur',
  views: 'regarde à la loupe',
  favorites: 'tient une étoile',
  update: 'tient une fusée',
  photos: 'prend une photo',
  verify: 'tient un bouclier de vérification',
};

// Flottement lent : la mascotte respire au lieu d'être collée à l'écran.
// Coupé si le téléphone demande de réduire les animations.
const FLOAT_PX = 4;
const FLOAT_MS = 1800;

export function Mascot({
  variant,
  size = 190,
}: {
  variant: MascotVariant;
  size?: number;
}) {
  const { profile } = useAuth();
  const character: Character = profile?.gender === 'homme' ? 'leopard' : 'unicorn';
  const reduced = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    t.set(
      withRepeat(withTiming(1, { duration: FLOAT_MS, easing: Easing.inOut(Easing.sin) }), -1, true),
    );
  }, [reduced, t]);

  const floatStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -FLOAT_PX * t.get() }],
  }));
  // L'ombre au sol rétrécit quand la licorne s'élève : c'est elle qui donne
  // la sensation de volume.
  const shadowStyle = useAnimatedStyle(() => ({
    opacity: 0.16 - 0.05 * t.get(),
    transform: [{ scaleX: 1 - 0.08 * t.get() }],
  }));

  return (
    <View style={{ width: size, height: size }} accessible accessibilityLabel={`${NAMES[character]} ${ACTIONS[variant]}`}>
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            left: size * 0.22,
            right: size * 0.22,
            bottom: size * 0.03,
            height: size * 0.07,
            borderRadius: size,
            backgroundColor: '#101113',
          },
          shadowStyle,
        ]}
      />
      <Animated.View style={[{ width: size, height: size }, floatStyle]}>
        <Image
          source={SOURCES[character][variant]}
          style={{ width: size, height: size }}
          contentFit="contain"
          cachePolicy="memory"
          transition={0}
        />
      </Animated.View>
    </View>
  );
}
