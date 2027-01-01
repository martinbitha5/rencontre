import AsyncStorage from '@react-native-async-storage/async-storage';
import { isAuthRetryableFetchError, type Session } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import * as Device from 'expo-device';
import { AppState, Platform } from 'react-native';
import { track } from '@/services/analytics';
import { supabase } from '@/services/supabase';
import { showToast } from '@/components/TopToast';
import type { Profile } from '@/types';
import { cacheGet, cacheSet } from '@/utils/cache';
import {
  clearOAuthPending,
  isOAuthPending,
  isOAuthReturn,
  markOAuthPending,
  oauthRedirect,
  parseReturnParams,
} from '@/utils/oauthReturn';

WebBrowser.maybeCompleteAuthSession();

// Le profil en mémoire est réutilisé tel quel tant que l'app reste ouverte :
// naviguer entre les écrans ne le recharge jamais. Il est relu au serveur au
// retour au premier plan après au moins cette absence, à la réception d'une
// notification qui le concerne et au retour du réseau (components/LiveSync),
// ou sur demande explicite (refreshProfile après une modification). Une
// minute suffit à rattraper une décision de la modération prise pendant que
// l'app était en arrière-plan, pour le prix d'une petite requête.
const PROFILE_STALE_MS = 60 * 1000;

// Dernier profil connu, gardé sur le téléphone (cache local vidé à la
// déconnexion). Au démarrage, l'app s'ouvre aussitôt avec lui et relit la base
// en arrière-plan : avant, l'intro restait affichée le temps d'un aller-retour
// réseau, plusieurs secondes sur un réseau mobile lent, et indéfiniment hors
// ligne.
const profileKey = (userId: string) => `profile:${userId}`;

interface AuthState {
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  // Vrai tant que le profil de la session courante n'est pas chargé : sans ça,
  // la navigation croirait à tort que le compte n'est pas encore onboardé.
  syncing: boolean;
  refreshProfile: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<string | null>;
  signUpWithEmail: (
    email: string,
    password: string,
  ) => Promise<{ error: string | null; needsConfirmation: boolean }>;
  // Envoie un code de vérification par e-mail. 'not_found' = aucun compte
  // avec cet e-mail (uniquement quand createUser est false).
  // `passwordFirst` : si le compte a un mot de passe, répond 'password' et
  // n'envoie aucun code.
  sendEmailCode: (
    email: string,
    createUser: boolean,
    passwordFirst?: boolean,
  ) => Promise<'sent' | 'not_found' | 'password' | string>;
  verifyEmailCode: (email: string, code: string) => Promise<string | null>;
  signInWithOAuth: (provider: 'google' | 'apple') => Promise<string | null>;
  signOut: () => Promise<void>;
  // Déconnexion en cours : un voile s'affiche dès l'appui (RootLayout), la
  // personne voit tout de suite que son geste a été pris en compte.
  signingOut: boolean;
  // Retour de Google ou Apple en cours de traitement : même voile, jusqu'à ce
  // que l'app soit sur le bon écran.
  signingIn: boolean;
}

const AuthContext = createContext<AuthState | undefined>(undefined);

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// Android : délai laissé au lien de retour quand l'app est revenue au premier
// plan sans lui. Passé ce délai, c'est bien que l'onglet a été fermé.
const LATE_RETURN_MS = 2500;
const RETURN_TIMEOUT_MS = 30000;

// Ouvre la session portée par le lien de retour. Au retour du navigateur, le
// réseau du téléphone met parfois un instant à repartir : on réessaie au lieu
// de renvoyer la personne appuyer de nouveau sur Google.
async function createSessionFromUrl(url: string): Promise<void> {
  const params = parseReturnParams(url);
  const accessToken = params['access_token'];
  const refreshToken = params['refresh_token'];
  if (!accessToken || !refreshToken) {
    throw new Error(params['error'] ?? params['error_description'] ?? 'missing_tokens');
  }
  for (const pause of [700, 1500, 3000, 0]) {
    const { error } = await supabase.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    });
    if (!error) return;
    if (!pause || !isAuthRetryableFetchError(error)) throw error;
    await wait(pause);
  }
}

// Supabase renvoie ses erreurs en anglais technique ("Invalid login
// credentials", "User already registered"...). On ne montre jamais ça tel
// quel : chaque cas connu a sa phrase en français, et le reste tombe sur un
// message générique compréhensible.
function friendlyAuthError(error: { code?: string; message: string } | null): string {
  if (!error) return 'Une erreur est survenue. Réessaie dans un instant.';
  const msg = error.message ?? '';
  const code = error.code ?? '';
  if (code === 'invalid_credentials' || /invalid login credentials/i.test(msg)) {
    return 'E-mail ou mot de passe incorrect.';
  }
  if (code === 'user_already_exists' || /already registered/i.test(msg)) {
    return 'Un compte existe déjà avec cet e-mail. Essaie plutôt de te connecter.';
  }
  if (code === 'weak_password' || /password should (be at least|contain)/i.test(msg)) {
    return 'Mot de passe trop faible. Il faut au moins 8 caractères, avec des lettres et des chiffres.';
  }
  if (code === 'email_not_confirmed' || /email not confirmed/i.test(msg)) {
    return 'Confirme d’abord ton adresse : ouvre le lien reçu par e-mail.';
  }
  if (/rate limit|security purposes|after \d+ seconds|too many requests/i.test(msg)) {
    return 'Trop de tentatives. Attends un peu avant de réessayer.';
  }
  if (/invalid format|unable to validate email|invalid email/i.test(msg)) {
    return 'Cette adresse e-mail ne semble pas valide. Vérifie-la.';
  }
  if (/network|fetch|connection|timeout/i.test(msg)) {
    return 'Connexion impossible. Vérifie ton réseau et réessaie.';
  }
  return 'Une erreur est survenue. Réessaie dans un instant.';
}

// Session de départ, robuste hors ligne.
//
// Quand le jeton d'accès a expiré, getSession() tente de le renouveler. Sans
// réseau, ce renouvellement échoue (AuthRetryableFetchError, « The Internet
// connection appears to be offline ») et getSession() répond session: null,
// alors que la session est toujours intacte dans le stockage. L'app croyait
// donc l'utilisateur déconnecté et affichait l'écran d'accueil.
//
// Dans ce cas précis, on relit la session stockée et on ouvre l'app avec elle
// et le profil en cache. Le client Supabase renouvelle le jeton tout seul dès
// que le réseau revient (TOKEN_REFRESHED). Un refus réel du serveur (jeton
// révoqué) n'est pas une erreur réseau : il reste traité comme une
// déconnexion.
//
// Durée bornée : hors ligne, Supabase réessaie le renouvellement pendant
// jusqu'à 30 s, et l'intro attendait tout ce temps avant de s'effacer. Passé
// STARTUP_SESSION_MS, on décide avec la session stockée.
const STARTUP_SESSION_MS = 2500;

async function storedSession(): Promise<Session | null> {
  try {
    const key = (supabase.auth as unknown as { storageKey: string }).storageKey;
    const raw = await AsyncStorage.getItem(key);
    const stored = raw ? (JSON.parse(raw) as Session) : null;
    return stored?.access_token && stored.refresh_token && stored.user ? stored : null;
  } catch {
    return null;
  }
}

async function startupSession(): Promise<{ session: Session | null; offline: boolean }> {
  const timedOut = Symbol('timeout');
  const res = await Promise.race([
    supabase.auth.getSession(),
    new Promise<typeof timedOut>((r) => setTimeout(() => r(timedOut), STARTUP_SESSION_MS)),
  ]);
  if (res === timedOut) return { session: await storedSession(), offline: true };
  const { data, error } = res;
  if (data.session || !error || !isAuthRetryableFetchError(error)) {
    return { session: data.session, offline: false };
  }
  return { session: await storedSession(), offline: true };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  // Date de la dernière lecture réussie : pilote le rechargement au retour au
  // premier plan, et rien d'autre.
  const profileLoadedAt = useRef(0);
  const sessionRef = useRef<Session | null>(null);
  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  const loadProfile = useCallback(async (s: Session | null): Promise<Profile | null> => {
    if (!s) {
      setProfile(null);
      return null;
    }
    const fetchProfile = () =>
      supabase.from('profiles').select('*').eq('user_id', s.user.id).maybeSingle();

    let { data, error } = await fetchProfile();
    if (error) {
      // Réseau capricieux : une seconde tentative avant d'abandonner.
      await new Promise((r) => setTimeout(r, 600));
      ({ data, error } = await fetchProfile());
    }

    // Session refusée par le serveur (jeton expiré, compte supprimé) : la
    // session locale est un fantôme. Sans ce nettoyage, l'app garde une
    // session invalide, ne charge aucun profil, et la navigation conclut à
    // tort « compte non onboardé » — d'où l'onboarding affiché à la place de
    // l'écran de connexion, et les appels authentifiés qui échouent ensuite.
    const authFailed =
      !!error &&
      (/(jwt|token|expired|not authenticated|unauthorized)/i.test(error.message ?? '') ||
        error.code === 'PGRST301' ||
        error.code === '401');
    if (authFailed) {
      cacheSet(profileKey(s.user.id), null);
      await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
      setProfile(null);
      return null;
    }

    // Toujours en échec réseau : on garde le profil déjà connu plutôt que de
    // le vider, sinon l'app renverrait vers l'onboarding un compte complet.
    if (error) return null;

    // Session valide mais aucun profil : le compte a disparu côté base. Même
    // conclusion, on repart proprement de l'écran d'accueil.
    if (!data) {
      cacheSet(profileKey(s.user.id), null);
      await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
      setProfile(null);
      return null;
    }

    profileLoadedAt.current = Date.now();
    setProfile(data as Profile);
    cacheSet(profileKey(s.user.id), data);
    return data as Profile;
  }, []);

  // Traite un lien de retour Google ou Apple, une seule fois même s'il est
  // reçu par deux chemins (le navigateur intégré et le système). Renvoie le
  // message d'erreur à afficher, ou null.
  const [signingIn, setSigningIn] = useState(false);
  const oauthReturn = useRef<{ url: string; result: Promise<string | null> } | null>(null);
  const finishOAuth = useCallback((url: string): Promise<string | null> => {
    if (oauthReturn.current?.url === url) return oauthReturn.current.result;
    const run = async () => {
      if (sessionRef.current || !(await isOAuthPending())) return null;
      setSigningIn(true);
      try {
        // Rend la main une fois la session ouverte ET le profil lu.
        // Durée bornée : un réseau muet ne laisse pas le voile affiché.
        await Promise.race([
          createSessionFromUrl(url),
          wait(RETURN_TIMEOUT_MS).then(() => {
            throw new Error('timeout');
          }),
        ]);
        const { data } = await supabase.auth.getSession();
        const provider = data.session?.user.app_metadata.provider;
        track('auth_oauth_completed', { provider: provider === 'apple' ? 'apple' : 'google' });
        return null;
      } catch (e) {
        if (/access_denied/.test((e as Error).message)) return 'Connexion annulée';
        return 'La connexion n’a pas abouti. Vérifie ton réseau et réessaie.';
      } finally {
        await clearOAuthPending();
        // Le temps que la navigation se place sous le voile.
        setTimeout(() => setSigningIn(false), 350);
      }
    };
    const result = run();
    oauthReturn.current = { url, result };
    return result;
  }, []);

  // Lien de retour reçu app ouverte, à n'importe quel moment : pendant que
  // signInWithOAuth l'attend, ou bien après (la personne est passée par une
  // autre app pour valider, par exemple).
  const awaitingReturn = useRef<((url: string) => void) | null>(null);
  useEffect(() => {
    const sub = Linking.addEventListener('url', ({ url }) => {
      if (!isOAuthReturn(url)) return;
      if (awaitingReturn.current) {
        awaitingReturn.current(url);
        return;
      }
      finishOAuth(url).then((err) => {
        if (err) showToast({ tone: 'error', text: err });
      });
    });
    return () => sub.remove();
  }, [finishOAuth]);

  useEffect(() => {
    // Android a fermé l'app pendant la page Google, puis l'a relancée avec le
    // lien de retour : on finit la connexion avant de choisir l'écran.
    const resumeOAuth = async (): Promise<boolean> => {
      if (!(await isOAuthPending())) return false;
      const url = await Linking.getInitialURL().catch(() => null);
      if (!isOAuthReturn(url)) return false;
      const err = await finishOAuth(url);
      if (err) showToast({ tone: 'error', text: err });
      return !err && !!(await supabase.auth.getSession()).data.session;
    };

    resumeOAuth().then(async (resumed) => {
      // Session et profil déjà posés par onAuthStateChange.
      if (resumed) {
        setLoading(false);
        return;
      }
      const { session: s, offline } = await startupSession();
      if (s) {
        const cached = await cacheGet<Profile>(profileKey(s.user.id));
        if (cached?.is_onboarded) {
          // Ouverture immédiate avec le profil connu, relecture en arrière-plan.
          setSession(s);
          setProfile(cached);
          setLoading(false);
          loadProfile(s);
          return;
        }
        // Démarrage à froid sans compte complet connu sur ce téléphone.
        // Inscription laissée en plan (e-mail déjà confirmé, profil pas fini) :
        // depuis le 18/12/2026, la session est GARDÉE et la navigation renvoie
        // droit dans l'onboarding, au prénom, tant qu'il n'est pas terminé.
        // Avant, la session était coupée et la personne devait se reconnecter
        // ou se réinscrire à chaque ouverture.
        const fresh = offline ? null : await loadProfile(s);
        if (!fresh) {
          // Profil illisible (réseau) : rien n'est effacé, la session reste
          // stockée et la prochaine ouverture avec du réseau la reprendra.
          // On ne l'ouvre pas ici, sinon un compte complet dont le téléphone
          // n'a pas de copie atterrirait dans l'onboarding.
          setProfile(null);
          setLoading(false);
          return;
        }
        setSession(s);
      }
      setLoading(false);
    }).catch(() => setLoading(false));

    const { data: sub } = supabase.auth.onAuthStateChange(async (event, s) => {
      // La session de départ est déjà traitée par getSession() ci-dessus.
      // Sans ce filtre, le profil était chargé une seconde fois au démarrage,
      // et l'intro attendait ce doublon (drapeau syncing) avant de s'effacer.
      if (event === 'INITIAL_SESSION') return;
      // Renouvellement de jeton : l'utilisateur n'a pas changé, le profil en
      // mémoire reste bon. Relire la base ici ferait repartir une requête à
      // chaque rafraîchissement automatique de session.
      if (event === 'TOKEN_REFRESHED') {
        // Ne réveille pas une session écartée au démarrage (profil illisible,
        // voir plus haut) : seule une session déjà ouverte est mise à jour.
        if (!sessionRef.current) return;
        setSession(s);
        // Démarrage hors ligne : le profil affiché vient du cache. Le premier
        // renouvellement réussi signale le retour du réseau, on le relit.
        if (s && profileLoadedAt.current === 0) loadProfile(s);
        return;
      }
      // Session et drapeau posés dans le même rendu : la navigation attend
      // le profil avant de décider où envoyer l'utilisateur.
      setSession(s);
      setSyncing(!!s);
      try {
        if ((await loadProfile(s)) || !s) return;
        // Profil illisible malgré les nouvelles tentatives (réseau) : ni un
        // compte neuf, ni une déconnexion. On prend la copie du téléphone ;
        // sans copie, on reste sur la connexion. Avant, l'app montrait
        // l'inscription à un compte déjà complet.
        const known = await cacheGet<Profile>(profileKey(s.user.id));
        if (known) {
          setProfile(known);
          return;
        }
        // Session refusée par le serveur : loadProfile a déjà déconnecté.
        if (!(await storedSession())) return;
        setSession(null);
        showToast({
          tone: 'error',
          text: 'Connexion trop faible pour ouvrir ton compte. Réessaie dans un instant.',
        });
      } finally {
        setSyncing(false);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [loadProfile, finishOAuth]);

  // Retour au premier plan après plus d'une minute : le profil servi peut
  // dater (vérification passée entre-temps, photo retirée...), on le relit.
  // Une absence courte ne déclenche rien, une navigation encore moins.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      if (Date.now() - profileLoadedAt.current < PROFILE_STALE_MS) return;
      supabase.auth.getSession().then(({ data }) => {
        if (data.session) loadProfile(data.session);
      });
    });
    return () => sub.remove();
  }, [loadProfile]);

  const refreshProfile = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    await loadProfile(data.session);
  }, [loadProfile]);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return error ? friendlyAuthError(error) : null;
  }, []);

  const signUpWithEmail = useCallback(async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) return { error: friendlyAuthError(error), needsConfirmation: false };
    // Session absente + utilisateur créé = confirmation d'e-mail activée
    // côté Supabase : il faut prévenir l'utilisateur au lieu de rester muet.
    return { error: null, needsConfirmation: !data.session && !!data.user };
  }, []);

  // Le code part par notre fonction Edge auth-email-code (01/12/2026) et non
  // plus directement par Supabase Auth : l'e-mail reçu indique l'adresse IP,
  // le lieu, l'appareil et l'heure de la demande, et les demandes sont
  // limitées par adresse et par IP. Le code se vérifie ensuite comme avant.
  const sendEmailCode = useCallback(async (email: string, createUser: boolean, passwordFirst = false) => {
    const device = [Device.modelName, Platform.OS === 'ios' ? 'iOS' : 'Android', Platform.Version]
      .filter(Boolean)
      .join(' ');
    const { data, error } = await supabase.functions.invoke('auth-email-code', {
      body: { email, create: createUser, password: passwordFirst, device },
    });
    let status = (data as { status?: string } | null)?.status;
    if (error) {
      // Réponse non 2xx : le statut est dans le corps de la réponse.
      const ctx = (error as { context?: Response }).context;
      try {
        status = ((await ctx?.json()) as { status?: string } | undefined)?.status;
      } catch {
        status = undefined;
      }
    }
    if (status === 'sent') {
      track('auth_code_requested', { flow: createUser ? 'signup' : 'login' });
      return 'sent' as const;
    }
    if (status === 'not_found') return 'not_found' as const;
    if (status === 'password') return 'password' as const;
    if (status === 'too_soon') return 'Un code vient de partir. Attends une minute avant d’en demander un autre.';
    if (status === 'too_many') return 'Trop de demandes. Réessaie dans une heure.';
    if (status === 'invalid_email') return 'Cette adresse e-mail n’est pas valide.';
    // Boîte temporaire refusée par le serveur (migration 117).
    if (status === 'disposable_email')
      return 'Les adresses e-mail temporaires ne sont pas acceptées. Utilise ton adresse habituelle (Gmail, Yahoo, Outlook, iCloud…).';
    return 'Le code n’a pas pu être envoyé. Réessaie dans un instant.';
  }, []);

  const verifyEmailCode = useCallback(async (email: string, code: string) => {
    const { error } = await supabase.auth.verifyOtp({ email, token: code, type: 'email' });
    if (!error) return null;
    if (/expired|invalid/i.test(error.message)) {
      return 'Code invalide ou expiré. Vérifie le code ou renvoie-en un.';
    }
    return friendlyAuthError(error);
  }, []);

  const signInWithOAuth = useCallback(async (provider: 'google' | 'apple') => {
    const returned = new Promise<string>((resolve) => {
      awaitingReturn.current = resolve;
    });
    try {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: oauthRedirect, skipBrowserRedirect: true },
      });
      if (error) return friendlyAuthError(error);
      await markOAuthPending();
      const res = await WebBrowser.openAuthSessionAsync(data.url, oauthRedirect);
      let url = res.type === 'success' ? res.url : null;
      if (!url && Platform.OS === 'android') {
        // expo-web-browser conclut « fermé » dès que l'app repasse au premier
        // plan, souvent juste AVANT que le lien de retour n'arrive. C'est ce
        // qui obligeait à appuyer une seconde fois sur Google.
        url = await Promise.race([returned, wait(LATE_RETURN_MS).then(() => null)]);
      }
      // Sur Android la trace reste : le lien peut encore arriver plus tard.
      if (!url) {
        if (Platform.OS !== 'android') await clearOAuthPending();
        return 'Connexion annulée';
      }
      return await finishOAuth(url);
    } catch {
      return 'La connexion n’a pas abouti. Réessaie dans un instant.';
    } finally {
      awaitingReturn.current = null;
    }
  }, [finishOAuth]);

  const [signingOut, setSigningOut] = useState(false);
  const signOut = useCallback(async () => {
    // Retour visuel immédiat, avant toute attente réseau.
    setSigningOut(true);
    // L'écran d'accueil (et sa vidéo) se prépare pendant la déconnexion :
    // il s'affiche sans à-coup juste après.
    import('@/utils/welcomeVideo').then((m) => m.preloadWelcomeVideo()).catch(() => {});
    // Déconnexion LOCALE uniquement, et rien d'autre.
    //
    // Une version précédente lançait en plus une révocation globale en
    // arrière-plan (POST /logout?scope=global). Danger réel, constaté : cette
    // requête part après que l'écran d'accueil est affiché ; si la personne se
    // reconnecte dans la foulée, la révocation arrive APRÈS la nouvelle
    // connexion et tue la session toute neuve. On se retrouve alors avec une
    // session stockée localement mais morte côté serveur : le profil ne
    // charge plus, la navigation croit à un compte non onboardé et renvoie
    // vers l'onboarding, et tout appel authentifié échoue. Ne jamais
    // réintroduire cette révocation différée.
    //
    // Effacer la session du stockage suffit : le jeton ne subsiste nulle part
    // sur l'appareil.
    const [{ unregisterPushToken }, { cacheClear }] = await Promise.all([
      import('@/services/notifications'),
      import('@/utils/cache'),
    ]);
    // Le retrait du token push doit passer AVANT la coupure (après, RLS le
    // refuse). Le jeton est déjà connu (une seule requête), et l'attente est
    // bornée à 600 ms : un réseau lent ne retient personne.
    try {
      await Promise.race([
        Promise.allSettled([unregisterPushToken(), cacheClear()]),
        new Promise((r) => setTimeout(r, 600)),
      ]);
      await supabase.auth.signOut({ scope: 'local' });
      // Les pastilles du compte qui part ne doivent pas s'afficher au suivant.
      const { resetBadges } = await import('@/utils/badgeSignal');
      resetBadges();
    } finally {
      // Le voile reste le temps que la navigation passe à l'accueil, puis
      // s'efface en fondu : jamais d'écran intermédiaire qui clignote.
      setTimeout(() => setSigningOut(false), 300);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        profile,
        loading,
        syncing,
        refreshProfile,
        signInWithEmail,
        signUpWithEmail,
        sendEmailCode,
        verifyEmailCode,
        signInWithOAuth,
        signOut,
        signingOut,
        signingIn,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth doit être utilisé dans <AuthProvider>');
  return ctx;
}
