import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { useAuth } from '@/providers/auth';
import { getStorePrices } from '@/services/revenuecat';

// Prix réels du store (App Store, Google Play), dans la devise du téléphone.
// null tant qu'ils chargent ; un produit absent de l'objet est indisponible.
export function useStorePrices(): Record<string, string> | null {
  const { session } = useAuth();
  const userId = session?.user.id;
  const native = Platform.OS === 'ios' || Platform.OS === 'android';
  const [prices, setPrices] = useState<Record<string, string> | null>(null);

  useEffect(() => {
    if (!native || !userId) return;
    let active = true;
    getStorePrices(userId).then((p) => {
      if (active) setPrices(p);
    });
    return () => {
      active = false;
    };
  }, [native, userId]);

  return native ? prices : {};
}

// Libellé d'un prix du store pour une carte : en chargement, connu ou absent.
export function storePriceLabel(prices: Record<string, string> | null, id: string): string {
  if (prices === null) return '…';
  return prices[id] ?? 'Indisponible';
}
