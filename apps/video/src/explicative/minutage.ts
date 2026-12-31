// Minutage de la voix off, en secondes, mesuré sur le fichier son
// (public/explicative/bande-son.m4a). Un bloc = une phrase du script = une
// scène. Changer la voix impose de remesurer ces valeurs.
export type Bloc = { debut: number; fin: number; sousTitres: { t: number; texte: string }[] };

export const DUREE = 43.15;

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
    fin: 18.09,
    sousTitres: [
      { t: 12.42, texte: "Découvre des profils près de chez toi." },
      { t: 14.92, texte: "Tu aimes ? Mets un cœur." },
      { t: 16.63, texte: "Sinon, tu passes." },
    ],
  },
  {
    debut: 18.09,
    fin: 21.29,
    sousTitres: [
      { t: 18.09, texte: "Ici, chacun dit clairement ce qu'il cherche." },
    ],
  },
  {
    debut: 21.29,
    fin: 24.63,
    sousTitres: [
      { t: 21.29, texte: "Le badge bleu ?" },
      { t: 22.41, texte: "C'est un profil vérifié par selfie." },
    ],
  },
  {
    debut: 24.63,
    fin: 30.16,
    sousTitres: [
      { t: 24.63, texte: "C'est un match ?" },
      { t: 25.86, texte: "Écris, envoie des notes vocales et des photos," },
      { t: 28.73, texte: "sans donner ton numéro." },
    ],
  },
  {
    debut: 30.16,
    fin: 35.08,
    sousTitres: [
      { t: 30.16, texte: "Et ta vie privée reste à toi," },
      { t: 31.69, texte: "avec le mode Invisible" },
      { t: 33.92, texte: "et le code secret." },
    ],
  },
  {
    debut: 35.08,
    fin: 41.90,
    sousTitres: [
      { t: 35.08, texte: "Zola Rencontres. C'est gratuit," },
      { t: 37.51, texte: "à Kinshasa comme à Brazzaville." },
      { t: 39.43, texte: "Télécharge Zola sur Google Play !" },
    ],
  },
];
