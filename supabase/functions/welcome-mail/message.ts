// Texte de l'e-mail de bienvenue.
export function welcomeMessage(m: { name: string | null; verified: boolean }) {
  const tips: [string, string][] = [
    ['Montre-toi bien', 'Ajoute des photos nettes où on voit ton visage, et quelques mots sur toi.'],
    m.verified
      ? ['Ton profil est vérifié', 'Les autres membres voient que c\'est bien toi.']
      : ['Fais vérifier ton profil', 'C\'est gratuit\u00a0: un selfie suffit. Va dans Profil, puis Paramètres, puis Vérification du profil.'],
    ['Reste prudent', 'N\'envoie jamais d\'argent à quelqu\'un que tu viens de rencontrer, et choisis un lieu public pour un premier rendez\u2011vous.'],
  ];
  return {
    subject: 'Bienvenue sur Zola',
    body: `Bonjour${m.name ? ` ${m.name}` : ''},

Bienvenue sur Zola\u00a0! Ton profil est prêt. Voici trois conseils pour bien commencer.

Quelqu'un te dérange ou te semble louche\u00a0? Signale son profil dans l'application, on s'en occupe.

Belles rencontres\u00a0!`,
    tips,
  };
}
