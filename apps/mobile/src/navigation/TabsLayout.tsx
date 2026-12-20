import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { Redirect, Tabs, usePathname } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { AppState, StyleSheet, View, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ProfileNudge } from '@/components/ProfileNudge';
import { badgeLabel, refreshBadges, useBadges } from '@/utils/badgeSignal';
import {
  ensureMyThumbs,
  getMessages,
  getMyMatches,
  getMyPhotos,
  getTeamInbox,
  touchLastActive,
} from '@/services/api';
import { cacheGet, cacheSet, watchCacheKey } from '@/utils/cache';
import { Photo } from '@/components/Photo';
import type { MyPhoto } from '@/types';
import { onIntroDone } from '@/utils/introState';
import { registerForPushNotifications } from '@/services/notifications';
import { useAuth } from '@/providers/auth';
import { isSavingData } from '@/utils/dataSaver';
import { prefetchPhotos } from '@/utils/preload';
import { colors, glass, isDark, shadows } from '@/theme';
import { TAB_PILL_HEIGHT, TAB_PILL_SIDE, tabBarSpace, tabPillBottom } from './tabBar';

// Battement de coeur de présence. Le badge « En ligne » repose sur
// last_active_at avec un seuil de 15 minutes : un signal toutes les 4 minutes
// garde le statut vrai tant que l'app est à l'écran, quel que soit l'onglet.
// À l'arrière-plan le minuteur s'arrête ; c'est la disparition du signal qui
// fait office de déconnexion, il n'y a rien à envoyer en quittant.
const HEARTBEAT_MS = 4 * 60 * 1000;
// Délai après l'intro avant les tâches secondaires du démarrage.
const DEFERRED_STARTUP_MS = 1500;


function tabIcon(active: keyof typeof Ionicons.glyphMap, inactive: keyof typeof Ionicons.glyphMap) {
  // Fonction de rendu passée à tabBarIcon, pas un composant nommé.
  // color est un ColorValue depuis React Native 0.88 (plus forcément une chaîne).
  // eslint-disable-next-line react/display-name
  return ({ color, focused }: { color: ColorValue; focused: boolean }) => (
    <Ionicons name={focused ? active : inactive} size={24} color={color as string} />
  );
}

// Photo principale de l'utilisateur, pour l'onglet Profil : lue dans le
// cache « my-photos » puis suivie à chaque mise à jour (ajout, ordre,
// suppression d'une photo).
function useMyMainPhoto(): string | null {
  const [path, setPath] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    const pick = (photos: MyPhoto[] | null) => {
      if (!alive) return;
      const sorted = [...(photos ?? [])].sort((a, b) => a.position - b.position);
      setPath(sorted[0]?.storage_path ?? null);
    };
    cacheGet<MyPhoto[]>('my-photos').then(pick);
    const stop = watchCacheKey<MyPhoto[]>('my-photos', pick);
    return () => {
      alive = false;
      stop();
    };
  }, []);
  return path;
}

// Onglet Profil : la photo de l'utilisateur en rond, comme les applis de
// rencontre qu'on connaît ; l'icône tant qu'il n'a pas de photo.
function profileTabIcon(photoPath: string | null) {
  // eslint-disable-next-line react/display-name
  return ({ color, focused }: { color: ColorValue; focused: boolean }) =>
    photoPath ? (
      <Photo
        path={photoPath}
        style={[styles.avatar, focused && { borderColor: color as string }]}
        contentFit="cover"
      />
    ) : (
      <Ionicons name={focused ? 'person' : 'person-outline'} size={24} color={color as string} />
    );
}

// Les onglets n'existent que pour un compte connecté et onboardé. Au
// démarrage à froid, la route initiale est l'onglet Rencontres : sans ce
// garde, les onglets se montaient avant que la navigation ne renvoie vers
// l'accueil, et lançaient dans le vide (erreurs 401) le fil, les favoris, les
// soirées, le signal de présence et même la demande de permission des
// notifications, chez un visiteur qui n'avait pas encore de compte.
export default function TabsLayout() {
  const { session, profile } = useAuth();
  if (!session) return <Redirect href="/(auth)/welcome" />;
  // Profil pas encore lu, ou compte à terminer : la navigation principale
  // (RootLayout) envoie vers l'onboarding, rien à monter ici en attendant.
  if (!profile?.is_onboarded) return null;
  return <SignedInTabs />;
}

// Relecture des pastilles pendant que l'app est à l'écran : un message reçu
// sans notification push (réglages du téléphone) finit quand même par
// allumer la pastille.
const BADGES_POLL_MS = 60 * 1000;

function SignedInTabs() {
  const insets = useSafeAreaInsets();
  const barSpace = tabBarSpace(insets.bottom);
  const myPhoto = useMyMainPhoto();
  // Sur Rencontres, la pilule flotte sur la photo plein écran : verre sombre
  // et icônes blanches. Ailleurs, verre clair aux couleurs du thème.
  const pathname = usePathname();
  const onPhoto = pathname === '/';
  const badges = useBadges();
  const activityCount = badges.requests + badges.likes + badges.views;

  useEffect(() => {
    refreshBadges();
    let timer = setInterval(refreshBadges, BADGES_POLL_MS);
    const sub = AppState.addEventListener('change', (state) => {
      clearInterval(timer);
      if (state === 'active') {
        refreshBadges();
        timer = setInterval(refreshBadges, BADGES_POLL_MS);
      }
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);

  // Tâches secondaires du démarrage, lancées APRÈS l'intro et un court
  // délai : le fil Rencontres passe d'abord, seul sur le réseau. Avant, elles
  // partaient toutes en même temps pendant l'intro et ralentissaient le
  // premier paquet de cartes sur un réseau mobile lent.
  //   - permission et token des notifications : l'utilisateur est connecté
  //     et onboardé, c'est le bon moment ;
  //   - préchauffage du profil : mes photos partent en cache (données et
  //     images), l'onglet Profil s'affichera ensuite sans délai visible.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const stop = onIntroDone(() => {
      timer = setTimeout(() => {
        registerForPushNotifications();
        getMyPhotos()
          .then((photos) => {
            cacheSet('my-photos', photos);
            prefetchPhotos(photos.map((p) => p.storage_path));
            // Miniatures manquantes de mes anciennes photos : fabriquées en
            // Wi-Fi seulement, jamais sur le forfait.
            if (!isSavingData()) ensureMyThumbs(photos).catch(() => {});
          })
          .catch(() => {});
        // Discussions préparées d'avance : la liste, la conversation de
        // l'équipe, les photos des personnes et les derniers messages des
        // conversations récentes partent en cache local. Ouvrir l'onglet ou
        // une conversation affiche tout de suite ce qui est déjà là.
        getMyMatches()
          .then((data) => {
            const visible = data.filter((m) => m.status !== 'pending');
            cacheSet('matches', visible);
            prefetchPhotos(visible.map((m) => m.photo_path));
            for (const m of visible.filter((x) => x.last_message && !x.is_archived).slice(0, 8)) {
              getMessages(m.match_id)
                .then((msgs) => cacheSet(`messages:${m.match_id}`, msgs.slice(-50)))
                .catch(() => {});
            }
          })
          .catch(() => {});
        getTeamInbox()
          .then((t) => cacheSet('team-inbox', t))
          .catch(() => {});
      }, DEFERRED_STARTUP_MS);
    });
    return () => {
      stop();
      if (timer) clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    touchLastActive();
    let timer = setInterval(touchLastActive, HEARTBEAT_MS);
    const sub = AppState.addEventListener('change', (appState) => {
      // Un seul minuteur à la fois : celui en cours s'arrête au changement
      // d'état, et un neuf repart uniquement si l'app revient à l'écran.
      clearInterval(timer);
      if (appState === 'active') {
        touchLastActive();
        timer = setInterval(touchLastActive, HEARTBEAT_MS);
      }
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);

  return (
    <>
    <Tabs
      // La pilule gère elle-même l'écart avec le bas de l'écran.
      safeAreaInsets={{ bottom: 0 }}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: onPhoto ? '#ffffff' : colors.primary,
        tabBarInactiveTintColor: onPhoto ? 'rgba(255,255,255,.88)' : colors.textMuted,
        // Pilule de verre flottante, sur les deux plateformes : détachée des
        // bords, arrondie, posée au-dessus du contenu. L'onglet actif est
        // surligné d'une pilule plus marquée.
        tabBarStyle: {
          position: 'absolute',
          left: TAB_PILL_SIDE,
          right: TAB_PILL_SIDE,
          bottom: tabPillBottom(insets.bottom),
          height: TAB_PILL_HEIGHT,
          borderRadius: TAB_PILL_HEIGHT / 2,
          borderTopWidth: 0,
          backgroundColor: 'transparent',
          paddingTop: 0,
          paddingBottom: 0,
          ...shadows.floating,
          // Une barre transparente ne doit pas porter l'élévation Android :
          // le verre traînerait une ombre carrée.
          elevation: 0,
        },
        tabBarItemStyle: {
          marginVertical: 6,
          marginHorizontal: 3,
          borderRadius: (TAB_PILL_HEIGHT - 12) / 2,
          overflow: 'hidden',
        },
        tabBarActiveBackgroundColor: onPhoto ? 'rgba(0,0,0,.28)' : ACTIVE_FILL,
        tabBarBackground: () => (
          <View style={styles.glassBar}>
            <BlurView
              intensity={onPhoto ? 40 : 60}
              tint={onPhoto || isDark ? 'dark' : 'light'}
              style={StyleSheet.absoluteFill}
            />
            <View
              style={[
                StyleSheet.absoluteFill,
                { backgroundColor: onPhoto ? 'rgba(255,255,255,.10)' : glass.tint },
              ]}
            />
          </View>
        ),
        // Chaque écran réserve la place de la pilule. Rencontres non : sa
        // photo passe dessous, et l'écran place lui-même ses boutons.
        sceneStyle: { backgroundColor: colors.background, paddingBottom: barSpace },
        tabBarLabelStyle: { fontWeight: '700', fontSize: 11 },
        tabBarIconStyle: { marginTop: 2 },
        // Pastille rouge, chiffre blanc : lisible sur le verre clair comme
        // sur la photo.
        tabBarBadgeStyle: {
          backgroundColor: '#e8382f',
          color: '#ffffff',
          fontSize: 11,
          fontWeight: '700',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Rencontres',
          tabBarIcon: tabIcon('grid', 'grid-outline'),
          sceneStyle: { backgroundColor: colors.background, paddingBottom: 0 },
        }}
      />
      <Tabs.Screen
        name="matches"
        options={{
          title: 'Discussions',
          tabBarIcon: tabIcon('chatbubbles', 'chatbubbles-outline'),
          // Messages non lus des conversations.
          tabBarBadge: badgeLabel(badges.messages),
        }}
      />
      <Tabs.Screen
        name="likes"
        options={{
          title: 'Activité',
          tabBarIcon: tabIcon('heart', 'heart-outline'),
          // Invitations DM non lues, nouveaux likes et nouvelles visites.
          tabBarBadge: badgeLabel(activityCount),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profil',
          tabBarIcon: profileTabIcon(myPhoto),
        }}
      />
    </Tabs>
    {/* Rappels : ajouter des photos (moins de 3), faire vérifier son profil. */}
    <ProfileNudge />
    </>
  );
}

// Pilule de l'onglet actif, sur le verre clair (ou sombre en thème sombre).
// Pastille de l'onglet actif : le rose pâle du thème.
const ACTIVE_FILL = colors.selected;

const styles = StyleSheet.create({
  avatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  glassBar: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
    borderRadius: TAB_PILL_HEIGHT / 2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: isDark ? glass.border : 'rgba(16, 17, 19, 0.08)',
  },
});
