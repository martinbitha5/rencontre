import { useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';

// Pour les appuis qui attendent le réseau avant d'ouvrir quelque chose (une
// fiche de profil, par exemple). Sans garde, deux appuis rapides ouvraient
// les deux fiches l'une après l'autre, et une réponse arrivée après un Retour
// ouvrait une fiche sur un écran que l'utilisateur avait déjà quitté.
//
//   const beginTap = useLatestTap();
//   const isCurrent = beginTap();
//   const data = await fetch();
//   if (!isCurrent()) return;   // un autre appui, ou l'écran a été quitté
export function useLatestTap() {
  const seq = useRef(0);
  // Quitter l'écran (Retour, autre onglet) périme tout appui en attente.
  useFocusEffect(
    useCallback(
      () => () => {
        seq.current += 1;
      },
      [],
    ),
  );
  return useCallback(() => {
    const id = ++seq.current;
    return () => id === seq.current;
  }, []);
}
