import { useEffect, useState } from 'react';
import { addFavorite, getFavorites, removeFavorite } from '@/services/api';
import { showToast } from '@/components/TopToast';
import { haptic } from '@/utils/haptics';

// Favoris (étoile) partagés par Discussions et Notifications : la même
// liste privée que la page Favoris d'Activité (RPC get_favorites, 10 au
// plus). L'étoile bascule tout de suite à l'écran (optimiste) ; le serveur
// confirme ensuite, et l'étoile revient en arrière s'il refuse.

let ids = new Set<string>();
let loaded = false;
const listeners = new Set<(s: Set<string>) => void>();

function publish(next: Set<string>) {
  ids = next;
  for (const cb of listeners) cb(next);
}

export function refreshFavorites(): void {
  getFavorites()
    .then((list) => {
      loaded = true;
      publish(new Set(list.map((f) => f.user_id)));
    })
    .catch(() => {});
}

export async function toggleFavorite(userId: string): Promise<void> {
  haptic.select();
  const wasFav = ids.has(userId);
  const next = new Set(ids);
  if (wasFav) next.delete(userId);
  else next.add(userId);
  publish(next);
  const rollback = () => {
    const back = new Set(ids);
    if (wasFav) back.add(userId);
    else back.delete(userId);
    publish(back);
  };
  try {
    if (wasFav) {
      await removeFavorite(userId);
    } else {
      const res = await addFavorite(userId);
      if (res.status === 'limit_reached') {
        rollback();
        showToast({ tone: 'info', text: 'Tu as déjà 10 favoris. Retires-en un pour en ajouter.' });
      }
    }
  } catch {
    rollback();
    showToast({ tone: 'error', text: 'Favori non enregistré. Vérifie ta connexion.' });
  }
}

export function useFavoriteIds(): Set<string> {
  const [s, setS] = useState(ids);
  useEffect(() => {
    listeners.add(setS);
    if (!loaded) refreshFavorites();
    return () => {
      listeners.delete(setS);
    };
  }, []);
  return s;
}

// Mise à jour locale sans appel réseau : l'écran qui vient de modifier le
// favori par son propre chemin (retrait depuis la page Favoris, like ou DM
// qui libère la place) aligne les étoiles des autres écrans.
export function setFavoriteFlag(userId: string, fav: boolean): void {
  if (ids.has(userId) === fav) return;
  const next = new Set(ids);
  if (fav) next.add(userId);
  else next.delete(userId);
  publish(next);
}
