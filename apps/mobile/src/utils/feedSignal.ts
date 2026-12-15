// Signal en mémoire entre l'écran des filtres et l'onglet Rencontres.
//
// Quand les filtres de recherche viennent d'être enregistrés, les cartes
// affichées ne correspondent plus : Rencontres les retire tout de suite et
// recharge le fil avec les nouveaux critères, au lieu de montrer l'ancien
// paquet quelques secondes avant de le remplacer.

type Listener = () => void;

const listeners = new Set<Listener>();

export function notifyFeedFiltersChanged(): void {
  listeners.forEach((l) => l());
}

export function onFeedFiltersChanged(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
