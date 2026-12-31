import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider,
  useNavigationContainerRef,
  usePathname,
  useRouter,
  useSegments,
  type Href,
} from 'expo-router';
import { lockNavigation, openHref, setCurrentSegments } from '@/hooks/useRouter';
import * as SplashScreen from 'expo-splash-screen';
import * as SystemUI from 'expo-system-ui';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useRef, useState } from 'react';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Font from 'expo-font';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from '@/components/keyboard';
import { AppLockProvider, useAppLock } from '@/providers/applock';
import { AuthProvider, useAuth } from '@/providers/auth';
import {
  takeLaunchNotificationUrl,
  wireNotificationNavigation,
  wireNotificationPrefetch,
} from '@/services/notifications';
import { restAudioSession } from '@/utils/audioSession';
import { protectScreen } from '@/utils/screenProtection';
import { bootThemePreference, watchSystemTheme } from '@/utils/themePreference';
import { WalletProvider } from '@/providers/wallet';
import { AnalyticsTracker } from '@/components/AnalyticsTracker';
import { AppLoading } from '@/components/AppLoading';
import Reanimated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { StyleSheet } from 'react-native';
import { ImmersiveMode } from '@/components/ImmersiveMode';
import { IntroSplash } from '@/components/IntroSplash';
import { UpdatePrompt } from '@/components/UpdatePrompt';
import { LiveSync } from '@/components/LiveSync';
import { LockScreen } from '@/components/LockScreen';
import { showToast, TopToastHost } from '@/components/TopToast';
import { MatchCelebrationHost } from '@/components/MatchCelebration';
import { cacheGet, cacheSet } from '@/utils/cache';
import { colors, isDark, isIOS } from '@/theme';
import { IS_EXPO_GO } from '@/utils/expoGo';
import { markIntroDone } from '@/utils/introState';
import { isLaunchReady, markLaunchReady } from '@/utils/launchGate';
import { takeSharedProfile } from '@/utils/profileLink';
import { preloadWelcomeVideo } from '@/utils/welcomeVideo';

// Captures d'écran bloquées dans toute l'app (voir utils/screenProtection) :
// posé avant le premier écran, rien n'est capturable, même l'accueil.
protectScreen();
// Conversation visée par une notification : téléchargée pendant le démarrage.
wireNotificationPrefetch();

// L'écran de démarrage natif (logo sur fond prune) reste affiché jusqu'à ce que
// l'intro ait peint sa première image : c'est IntroSplash qui le retire, pour
// un enchaînement sans image vide. Fondu court côté natif.
SplashScreen.preventAutoHideAsync().catch(() => {});
// Polices d'icônes chargées tout de suite, pendant l'écran de lancement :
// sinon chacune ne se charge qu'à sa première icône, et les pictogrammes
// (centres d'intérêt d'un profil, par exemple) apparaissaient avec retard.
Font.loadAsync({ ...Ionicons.font, ...MaterialCommunityIcons.font }).catch(() => {});
// Le fondu natif n'existe que dans les vraies builds ; Expo Go l'ignore et
// prévient dans les journaux, on ne l'y demande donc pas.
if (!IS_EXPO_GO) {
  SplashScreen.setOptions({ duration: 220, fade: true });
}

// Verrou par code secret : posé par-dessus tout le reste, y compris la
// navigation. Rien de l'app n'est atteignable tant que le code n'est pas saisi.
// Le code protège un compte : sans personne connecté, il n'y a rien à
// protéger et l'app s'ouvre normalement sur l'accueil. À la déconnexion, le
// code est oublié, pour que le compte suivant ne tombe pas sur le code d'un
// autre.
function LockGate({ children }: { children: React.ReactNode }) {
  const { locked, ready, forgetCode } = useAppLock();
  const { session } = useAuth();
  const hadSession = useRef(false);

  useEffect(() => {
    if (session) hadSession.current = true;
    else if (hadSession.current) {
      hadSession.current = false;
      forgetCode();
    }
  }, [session, forgetCode]);

  if (!ready) {
    return <AppLoading />;
  }
  return locked && session ? <LockScreen /> : <>{children}</>;
}

function Gate({ children }: { children: React.ReactNode }) {
  const { session, profile, loading, syncing, signingOut, signingIn } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const firstRoute = useRef(true);
  const pathname = usePathname();
  const pathRef = useRef(pathname);
  useEffect(() => {
    pathRef.current = pathname;
  }, [pathname]);
  useEffect(() => {
    setCurrentSegments(segments);
  }, [segments]);

  useEffect(() => {
    // `syncing` : session connue mais profil pas encore chargé. Naviguer ici
    // ferait passer un compte déjà onboardé par l'écran d'onboarding.
    if (loading || syncing) return;
    // Profil pas encore lu : on ne sait pas si le compte est neuf ou complet.
    if (session && !profile) return;
    const inAuthGroup = segments[0] === '(auth)';
    const inOnboarding = segments[0] === 'onboarding';
    const inAway = segments[0] === 'account-away';
    // Compte en pause ou en cours de suppression (migration 120) : un seul
    // écran, qui propose de le réactiver.
    const away = !!profile?.account_status && profile.account_status !== 'active';
    const isFirst = firstRoute.current;
    firstRoute.current = false;

    // Démarrage à froid sans compte : toujours l'accueil. Sinon l'app pouvait
    // rouvrir sur une étape du parcours de connexion restée en mémoire (le
    // code reçu par e-mail, par exemple) chez quelqu'un qui n'a rien demandé.
    if (!session && isFirst && !(inAuthGroup && segments[1] === 'welcome')) {
      router.replace('/(auth)/welcome');
    } else if (!session && !inAuthGroup) {
      router.replace('/(auth)/welcome');
    } else if (session && away) {
      if (!inAway) {
        // Rien ne reste dessous : le geste retour ne rouvre pas les onglets.
        if (router.canDismiss()) router.dismissAll();
        router.replace('/account-away');
      }
    } else if (session && !profile?.is_onboarded && !inOnboarding) {
      router.replace('/onboarding');
    } else if (session && profile?.is_onboarded && (inAuthGroup || inOnboarding || inAway)) {
      router.replace('/(tabs)');
    } else if (!isLaunchReady()) {
      // Bon écran atteint au démarrage. App lancée par une notification :
      // l'écran visé s'ouvre d'abord, sous l'intro, puis elle s'efface.
      const url = session && profile?.is_onboarded && !away ? takeLaunchNotificationUrl() : null;
      if (url) openHref(router, url as Href);
      const t = setTimeout(markLaunchReady, url ? 250 : 32);
      return () => clearTimeout(t);
    }
  }, [session, profile, loading, syncing, segments, router]);

  // Personne de connecté : l'écran d'accueil et sa vidéo arrivent. On copie
  // la vidéo dans le cache tout de suite, pendant l'intro animée, pour
  // qu'elle soit prête à l'affichage (voir utils/welcomeVideo).
  useEffect(() => {
    if (!loading && !session) preloadWelcomeVideo();
  }, [loading, session]);

  // Toucher une notification ouvre l'écran visé (data.url posée par la edge
  // function send-push) — y compris quand l'app était complètement fermée :
  // la navigation n'est branchée qu'une fois la session prête et l'onboarding
  // terminé, pour que Gate ne la redirige pas aussitôt ailleurs.
  const onboarded =
    !!profile?.is_onboarded && (profile.account_status ?? 'active') === 'active';
  useEffect(() => {
    if (loading || syncing || !session || !onboarded) return;
    return wireNotificationNavigation((url) => {
      // Conversation (ou écran) déjà ouverte : rien à rouvrir par-dessus.
      if (url.split('?')[0] === pathRef.current) return;
      openHref(router, url as Href);
    });
  }, [loading, syncing, session, onboarded, router]);

  // Profil partagé ouvert avant d'être connecté : on y revient une fois dans
  // l'app (voir utils/profileLink).
  const inTabs = segments[0] === '(tabs)';
  useEffect(() => {
    if (loading || syncing || !session || !onboarded || !inTabs) return;
    const id = takeSharedProfile();
    if (id) router.push({ pathname: '/p/[id]', params: { id } });
  }, [loading, syncing, session, onboarded, inTabs, router]);

  if (loading) {
    return <AppLoading />;
  }
  return (
    <>
      {children}
      {/* Déconnexion : le voile de la marque couvre l'écran dès l'appui,
          pendant que la session se ferme et que l'accueil se monte dessous,
          puis s'efface en fondu (thread UI). Même voile au retour de
          Google ou Apple, jusqu'au bon écran. */}
      {(signingOut || signingIn) && (
        <Reanimated.View
          entering={FadeIn.duration(120)}
          exiting={FadeOut.duration(220)}
          style={StyleSheet.absoluteFill}
        >
          <AppLoading />
        </Reanimated.View>
      )}
    </>
  );
}

// Annonce du badge bleu : quand l'équipe valide la vérification, le profil
// relu passe à is_verified. On ne l'annonce que si ce téléphone a d'abord vu
// le compte NON vérifié : un compte vérifié depuis longtemps, qui se
// reconnecte, ne reçoit pas une fausse bonne nouvelle.
function VerifiedAnnouncer() {
  const { profile } = useAuth();
  const userId = profile?.user_id;
  const verified = !!profile?.is_verified;
  useEffect(() => {
    if (!userId) return;
    const key = `verify-watch:${userId}`;
    if (!verified) {
      cacheSet(key, 'waiting');
      return;
    }
    cacheGet<string>(key).then((state) => {
      if (state !== 'waiting') return;
      cacheSet(key, 'announced');
      showToast({ tone: 'success', text: 'Ton profil a bien été vérifié !' });
    });
  }, [userId, verified]);
  return null;
}

// Thème de navigation construit sur la palette Zola. Sans lui, React
// Navigation applique son thème clair par défaut à toutes les navigations
// imbriquées (connexion, profil...) : fond blanc pendant les transitions et
// en-têtes blancs en mode sombre.
const navBase = isDark ? DarkTheme : DefaultTheme;
const navTheme = {
  ...navBase,
  colors: {
    ...navBase.colors,
    primary: colors.primary,
    background: colors.background,
    card: colors.cardSolid,
    text: colors.text,
    border: colors.border,
    notification: colors.accent,
  },
};

export default function RootLayout() {
  // Intro de marque au démarrage à froid : l'empreinte qui devient le logo
  // (voir IntroSplash). Elle recouvre tout, y compris l'écran de chargement
  // et la navigation de Gate ; quand elle s'efface, l'app est déjà sur le
  // bon écran. Une fois retirée, elle ne revient pas de la session.
  const [introDone, setIntroDone] = useState(false);

  // Tout retour arrière (bouton système Android, geste iOS, bouton de l'app)
  // ferme brièvement la fenêtre de navigation : une ouverture d'écran restée
  // en file pendant que le JS était occupé n'arrive plus APRÈS le retour
  // (voir hooks/useRouter).
  const navRef = useNavigationContainerRef();
  useEffect(() => {
    // Événement du conteneur React Navigation, absent du type exposé par
    // expo-router : d'où le transtypage.
    const ref = navRef as unknown as {
      addListener: (
        event: '__unsafe_action__',
        cb: (e: { data?: { action?: { type?: string } } }) => void,
      ) => () => void;
    };
    const unsubscribe = ref.addListener('__unsafe_action__', (e) => {
      const type = e.data?.action?.type;
      if (type === 'GO_BACK' || type === 'POP' || type === 'POP_TO_TOP') lockNavigation();
    });
    return unsubscribe;
  }, [navRef]);

  // Un thème forcé (clair ou sombre) se réapplique au démarrage à froid,
  // derrière l'écran de chargement. Sans préférence, rien ne se passe.
  // Ensuite, en mode « système », l'app suit le téléphone s'il change de
  // thème en cours de route.
  useEffect(() => {
    bootThemePreference();
    return watchSystemTheme();
  }, []);

  // Fond de la fenêtre native accordé au thème. Sans lui, il reste blanc et
  // perce en mode sombre (ouverture du clavier, transitions, retour arrière
  // au geste).
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(colors.background).catch(() => {});
  }, []);

  // Session audio au repos dès le démarrage : la musique de la personne
  // continue quand elle ouvre l'app (voir utils/audioSession).
  useEffect(() => {
    restAudioSession();
  }, []);

  // Filet de sécurité : si l'intro n'a pas pu retirer l'écran natif (erreur
  // de rendu, intro déjà passée), on le retire quand même.
  useEffect(() => {
    const t = setTimeout(() => SplashScreen.hideAsync().catch(() => {}), 3000);
    return () => clearTimeout(t);
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Suivi natif du clavier pour toute l'app (voir components/keyboard). */}
      <KeyboardProvider>
      <ThemeProvider value={navTheme}>
      <AppLockProvider>
        <AuthProvider>
          <WalletProvider>
            <StatusBar style={isDark ? 'light' : 'dark'} />
            {/* Android : barre de navigation à boutons cachée. */}
            <ImmersiveMode />
            <LockGate>
              <Gate>
                {/* contentStyle : sans lui, le conteneur natif des écrans reste
                    blanc (thème clair par défaut de la navigation) et perce en
                    mode sombre pendant les transitions. Même raison pour le
                    fond du header de la conversation. */}
                <Stack
                  screenOptions={({ route }) => ({
                    headerShown: false,
                    contentStyle: { backgroundColor: colors.background },
                    // Chaque plateforme garde sa grammaire de transition :
                    // glissement latéral natif avec retour au geste sur iOS,
                    // fondu montant Material sur Android. Aucune pendant
                    // l'intro, ni sous une fenêtre qui se ferme (openFromModal
                    // dans hooks/useRouter).
                    animation:
                      !isLaunchReady() || (route.params as { instant?: string } | undefined)?.instant
                        ? 'none'
                        : isIOS
                          ? 'default'
                          : 'fade_from_bottom',
                  })}
                  screenListeners={({ navigation, route }) => ({
                    focus: () => {
                      if (!(route.params as { instant?: string } | undefined)?.instant) return;
                      // Écran posé : le retour retrouve son animation.
                      setTimeout(() => navigation.setParams({ instant: undefined }), 400);
                    },
                  })}
                >
                  <Stack.Screen name="(auth)" />
                  <Stack.Screen name="onboarding" />
                  <Stack.Screen name="(tabs)" />
                  <Stack.Screen
                    name="chat/[matchId]"
                    options={{
                      headerShown: true,
                      headerTintColor: colors.primaryDeep,
                      headerTitle: '',
                      headerStyle: { backgroundColor: colors.background },
                      headerShadowVisible: false,
                    }}
                  />
                  <Stack.Screen name="history" />
                  <Stack.Screen name="edit-profile" />
                  <Stack.Screen name="archives" />
                  <Stack.Screen name="rewards" />
                  <Stack.Screen name="referral" />
                  <Stack.Screen name="recharge" />
                  <Stack.Screen name="incognito" />
                  <Stack.Screen name="privacy" />
                  <Stack.Screen name="delete-account" />
                  <Stack.Screen name="account-away" options={{ gestureEnabled: false }} />
                  <Stack.Screen name="feedback" />
                  <Stack.Screen name="team" />
                  <Stack.Screen name="offer/[id]" />
                  <Stack.Screen name="p/[id]" />
                  <Stack.Screen name="city-search" />
                  <Stack.Screen name="notifications" />
                  {/* Recherche des Discussions : fondu court, le clavier
                      monte pendant l'apparition (focus automatique). */}
                  <Stack.Screen
                    name="chat-search"
                    options={{ animation: 'fade', animationDuration: 180 }}
                  />
                  <Stack.Screen name="payment" />
                  <Stack.Screen name="mobile-money" />
                  <Stack.Screen name="checkout" />
                  <Stack.Screen name="checkout-return" />
                  <Stack.Screen name="scan" />
                  <Stack.Screen name="verify-profile" />
                  <Stack.Screen name="preferences" />
                  <Stack.Screen name="app-lock" />
                  <Stack.Screen name="auth-callback" />
                </Stack>
              </Gate>
            </LockGate>
            <VerifiedAnnouncer />
            {/* Mesure d'audience, sans affichage (services/analytics). */}
            <AnalyticsTracker />
            <LiveSync />
            {/* « C'est un match ! » plein écran (components/MatchCelebration). */}
            <MatchCelebrationHost />
            <TopToastHost />
            {/* Nouvelle version sur le store : mise à jour obligatoire, par-dessus
                toute l'app, connexion comprise (voir components/UpdatePrompt). */}
            <UpdatePrompt />
            {!introDone && (
              <IntroSplash
                onFinish={() => {
                  markIntroDone();
                  setIntroDone(true);
                }}
              />
            )}
          </WalletProvider>
        </AuthProvider>
      </AppLockProvider>
      </ThemeProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}
