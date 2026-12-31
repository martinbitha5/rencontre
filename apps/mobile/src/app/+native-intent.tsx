import { isOAuthReturn } from '@/utils/oauthReturn';

// Lien de retour de Google ou Apple (zola://auth-callback) : ce n'est pas un
// écran. providers/auth le lit et ouvre la session ; la navigation, elle, ne
// doit pas bouger. Avant, il menait à l'accueil pendant que la session se
// créait : la personne croyait devoir tout recommencer.
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  if (!isOAuthReturn(path)) return path;
  return initial ? '/' : null;
}
