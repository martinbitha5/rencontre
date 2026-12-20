import { isIOS } from '@/theme';

// Hauteur utile de la barre d'onglets (hors zone de geste système). iOS :
// barre de verre compacte qui flotte sur le contenu. Android : barre de
// navigation M3, plus haute pour loger la pilule d'indicateur et le libellé.
// Partagée avec Rencontres, dont la photo plein écran passe sous la barre
// de verre sur iOS.
export const TAB_BAR_HEIGHT = isIOS ? 56 : 68;
