import { useSyncExternalStore } from 'react';

// Démarrage : l'intro ne s'efface qu'une fois l'app posée sur son écran
// d'arrivée (accueil, inscription, Rencontres, ou l'écran visé par la
// notification touchée). Personne ne voit l'app passer d'un écran à l'autre
// pour y arriver. Gate (RootLayout) donne le signal, IntroSplash l'attend.
let ready = false;
const listeners = new Set<() => void>();

export function markLaunchReady(): void {
  if (ready) return;
  ready = true;
  for (const cb of listeners) cb();
}

export const isLaunchReady = (): boolean => ready;

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};

export function useLaunchReady(): boolean {
  return useSyncExternalStore(subscribe, isLaunchReady, isLaunchReady);
}
