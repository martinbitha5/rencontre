// Liens des stores, au même endroit pour tout le site (accueil, pied de page,
// blog). Le site est passé « grand public » le 24/11/2026, avant la sortie de
// l'app prévue fin novembre : tant qu'un lien est vide, son badge s'affiche
// sans être cliquable et la mention SOON_NOTE annonce la date.
//
// LE JOUR DE LA SORTIE SUR L'APP STORE : passer IOS_LIVE à true, reconstruire
// le site et redéposer l'archive. Tout suit : badges, textes, bannière Safari,
// pages /telecharger, /ouvrir et /p (scripts/liens-stores.mjs).
// Ne pas le faire avant : tant qu'Apple n'a pas publié l'app, le lien tombe
// sur une page d'erreur.
export const IOS_LIVE = false;
export const IOS_APP_ID = '6855177337';

export const STORES = {
  ios: IOS_LIVE ? `https://apps.apple.com/app/id${IOS_APP_ID}` : null,
  android: 'https://play.google.com/store/apps/details?id=com.zolardc.app',
};

export const SOON_NOTE = 'Disponible fin novembre, sur iPhone et Android.';
export const LIVE_NOTE = 'Gratuit, sur iPhone et Android.';
// Android publié le 13/12/2026, iPhone pas encore.
export const ANDROID_NOTE = 'Gratuit, disponible sur Android. Bientôt sur iPhone.';

export const storesLive = () => Boolean(STORES.ios || STORES.android);
export const storeNote = () => {
  if (STORES.ios && STORES.android) return LIVE_NOTE;
  if (STORES.android) return ANDROID_NOTE;
  return SOON_NOTE;
};
