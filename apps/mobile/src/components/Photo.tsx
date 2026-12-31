import { Image, type ImageProps } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { photoUrl } from '@/services/api';

// Photo de profil, en miniature ou en grand.
//
// Une vignette ronde de 40 pixels n'a pas besoin de la photo en grand : la
// miniature (400 pixels, une vingtaine de Ko) est environ dix fois plus
// légère. Chaque photo envoyée depuis l'app a sa miniature à côté d'elle
// (services/api, uploadPhoto). Les photos plus anciennes n'en ont pas
// encore : si la miniature manque, on bascule sur la photo en grand, sans
// trou à l'écran. Le propriétaire la crée au passage la prochaine fois
// qu'il ouvre l'app (ensureMyThumbs).
type Props = Omit<ImageProps, 'source'> & {
  path: string;
  variant?: 'thumb' | 'full';
};

// Photos dont la miniature n'existe pas (photos d'avant les miniatures). On
// s'en souvient pour toute la session : la fois suivante, la photo est
// demandée directement, sans attendre l'échec de la miniature. Avant, chaque
// affichage refaisait l'aller-retour et l'image arrivait en retard.
const missingThumbs = new Set<string>();

export function Photo({ path, variant = 'thumb', onError, ...rest }: Props) {
  const [failedFor, setFailedFor] = useState<string | null>(null);
  const useThumb = variant === 'thumb' && failedFor !== path && !missingThumbs.has(path);
  return (
    <Image
      cachePolicy="memory-disk"
      {...rest}
      source={{ uri: photoUrl(path, useThumb ? 'thumb' : 'full') }}
      onError={(e) => {
        if (useThumb) {
          missingThumbs.add(path);
          setFailedFor(path);
        }
        else onError?.(e);
      }}
    />
  );
}

// Grande photo avec son aperçu (31/12/2026) : la miniature s'affiche tout de
// suite, la photo en pleine qualité se pose dessus dès qu'elle est là. Une
// photo déjà en cache s'affiche directement, sans fondu.
//
// Deux images superposées plutôt que `placeholder` d'expo-image : sur iPhone,
// celui-ci ignore `contentPosition` et la photo sauterait à l'arrivée.
export function FullPhoto({
  path,
  style,
  contentPosition = 'center',
  full = true,
  priority = 'high',
  onReady,
}: {
  path: string;
  style?: StyleProp<ViewStyle>;
  contentPosition?: ImageProps['contentPosition'];
  // Faux : seulement l'aperçu, la grande photo n'est pas encore demandée.
  full?: boolean;
  priority?: ImageProps['priority'];
  // La grande photo est là, ou a échoué : les suivantes peuvent partir.
  onReady?: () => void;
}) {
  return (
    <View style={[styles.box, style]}>
      <Photo
        key={`t-${path}`}
        path={path}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        contentPosition={contentPosition}
      />
      {full && (
        <Image
          key={path}
          source={{ uri: photoUrl(path) }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          contentPosition={contentPosition}
          cachePolicy="memory-disk"
          priority={priority}
          transition={{ duration: 150, skipOnCacheHit: 'all' }}
          onLoad={onReady}
          onError={onReady}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({ box: { overflow: 'hidden' } });
