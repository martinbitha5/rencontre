import { useSegments } from 'expo-router';
import { useEffect, useRef } from 'react';
import { useAuth } from '@/providers/auth';
import { identifyUser, resetAnalytics, trackScreen } from '@/services/analytics';
import { getCityCountry } from '@/services/api';

// Branche la mesure d'audience (services/analytics) sur la navigation et la
// session, sans rien afficher :
// - un événement d'écran à chaque changement de route, sous le nom du modèle
//   de route (jamais l'identifiant d'une conversation ou d'un profil) ;
// - l'identification du compte une fois l'onboarding terminé, avec des
//   propriétés neutres (genre, tranche d'âge, ville, pays, vérifié) ;
// - l'oubli de l'identité à la déconnexion, pour que le compte suivant sur
//   le même téléphone reparte anonyme.
export function AnalyticsTracker() {
  const segments = useSegments();
  const route = segments.join('/');
  useEffect(() => {
    trackScreen(route ? route.split('/') : []);
  }, [route]);

  const { session, profile } = useAuth();
  const userId = profile?.is_onboarded ? profile.user_id : null;
  const gender = profile?.gender ?? null;
  const birthDate = profile?.birth_date ?? null;
  const cityId = profile?.city_id ?? null;
  const isVerified = !!profile?.is_verified;

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    const send = (country: string | null) => {
      if (cancelled) return;
      identifyUser({ userId, gender, birthDate, cityId, country, isVerified });
    };
    if (cityId == null) send(null);
    else getCityCountry(cityId).then(send, () => send(null));
    return () => {
      cancelled = true;
    };
  }, [userId, gender, birthDate, cityId, isVerified]);

  const hadSession = useRef(false);
  useEffect(() => {
    if (session) {
      hadSession.current = true;
      return;
    }
    if (hadSession.current) {
      hadSession.current = false;
      resetAnalytics();
    }
  }, [session]);

  return null;
}
