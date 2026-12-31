import { Redirect } from 'expo-router';

// Atterrissage du lien profond zola://auth-callback, renvoyé par Supabase à
// la fin d'une connexion Google ou Apple. La session est posée dans
// providers/auth (finishOAuth) et app/+native-intent empêche ce lien de faire
// bouger la navigation : cette route n'est qu'un filet, si on y arrive quand
// même.
export default function AuthCallbackRoute() {
  return <Redirect href="/(auth)/welcome" />;
}
