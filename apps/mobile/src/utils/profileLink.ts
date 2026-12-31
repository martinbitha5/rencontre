import { Share } from 'react-native';
import { SITE } from '@/config/support';
import { track } from '@/services/analytics';

// Partage d'un profil (31/12/2026). Le lien ne contient que l'identifiant :
// ni photo ni information sur la page web, il faut un compte Zola pour voir
// la fiche.
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function isProfileId(id: unknown): id is string {
  return typeof id === 'string' && UUID.test(id);
}

export async function shareProfile(userId: string, name: string, isSelf: boolean): Promise<void> {
  const link = `${SITE}/p/${userId}`;
  try {
    const res = await Share.share({
      message: isSelf
        ? `Voici mon profil sur Zola : ${link}`
        : `Regarde le profil de ${name} sur Zola : ${link}`,
    });
    if (res.action === Share.sharedAction) track('profile_shared', { own: isSelf });
  } catch {
    // partage annulé : rien à faire
  }
}

// Lien ouvert sans être connecté : le profil attend la fin de la connexion
// ou de l'inscription (voir Gate dans navigation/RootLayout).
let pending: string | null = null;

export function keepSharedProfile(id: string): void {
  pending = id;
}

export function takeSharedProfile(): string | null {
  const id = pending;
  pending = null;
  return id;
}
