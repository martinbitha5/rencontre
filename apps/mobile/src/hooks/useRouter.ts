import { useRouter as useExpoRouter, type Href } from 'expo-router';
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

// Un appui mène droit à l'écran voulu (31/12/2026).
//
//   - Un onglet demandé depuis un écran posé par-dessus (Notifications, une
//     conversation, l'équipe) : on revient aux onglets déjà ouverts, sur le
//     bon. push() en empilait une seconde copie, rechargée de zéro.
//   - Modifier le profil n'est plus rangé dans l'onglet Profil : l'app
//     changeait d'onglet avant de l'ouvrir. L'ancienne adresse, encore
//     envoyée par les notifications, mène au nouvel écran.
const TAB_ROOT = /^\/\(tabs\)(\/(likes|matches|profile))?\/?(\?|$)/;
const OLD_EDIT = /^\/(\(tabs\)\/)?profile\/edit(?=\?|$)/;

type Navigate = {
  push: (href: Href) => void;
  navigate: (href: Href) => void;
  dismissTo: (href: Href) => void;
};

// Où l'on est, tenu à jour par Gate (RootLayout).
let current: string[] = [];
export function setCurrentSegments(segments: string[]): void {
  current = segments;
}

export function openHref(router: Navigate, href: Href): void {
  const path = typeof href === 'string' ? href : href.pathname;
  const tab = path.match(TAB_ROOT);
  if (tab) {
    // Déjà sur les onglets : on change d'onglet. Sinon (écran par-dessus, ou
    // sous-page du même onglet), on y revient.
    const otherTab = current[0] === '(tabs)' && (current[1] ?? 'index') !== (tab[2] ?? 'index');
    if (otherTab) router.navigate(href);
    else router.dismissTo(href);
  } else if (typeof href === 'string') router.push(href.replace(OLD_EDIT, '/edit-profile') as Href);
  else router.push(href);
}

// Ouverture depuis une fenêtre plein écran (fiche d'un profil, match) : le
// nouvel écran se pose d'abord dessous, sans animation, puis la fenêtre se
// ferme sur lui. Avant, elle se fermait d'abord et l'écran précédent
// réapparaissait un instant. Le paramètre `instant` est lu puis retiré par la
// pile de RootLayout : le retour, lui, garde son animation.
const UNDER_MODAL_MS = 60;
type ScreenHref = { pathname: string; params?: Record<string, string> };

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
      push: guardForward((href: Href) => openHref(router, href)),
      navigate: guardForward((href: Href) => openHref(router, href)),
      openFromModal: guardForward((href: ScreenHref, close: () => void) => {
        router.push({ ...href, params: { ...href.params, instant: '1' } } as Href);
        setTimeout(close, UNDER_MODAL_MS);
      }),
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
