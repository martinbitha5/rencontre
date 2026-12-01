import { useRouter as useExpoRouter } from 'expo-router';
import { useMemo } from 'react';

// Routeur de l'app : celui d'expo-router, avec un verrou de navigation.
//
// Le problème corrigé (01/12/2026) : quand le thread JS est occupé (montage
// d'un écran lourd, liste qui se rend), les appuis s'empilent. Un appui sur A,
// puis sur B avant que A ne s'affiche, ouvrait A puis B ; un Retour pendant
// ce temps dépilait l'un et laissait l'autre arriver en retard, d'où les
// écrans « bloqués » ou ouverts après coup.
//
// La règle : une seule navigation vers l'avant par fenêtre de LOCK_MS. Un
// retour (bouton de l'app ou bouton système Android, voir lockNavigation dans
// RootLayout) passe toujours, immédiatement, et ferme la fenêtre lui aussi :
// une ouverture qui arrive juste après un retour est ignorée au lieu de
// rouvrir un écran que l'utilisateur vient de quitter. replace() n'est
// jamais bloqué : c'est l'outil des redirections (connexion, onboarding).

const LOCK_MS = 500;
let lockedUntil = 0;
let lastBackAt = 0;

export function lockNavigation(ms: number = LOCK_MS): void {
  lockedUntil = Math.max(lockedUntil, Date.now() + ms);
}

export function isNavigationLocked(): boolean {
  return Date.now() < lockedUntil;
}

export function useRouter() {
  const router = useExpoRouter();
  return useMemo(() => {
    const guardForward =
      <A extends unknown[]>(fn: (...args: A) => void) =>
      (...args: A) => {
        if (isNavigationLocked()) return;
        lockNavigation();
        fn(...args);
      };
    return {
      ...router,
      push: guardForward(router.push),
      navigate: guardForward(router.navigate),
      back: () => {
        // Deux appuis rapides sur Retour ne dépilent qu'un écran.
        const now = Date.now();
        if (now - lastBackAt < LOCK_MS) return;
        lastBackAt = now;
        lockNavigation();
        router.back();
      },
    };
  }, [router]);
}
