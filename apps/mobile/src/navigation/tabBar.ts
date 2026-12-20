// Barre d'onglets en pilule de verre flottante (20/12/2026), sur iOS comme
// sur Android : elle flotte au-dessus du bas de l'écran, détachée des bords.
// Rencontres fait passer sa photo plein écran dessous ; les autres écrans
// réservent la place (TabsLayout, sceneStyle).

// Hauteur de la pilule.
export const TAB_PILL_HEIGHT = 64;
// Marges latérales de la pilule.
export const TAB_PILL_SIDE = 14;

// Écart entre le bas de l'écran et la pilule : la zone de geste système
// (barre d'accueil iPhone, navigation Android) plus un peu d'air.
export function tabPillBottom(insetBottom: number): number {
  return Math.max(insetBottom, 10) + 4;
}

// Place totale occupée en bas par la pilule, marge comprise.
export function tabBarSpace(insetBottom: number): number {
  return TAB_PILL_HEIGHT + tabPillBottom(insetBottom);
}
