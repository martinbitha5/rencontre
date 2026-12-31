// Minutage de la voix off, en secondes, mesuré sur le fichier son
// (public/explicative/bande-son.m4a). Un bloc = une phrase du script = une
// scène. Changer la voix impose de remesurer ces valeurs.
export type Bloc = { debut: number; fin: number; sousTitres: { t: number; texte: string }[] };

export const DUREE = 59;

export const BLOCS: Bloc[] = [
  {
    debut: 0,
    fin: 4.12,
    sousTitres: [
      { t: 0, texte: "Tu cherches une relation sérieuse," },
      { t: 2.14, texte: "ou juste à rencontrer du monde ?" },
    ],
  },
  {
    debut: 4.12,
    fin: 7.7,
    sousTitres: [
      { t: 4.12, texte: "Voici Zola," },
      { t: 5.41, texte: "l'application de rencontre des Congolais." },
    ],
  },
  {
    debut: 7.7,
    fin: 12.42,
    sousTitres: [
      { t: 7.7, texte: "Règle tes filtres :" },
      { t: 9.1, texte: "ta ville, l'âge," },
      { t: 10.78, texte: "et ce que tu recherches." },
    ],
  },
  {
    debut: 12.42,
    fin: 17.95,
    sousTitres: [
      { t: 12.42, texte: "Découvre des profils près de chez toi." },
      { t: 14.92, texte: "Tu aimes ? Mets un cœur." },
      { t: 16.63, texte: "Sinon, tu passes." },
    ],
  },
  {
    debut: 17.95,
    fin: 23.5,
    sousTitres: [
      { t: 17.95, texte: "Passé trop vite ?" },
      { t: 19.15, texte: "Retrouve tes profils recalés pendant 7 jours," },
      { t: 21.88, texte: "et change d'avis." },
    ],
  },
  {
    debut: 23.50,
    fin: 26.79,
    sousTitres: [
      { t: 23.59, texte: "Ici, chacun dit clairement ce qu'il cherche." },
    ],
  },
  {
    debut: 26.79,
    fin: 29.95,
    sousTitres: [
      { t: 26.79, texte: "Le badge bleu ?" },
      { t: 27.91, texte: "C'est un profil vérifié par selfie." },
    ],
  },
  {
    debut: 29.95,
    fin: 32.6,
    sousTitres: [
      { t: 29.95, texte: "Tu peux même écrire avant le match." },
    ],
  },
  {
    debut: 32.6,
    fin: 36.2,
    sousTitres: [
      { t: 32.6, texte: "Vois qui t'a liké," },
      { t: 34.05, texte: "et qui a visité ton profil." },
    ],
  },
  {
    debut: 36.20,
    fin: 41.70,
    sousTitres: [
      { t: 36.28, texte: "C'est un match ?" },
      { t: 37.51, texte: "Écris, envoie des notes vocales et des photos," },
      { t: 40.38, texte: "sans donner ton numéro." },
    ],
  },
  {
    debut: 41.7,
    fin: 45.95,
    sousTitres: [
      { t: 41.7, texte: "Et en soirée," },
      { t: 42.7, texte: "scanne le code" },
      { t: 43.92, texte: "et découvre qui est là." },
    ],
  },
  {
    debut: 45.95,
    fin: 50.93,
    sousTitres: [
      { t: 46.01, texte: "Et ta vie privée reste à toi," },
      { t: 47.54, texte: "avec le mode Invisible" },
      { t: 49.77, texte: "et le code secret." },
    ],
  },
  {
    debut: 50.93,
    fin: 57.75,
    sousTitres: [
      { t: 50.93, texte: "Zola Rencontres. C'est gratuit," },
      { t: 53.36, texte: "à Kinshasa comme à Brazzaville." },
      { t: 55.28, texte: "Télécharge Zola sur Google Play !" },
    ],
  },
];
