import type { LikeQuota } from '@/providers/wallet';

// Ce qu'on dit quand la limite de likes du jour est atteinte (migration 102),
// ou celle des likes en retour (migration 115).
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
  quota: Pick<LikeQuota, 'verified' | 'verifiedLimit' | 'verifiedLikeBackLimit'>,
  limit: number,
  kind?: 'like_back',
): LikeLimitMessage {
  // Likes EN RETOUR (migration 115) : 5 par jour sans vérification, 10 avec.
  // Les likes reçus restent visibles dans Activité (7 jours) : rien n'est
  // perdu, on pourra y répondre demain.
  if (kind === 'like_back') {
    if (quota.verified) {
      return {
        title: 'Limite atteinte',
        text: `Tu as répondu à ${limit} likes aujourd'hui. Les autres t'attendent dans Activité : reviens demain pour y répondre.`,
        canVerify: false,
      };
    }
    const more = quota.verifiedLikeBackLimit
      ? `pour pouvoir en accepter ${quota.verifiedLikeBackLimit} par jour`
      : 'pour accepter tous tes likes';
    return {
      title: 'Limite atteinte',
      text: `Tu as répondu à ${limit} likes aujourd'hui. Vérifie ton profil ${more}, ou reviens demain. C'est gratuit.`,
      canVerify: true,
    };
  }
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
