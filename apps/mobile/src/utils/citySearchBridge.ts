// Retour de l'écran « Chercher une ville » vers l'écran qui l'a ouvert (les
// filtres). Le choix n'est pas encore enregistré en base : il rejoint les
// réglages en cours de l'écran des filtres, qui le relit en reprenant la main.

export type CitySearchMode = 'mine' | 'other';

// cityId null = « Toutes les villes » (autre Congo) ou « Ma ville ».
type Choice = { mode: CitySearchMode; cityId: number | null };

let pending: Choice | null = null;

export function pushCityChoice(choice: Choice): void {
  pending = choice;
}

// Lu une seule fois : le choix est consommé.
export function takeCityChoice(): Choice | null {
  const c = pending;
  pending = null;
  return c;
}
