// Minutage de la voix off, en secondes, mesuré sur le fichier son
// (public/explicative/bande-son.m4a). Un bloc = une phrase du script = une
// scène. Changer la voix impose de remesurer ces valeurs.
export type Bloc = { debut: number; fin: number; sousTitres: { t: number; texte: string }[] };

export const DUREE = 38.5;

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
    fin: 7.77,
    sousTitres: [
      { t: 4.12, texte: "Voici Zola," },
      { t: 5.41, texte: "l'application de rencontre des Congolais." },
    ],
  },
  {
    debut: 7.77,
    fin: 13.44,
    sousTitres: [
      { t: 7.77, texte: "Découvre des profils près de chez toi." },
      { t: 10.27, texte: "Tu aimes ? Mets un cœur." },
      { t: 11.98, texte: "Sinon, tu passes." },
    ],
  },
  {
    debut: 13.44,
    fin: 16.64,
    sousTitres: [
      { t: 13.44, texte: "Ici, chacun dit clairement ce qu'il cherche." },
    ],
  },
  {
    debut: 16.64,
    fin: 19.98,
    sousTitres: [
      { t: 16.64, texte: "Le badge bleu ?" },
      { t: 17.76, texte: "C'est un profil vérifié par selfie." },
    ],
  },
  {
    debut: 19.98,
    fin: 25.51,
    sousTitres: [
      { t: 19.98, texte: "C'est un match ?" },
      { t: 21.21, texte: "Écris, envoie des notes vocales et des photos," },
      { t: 24.08, texte: "sans donner ton numéro." },
    ],
  },
  {
    debut: 25.51,
    fin: 30.43,
    sousTitres: [
      { t: 25.51, texte: "Et ta vie privée reste à toi," },
      { t: 27.04, texte: "avec le mode Invisible" },
      { t: 29.27, texte: "et le code secret." },
    ],
  },
  {
    debut: 30.43,
    fin: 37.25,
    sousTitres: [
      { t: 30.43, texte: "Zola Rencontres. C'est gratuit," },
      { t: 32.86, texte: "à Kinshasa comme à Brazzaville." },
      { t: 34.78, texte: "Télécharge Zola sur Google Play !" },
    ],
  },
];
