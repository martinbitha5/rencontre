import type { LikeQuota } from '@/providers/wallet';

// Ce qu'on dit quand la limite de likes du jour est atteinte (migration 102).
// Un seul texte pour Rencontres, Activité et l'historique, pour que la règle
// s'apprenne d'un coup :
//   - compte non vérifié : la vérification est la sortie (plus de likes) ;
//   - compte vérifié     : il n'y a rien de plus à débloquer, c'est demain.
export interface LikeLimitMessage {
  title: string;
  text: string;
  // Proposer « Faire vérifier mon profil » : seulement à un compte non vérifié.
  canVerify: boolean;
}

export function likeLimitMessage(
  quota: Pick<LikeQuota, 'verified' | 'verifiedLimit'>,
  limit: number,
): LikeLimitMessage {
  if (quota.verified) {
    return {
      title: 'Limite atteinte',
      text: `Tu as utilisé tes ${limit} likes du jour. Reviens demain pour de nouveaux likes.`,
      canVerify: false,
    };
  }
  const more = quota.verifiedLimit
    ? `pour en avoir ${quota.verifiedLimit} par jour`
    : 'pour liker sans limite';
  return {
    title: 'Limite atteinte',
    text: `Tu as utilisé tes ${limit} likes du jour. Vérifie ton profil ${more}, ou reviens demain. C'est gratuit.`,
    canVerify: true,
  };
}
