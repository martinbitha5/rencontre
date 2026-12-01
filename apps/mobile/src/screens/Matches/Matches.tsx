import { Ionicons } from '@expo/vector-icons';

import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { setStatusBarStyle } from 'expo-status-bar';
import { useFocusEffect } from 'expo-router';
import { useRouter } from '@/hooks/useRouter';
import { useLatestTap } from '@/hooks/useLatestTap';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, FlatList, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  archiveMatch,
  getMessages,
  getMyMatches,
  getProfileView,
  getTeamInbox,
  type TeamInbox,
} from '@/services/api';
import { ProfileDetailModal } from '@/components/ProfileDetailModal';
import { cacheGet, cacheSet } from '@/utils/cache';
import { prefetchPhotos } from '@/utils/preload';
import { haptic } from '@/utils/haptics';
import { refreshBadges } from '@/utils/badgeSignal';
import { showToast } from '@/components/TopToast';
import { Button, Centered, VerifiedBadge } from '@/components/ui';
import { ZolaMark } from '@/components/ZolaLogo';
import { realtimeChannel, supabase } from '@/services/supabase';
import { colors, flame, isDark } from '@/theme';
import { timeAgo, type MatchSummary, type ViewableProfile } from '@/types';
import { afterInteractions } from '@/utils/afterInteractions';
import { styles } from './Matches.styles';
import { TEAM_AVATAR, TEAM_NAME } from '@/config/team';
import { Photo } from '@/components/Photo';

type Row =
  { kind: 'match'; m: MatchSummary; at: string } | { kind: 'team'; team: TeamInbox; at: string };
// Premier élément de la liste : le haut de la feuille (poignée et total).
// Il fait partie de la même feuille que les conversations et reste collé
// sous le titre une fois arrivé en haut (stickyHeaderIndices).
type ListItem = Row | { kind: 'head' };
const HEAD_ITEM: ListItem = { kind: 'head' };

// Le fond coloré dépasse sous la feuille des conversations, pour que ses
// coins arrondis se posent sur la couleur.
const HERO_OVERLAP = 32;

// Conversation « Équipe Zola » : logo Zola, badge certifié, dernier
// message de l'équipe. Elle s'ouvre sur l'écran Équipe Zola (lecture seule).
function TeamRow({ team, onPress }: { team: TeamInbox; onPress: () => void }) {
  return (
    <Pressable style={styles.row} onPress={onPress} accessibilityRole="button">
      <View style={styles.avatarWrap}>
        <Image source={TEAM_AVATAR} style={styles.avatar} contentFit="cover" />
        <View style={styles.verifiedWrap}>
          <VerifiedBadge size={16} />
        </View>
      </View>
      <View style={styles.rowBody}>
        <Text style={styles.rowName} numberOfLines={1}>
          {TEAM_NAME}
        </Text>
        <Text
          style={[styles.rowPreview, team.unread > 0 && styles.rowPreviewUnread]}
          numberOfLines={1}
        >
          {team.last_body}
        </Text>
      </View>
      <View style={styles.rowMeta}>
        <Text style={styles.rowTime}>{timeAgo(team.last_at)}</Text>
        {team.unread > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{team.unread}</Text>
          </View>
        )}
      </View>
    </Pressable>
  );
}

export default function Matches() {
  const router = useRouter();
  const beginTap = useLatestTap();
  // Défilement de la liste et hauteur de la bande « Matchs récents » : la
  // liste glisse par-dessus la bande (voir freshBand).
  const [scrollY] = useState(() => new Animated.Value(0));
  const [bandHeight, setBandHeight] = useState(0);
  // La liste se comporte comme une feuille posée sur la bande : bord arrondi
  // et poignée en haut. Toucher la poignée la fait descendre (la bande
  // réapparaît) ou remonter (la bande est recouverte).
  const listRef = useRef<FlatList<ListItem>>(null);
  const offsetRef = useRef(0);
  useEffect(() => {
    const id = scrollY.addListener(({ value }) => {
      offsetRef.current = value;
    });
    return () => scrollY.removeListener(id);
  }, [scrollY]);
  const toggleSheet = () => {
    const covered = offsetRef.current > 4;
    listRef.current?.scrollToOffset({ offset: covered ? 0 : bandHeight, animated: true });
  };
  const insets = useSafeAreaInsets();
  const [headerHeight, setHeaderHeight] = useState(0);
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  // Conversation « Équipe Zola » (migration 092) : null tant qu'aucun
  // message n'existe. Rangée parmi les autres selon sa date, jamais épinglée.
  const [team, setTeam] = useState<TeamInbox | null>(null);
  const [loading, setLoading] = useState(true);
  // Fiche ouverte depuis une photo, avec le match qui va avec : le bandeau
  // « Tu discutes déjà avec … » s'affiche sans attendre le serveur.
  const [preview, setPreview] = useState<{
    profile: ViewableProfile;
    matchId: string;
    hasMessages: boolean;
  } | null>(null);
  // Préchauffage une seule fois par vie de l'écran : inutile de relancer
  // ces requêtes à chaque retour d'onglet ou événement temps réel.
  const prefetchedChats = useRef(false);

  // Les derniers messages des premières conversations partent en cache local
  // en arrière-plan : ouvrir un chat affiche l'historique sans attendre le
  // réseau (l'écran de conversation rafraîchit ensuite lui-même son cache).
  const prefetchConversations = useCallback((list: MatchSummary[]) => {
    if (prefetchedChats.current) return;
    prefetchedChats.current = true;
    const targets = list.filter((m) => m.last_message && !m.is_archived).slice(0, 8);
    afterInteractions(() => {
      for (const m of targets) {
        getMessages(m.match_id)
          .then((msgs) => cacheSet(`messages:${m.match_id}`, msgs.slice(-50)))
          .catch(() => {});
      }
    });
  }, []);

  // Relit les conversations et celle de l'équipe. Renvoie false si la liste
  // n'a pas pu être relue (réseau), pour que le bouton Actualiser le dise.
  const load = useCallback(async (): Promise<boolean> => {
    const teamRead = getTeamInbox()
      .then((t) => {
        setTeam(t);
        cacheSet('team-inbox', t);
      })
      .catch(() => {});
    try {
      const data = await getMyMatches();
      // Les invitations DM en attente vivent dans Activité (Reçus / Envoyés) ;
      // ici, uniquement les vraies conversations : une invitation rejoint
      // Discussions quand la personne répond et que le match devient actif.
      const visible = data.filter((m) => m.status !== 'pending');
      setMatches(visible);
      cacheSet('matches', visible);
      // Les avatars partent en cache dès la liste reçue : ouvrir une
      // conversation ou revenir ici n'affiche plus de ronds vides.
      prefetchPhotos(visible.map((m) => m.photo_path));
      prefetchConversations(visible);
      await teamRead;
      return true;
    } catch {
      // Le bouton Actualiser prévient ; le retour sur l'onglet relance.
      return false;
    } finally {
      setLoading(false);
    }
  }, [prefetchConversations]);

  // Bouton Actualiser : un appui visible (petite roue pendant la lecture),
  // les pastilles relues en même temps, un message si le réseau a échoué.
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    if (refreshing) return;
    haptic.tap();
    setRefreshing(true);
    const ok = await load();
    refreshBadges();
    setRefreshing(false);
    if (!ok) showToast({ tone: 'error', text: 'Actualisation impossible. Vérifie ta connexion.' });
  };

  // Affichage immédiat depuis le cache local, le réseau corrige ensuite.
  useEffect(() => {
    cacheGet<TeamInbox>('team-inbox').then((cached) => {
      if (cached) setTeam((prev) => prev ?? cached);
    });
    cacheGet<MatchSummary[]>('matches').then((cached) => {
      if (cached && cached.length) {
        setMatches((prev) => (prev.length ? prev : cached));
        setLoading(false);
      }
    });
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // En-tête aux couleurs de la marque : barre d'état en clair tant que
  // l'écran est affiché, rendue au thème en le quittant.
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle('light');
      return () => setStatusBarStyle(isDark ? 'light' : 'dark');
    }, []),
  );

  // Le rechargement passe par une ref : l'abonnement temps réel ne doit
  // jamais se recréer parce que `load` a changé d'identité.
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  }, [load]);

  // Nouveaux messages / matchs en temps réel → on rafraîchit la liste.
  // Un seul abonnement pour toute la vie de l'écran, sur un canal au nom
  // unique (voir realtimeChannel) : rouvrir l'onglet pendant qu'un canal
  // précédent se ferme ne doit pas réutiliser un canal déjà souscrit.
  useEffect(() => {
    const refresh = () => loadRef.current();
    const channel = realtimeChannel('matches-updates')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, refresh)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'matches' }, refresh)
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  if (loading) {
    return (
      <Centered>
        <ActivityIndicator size="large" color={colors.primary} />
      </Centered>
    );
  }

  // Les conversations archivées vivent dans l'écran Archives.
  const visible = matches.filter((m) => !m.is_archived);
  const archivedCount = matches.length - visible.length;
  // Un match sans le moindre message reste en haut dans « Matchs récents » ;
  // il ne descend dans la liste des conversations qu'au premier message.
  const isFresh = (m: MatchSummary) => !m.last_message && m.status === 'active';
  const freshMatches = visible.filter(isFresh);
  const conversations = visible.filter((m) => !isFresh(m));
  // Les conversations et celle de l'équipe, du plus récent au plus ancien.
  const rows: Row[] = [
    ...conversations.map((m): Row => ({ kind: 'match', m, at: m.last_message_at ?? m.matched_at })),
    ...(team ? [{ kind: 'team', team, at: team.last_at } as Row] : []),
  ].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));

  const openTeam = () => {
    setTeam((t) => (t ? { ...t, unread: 0 } : t));
    router.push('/team');
  };

  const openChat = (item: MatchSummary) =>
    router.push({
      pathname: '/chat/[matchId]',
      params: {
        matchId: item.match_id,
        name: item.display_name,
        otherUserId: item.other_user_id,
        photoPath: item.photo_path ?? '',
      },
    });

  // Appui sur une photo : l'aperçu du profil, avec en bas le rappel qu'une
  // conversation existe déjà et le bouton pour l'ouvrir.
  const openPreview = async (item: MatchSummary) => {
    const isCurrent = beginTap();
    try {
      const profile = await getProfileView(item.other_user_id);
      if (!isCurrent()) return;
      if (profile) {
        setPreview({
          profile,
          matchId: item.match_id,
          hasMessages: !!item.last_message,
        });
      } else openChat(item);
    } catch {
      if (isCurrent()) openChat(item);
    }
  };

  // Appui long sur une conversation : rangement dans les archives.
  const confirmArchive = (item: MatchSummary) => {
    Alert.alert(
      'Archiver',
      `Ranger la conversation avec ${item.display_name} dans les archives ?`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Archiver',
          onPress: async () => {
            setMatches((prev) =>
              prev.map((m) => (m.match_id === item.match_id ? { ...m, is_archived: true } : m)),
            );
            try {
              await archiveMatch(item.match_id);
            } catch {
              setMatches((prev) =>
                prev.map((m) => (m.match_id === item.match_id ? { ...m, is_archived: false } : m)),
              );
            }
          },
        },
      ],
    );
  };

  // Bande « Matchs récents ». Le titre « Discussions » et le bouton Archives
  // restent fixes ; la bande, elle, ne bouge pas non plus : c'est la liste,
  // à partir de la ligne du total, qui remonte en glissant PAR-DESSUS et la
  // recouvre peu à peu, jusqu'à s'arrêter sous le titre.
  //
  // Mécanique : la bande est l'en-tête de la liste, mais décalée vers le bas
  // d'autant que la liste a défilé (translateY = défilement, borné à sa
  // hauteur). Elle reste donc immobile à l'écran pendant que les rangées,
  // dessinées après elle et sur fond plein, passent devant.
  const freshBand = (
    <>
      <Text style={styles.freshTitle}>Matchs récents</Text>
      {/* Tuile compteur (coeur corail et nombre de nouveaux matchs) puis les
              avatars, dans la MÊME bande : elle défile entière sous le doigt,
              compteur compris, de bord à bord de l'écran. */}
      {freshMatches.length === 0 ? (
        <View style={styles.freshRow}>
          <View style={styles.freshTile}>
            <Ionicons name="heart" size={28} color={colors.accent} />
            <Text style={styles.freshCounterText}>0</Text>
          </View>
          <Text style={styles.freshEmptyText}>{"Tu n'as pas de nouveaux matchs."}</Text>
        </View>
      ) : (
        <FlatList
          horizontal
          data={freshMatches}
          keyExtractor={(m) => m.match_id}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.freshListContent}
          style={styles.freshStrip}
          ListHeaderComponent={
            <View style={styles.freshTile}>
              <Ionicons name="heart" size={28} color={colors.accent} />
              <Text style={styles.freshCounterText}>{freshMatches.length}</Text>
            </View>
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() => openPreview(item)}
              accessibilityRole="button"
              accessibilityLabel={`Voir le profil de ${item.display_name}`}
            >
              {item.photo_path ? (
                <Photo
                  path={item.photo_path}
                  style={styles.freshAvatar}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                />
              ) : (
                <View style={[styles.freshTile, styles.freshAvatarFallback]}>
                  <Text style={styles.freshAvatarLetter}>
                    {item.display_name?.[0]?.toUpperCase() ?? '?'}
                  </Text>
                </View>
              )}
            </Pressable>
          )}
        />
      )}
    </>
  );

  const totalRow = (
    <View style={styles.totalRow}>
      <Text style={styles.totalText}>Total: {rows.length}</Text>
      <Pressable
        onPress={refresh}
        disabled={refreshing}
        hitSlop={12}
        style={({ pressed }) => [styles.refreshBtn, pressed && { opacity: 0.5 }]}
        accessibilityRole="button"
        accessibilityLabel="Actualiser les discussions"
      >
        {refreshing ? (
          <ActivityIndicator size="small" color={colors.accent} />
        ) : (
          <Text style={styles.refreshText}>Actualiser</Text>
        )}
      </Pressable>
    </View>
  );

  // Haut de la feuille : bord arrondi, ombre vers le haut et poignée au
  // centre, pour voir où commence la liste et la faire glisser.
  const sheetHead = (
    <View style={styles.sheetHead}>
      <Pressable
        onPress={toggleSheet}
        hitSlop={{ top: 10, bottom: 10, left: 40, right: 40 }}
        style={styles.grabberZone}
        accessibilityRole="button"
        accessibilityLabel="Afficher ou masquer les matchs récents"
      >
        <View style={styles.grabber} />
      </Pressable>
      {totalRow}
    </View>
  );

  const bandShift =
    bandHeight > 0
      ? scrollY.interpolate({
          inputRange: [0, bandHeight],
          outputRange: [0, bandHeight],
          extrapolate: 'clamp',
        })
      : 0;

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      {/* Fond aux couleurs de la marque derrière le titre et la bande des
          matchs récents ; la feuille blanche des conversations vient s'y
          poser, bord arrondi. */}
      <LinearGradient
        colors={flame}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        pointerEvents="none"
        style={[styles.hero, { height: insets.top + headerHeight + bandHeight + HERO_OVERLAP }]}
      />
      <View style={styles.header} onLayout={(e) => setHeaderHeight(e.nativeEvent.layout.height)}>
        <View style={styles.watermark} pointerEvents="none">
          <ZolaMark size={84} color="#ffffff" />
        </View>
        <View style={styles.headerRow}>
          <View style={styles.headerSide} />
          <Text style={styles.headerTitle}>Discussions</Text>
          <View style={[styles.headerSide, styles.headerSideRight]}>
            <Pressable
              onPress={() => router.push('/archives')}
              hitSlop={8}
              style={styles.archiveBtn}
              accessibilityRole="button"
              accessibilityLabel="Archives"
            >
              <Ionicons name="archive-outline" size={20} color="#ffffff" />
              {archivedCount > 0 && (
                <View style={styles.archiveDot}>
                  <Text style={styles.archiveDotText}>{archivedCount}</Text>
                </View>
              )}
            </Pressable>
          </View>
        </View>
      </View>

      {rows.length === 0 ? (
        <>
          <View onLayout={(e) => setBandHeight(e.nativeEvent.layout.height)}>{freshBand}</View>
          {totalRow}
          <Centered>
            <View style={styles.emptyIcon}>
              <Ionicons name="chatbubbles" size={28} color={colors.textOnAccent} />
            </View>
            {freshMatches.length > 0 ? (
              <>
                {/* Des matchs attendent en haut : inutile de renvoyer vers Rencontres. */}
                <Text style={styles.emptyTitle}>Fais le premier pas.</Text>
                <Text style={styles.emptyText}>
                  Tes nouveaux matchs sont en haut. Écris-leur : la conversation viendra se ranger
                  ici dès le premier message.
                </Text>
              </>
            ) : (
              <>
                <Text style={styles.emptyTitle}>Pas encore de discussion.</Text>
                <Text style={styles.emptyText}>
                  {"Fais un tour dans Rencontres, ton match t'attend quelque part !"}
                </Text>
                <View style={styles.emptyActions}>
                  <Button title="Trouve des matchs" onPress={() => router.push('/(tabs)')} />
                </View>
              </>
            )}
          </Centered>
        </>
      ) : (
        <View style={{ flex: 1 }}>
          <Animated.FlatList
            data={[HEAD_ITEM, ...rows]}
            // « Matchs récents » est une section fixe : elle est l'en-tête de
            // la liste (pour rester touchable) mais décalée d'autant que la
            // liste défile, donc immobile à l'écran. La feuille des
            // conversations, poignée et total compris, monte d'un seul bloc
            // par-dessus, puis le haut de la feuille se colle sous le titre.
            ListHeaderComponent={
              <Animated.View
                onLayout={(e) => setBandHeight(e.nativeEvent.layout.height)}
                style={{ transform: [{ translateY: bandShift }] }}
              >
                {freshBand}
              </Animated.View>
            }
            stickyHeaderIndices={[1]}
            // Pas de rebond ni d'étirement en tirant vers le bas : la bande ne
            // doit jamais descendre.
            bounces={false}
            overScrollMode="never"
            ref={listRef}
            onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
              useNativeDriver: true,
            })}
            scrollEventThrottle={16}
            // La bande déborde de l'en-tête quand elle est recouverte : on ne
            // laisse pas Android la détacher en route.
            removeClippedSubviews={false}
            keyExtractor={(r) => (r.kind === 'match' ? r.m.match_id : r.kind)}
            ItemSeparatorComponent={({ leadingItem }: { leadingItem?: ListItem }) =>
              leadingItem?.kind === 'head' ? null : (
                <View style={styles.separatorWrap}>
                  <View style={styles.separator} />
                </View>
              )
            }
            ListFooterComponent={
              <Text style={styles.endText}>{"Tu as tout vu pour l'instant"}</Text>
            }
            renderItem={({ item: row }) => {
              if (row.kind === 'head') return sheetHead;
              if (row.kind === 'team') {
                return <TeamRow team={row.team} onPress={openTeam} />;
              }
              const item = row.m;
              return (
                <Pressable
                  style={styles.row}
                  onPress={() => openChat(item)}
                  onLongPress={() => confirmArchive(item)}
                  delayLongPress={350}
                >
                  <Pressable
                    style={styles.avatarWrap}
                    onPress={() => openPreview(item)}
                    hitSlop={4}
                    accessibilityRole="button"
                    accessibilityLabel={`Voir le profil de ${item.display_name}`}
                  >
                    {item.photo_path ? (
                      <Photo
                        path={item.photo_path}
                        style={styles.avatar}
                        contentFit="cover"
                        cachePolicy="memory-disk"
                      />
                    ) : (
                      <View style={[styles.avatar, styles.avatarFallback]}>
                        <Text style={styles.avatarLetter}>
                          {item.display_name?.[0]?.toUpperCase() ?? '?'}
                        </Text>
                      </View>
                    )}
                    {item.is_verified && (
                      <View style={styles.verifiedWrap}>
                        <VerifiedBadge size={16} />
                      </View>
                    )}
                  </Pressable>
                  <View style={styles.rowBody}>
                    <Text style={styles.rowName} numberOfLines={1}>
                      {item.display_name}
                    </Text>
                    <Text
                      style={[styles.rowPreview, item.unread_count > 0 && styles.rowPreviewUnread]}
                      numberOfLines={1}
                    >
                      {item.last_message ?? `Fais le premier pas avec ${item.display_name} !`}
                    </Text>
                  </View>
                  <View style={styles.rowMeta}>
                    <Text style={styles.rowTime}>
                      {timeAgo(item.last_message_at ?? item.matched_at)}
                    </Text>
                    {item.unread_count > 0 && (
                      <View style={styles.badge}>
                        <Text style={styles.badgeText}>{item.unread_count}</Text>
                      </View>
                    )}
                  </View>
                </Pressable>
              );
            }}
          />
        </View>
      )}

      <ProfileDetailModal
        profile={preview?.profile ?? null}
        knownMatchId={preview?.matchId}
        knownHasMessages={preview?.hasMessages}
        onClose={() => setPreview(null)}
        onBlocked={(id) => setMatches((prev) => prev.filter((m) => m.other_user_id !== id))}
      />
    </View>
  );
}
