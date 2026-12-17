import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, type StyleProp, type ImageStyle } from 'react-native';
import { Image } from 'expo-image';
import { Photo } from '@/components/Photo';
import { photoUrl } from '@/services/api';
import type { Liker } from '@/types';

// Photo de la bulle « Likes » : elle passe d'une personne qui m'a liké à la
// suivante, en fondu, toutes les 2,5 s. Une seule photo figée laissait croire
// qu'il n'y avait qu'une personne derrière le compteur. Les cinq likes les
// plus récents suffisent : au-delà, la page Likes prend le relais.
//
// Le défilement s'arrête quand l'écran n'est pas affiché, et quand le
// téléphone demande de réduire les animations (la première photo reste).
const MAX = 5;
const STEP_MS = 2500;

export function LikersCarousel({ likers, style }: { likers: Liker[]; style: StyleProp<ImageStyle> }) {
  const paths = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const l of likers) {
      const p = l.photos?.[0]?.path;
      if (p && !seen.has(p)) {
        seen.add(p);
        out.push(p);
      }
      if (out.length === MAX) break;
    }
    return out;
  }, [likers]);

  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  const [reduceMotion, setReduceMotion] = useState(false);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => sub.remove();
  }, []);

  // Les photos suivantes sont chargées d'avance : le fondu ne montre jamais
  // un rond vide.
  useEffect(() => {
    if (paths.length > 1) Image.prefetch(paths.slice(1).map((p) => photoUrl(p, 'thumb'))).catch(() => {});
  }, [paths]);

  useEffect(() => {
    if (paths.length < 2 || !focused || reduceMotion) return;
    const id = setInterval(() => setIndex((i) => (i + 1) % paths.length), STEP_MS);
    return () => clearInterval(id);
  }, [paths, focused, reduceMotion]);

  // Modulo : si la liste raccourcit, l'index reste dans les bornes.
  const path = paths[index % Math.max(paths.length, 1)];
  if (!path) return null;
  return (
    <Photo
      path={path}
      style={style}
      contentFit="cover"
      transition={{ duration: 600, effect: 'cross-dissolve' }}
    />
  );
}
