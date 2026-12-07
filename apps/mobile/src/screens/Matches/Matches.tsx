import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useFocusEffect } from 'expo-router';
import { useRouter } from '@/hooks/useRouter';
import { useLatestTap } from '@/hooks/useLatestTap';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  archiveMatch,
  getLikers,
  getMessages,
  getMyMatches,
  getProfileView,
  getTeamInbox,
  type TeamInbox,
} from '@/services/api';
import { ProfileDetailModal } from '@/components/ProfileDetailModal';
import { SortButton, SortSheet, type SortOption } from '@/components/SortSheet';
import { cacheGet, cacheSet } from '@/utils/cache';
import { prefetchPhotos } from '@/utils/preload';
import { haptic } from '@/utils/haptics';
import { refreshBadges, useBadges } from '@/utils/badgeSignal';
import { refreshUnreadNotices, useUnreadNotices } from '@/utils/noticeSignal';
import { toggleFavorite, useFavoriteIds } from '@/utils/favoritesStore';
import { Button, Centered, VerifiedBadge } from '@/components/ui';
import { realtimeChannel, supabase } from '@/services/supabase';
import { colors } from '@/theme';
import { timeAgo, type Liker, type MatchSummary, type ViewableProfile } from '@/types';
import { afterInteractions } from '@/utils/afterInteractions';
import { styles } from './Matches.styles';
import { TEAM_AVATAR, TEAM_NAME } from '@/config/team';
import { Photo } from '@/components/Photo';
import { LikesTeaserRow } from '@/components/LikesTeaserRow';

// Discussions.
//
//   En-tête     : « Discussions » à gauche ; Archives, cloche des
//                 notifications (pastille) et loupe de recherche à droite.
//   Likes et Matchs : bande horizontale. D'abord la bulle « Likes » (photo
//                 floutée, anneau et pastille rouges), puis les nouveaux
//                 matchs sans message, puis des emplacements vides.
//   Messages    : titre et « Trier par », la ligne des likes reçus, puis les
//                 conversations (avatar, nom, aperçu, étoile favori).
//
// Une seule FlatList virtualisée porte tout l'écran : la bande et les titres
// sont son en-tête, le défilement reste natif et fluide même sur une longue
// liste.

type SortKey = 'recent' | 'unread' | 'favorites';
const SORT_OPTIONS: SortOption<SortKey>[] = [
  { key: 'recent', label: 'Les plus récentes', icon: 'time-outline' },
  { key: 'unread', label: 'Non lues d’abord', icon: 'mail-unread-outline' },
  { key: 'favorites', label: 'Favoris d’abord', icon: 'star-outline' },
];

type Row =
  | { kind: 'likes'; count: number; photo: string | null; at: string }
  | { kind: 'match'; m: MatchSummary; at: string }
  | { kind: 'team'; team: TeamInbox; at: string };

// Nombre minimal de ronds dans la bande : les emplacements vides disent
// « d'autres matchs viendront ici », comme sur la maquette.
const MIN_STRIP_SLOTS = 5;

function Avatar({ path, name, style }: { path: string | null; name: string; style: object }) {
  return path ? (
    <Photo path={path} style={style} contentFit="cover" cachePolicy="memory-disk" recyclingKey={path} />
  ) : (
    <View style={[style, styles.avatarFallback]}>
      <Text style={styles.avatarLetter}>{name?.[0]?.toUpperCase() ?? '?'}</Text>
    </View>
  );
}

// Bouton rond d'en-tête, avec pastille rouge éventuelle.
function HeaderIcon({
  icon,
  label,
  onPress,
  badge = 0,
  dot = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  badge?: number;
  dot?: boolean;
}) {
  return (
    <Pressable
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      hitSlop={6}
      style={({ pressed }) => [styles.headerIcon, pressed && { opacity: 0.5 }]}
      accessibilityRole="button"
      accessibilityLabel={badge > 0 ? `${label}, ${badge} nouvelle(s)` : label}
    >
      <Ionicons name={icon} size={26} color={colors.primaryDeep} />
      {badge > 0 ? (
        <View style={styles.headerBadge}>
          <Text style={styles.headerBadgeText}>{badge > 9 ? '9+' : badge}</Text>
        </View>
      ) : dot ? (
        <View style={styles.headerDot} />
      ) : null}
    </Pressable>
  );
}

// Ligne de conversation. Mémoïsée : une étoile basculée ou un message reçu
// ne re-rend que la ligne concernée.
const ConversationRow = React.memo(function ConversationRow({
  item,
  favorite,
  onOpen,
  onPreview,
  onArchive,
}: {
  item: MatchSummary;
  favorite: boolean;
  onOpen: (m: MatchSummary) => void;
  onPreview: (m: MatchSummary) => void;
  onArchive: (m: MatchSummary) => void;
}) {
  const unread = item.unread_count > 0;
  return (
    <Pressable
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      onPress={() => onOpen(item)}
      onLongPress={() => onArchive(item)}
      delayLongPress={350}
    >
      <Pressable
        style={styles.avatarWrap}
        onPress={() => onPreview(item)}
        hitSlop={4}
        accessibilityRole="button"
        accessibilityLabel={`Voir le profil de ${item.display_name}`}
      >
        <Avatar path={item.photo_path} name={item.display_name} style={styles.avatar} />
        {unread && <View style={styles.unreadDot} />}
        {item.is_verified && (
          <View style={styles.verifiedWrap}>
            <VerifiedBadge size={18} />
          </View>
        )}
      </Pressable>
      <View style={styles.rowBody}>
        <View style={styles.rowTitleLine}>
          <Text style={styles.rowName} numberOfLines={1}>
            {item.display_name}
          </Text>
          {unread && (
            <Text style={styles.rowTime}>{timeAgo(item.last_message_at ?? item.matched_at)}</Text>
          )}
        </View>
        <Text style={[styles.rowPreview, unread && styles.rowPreviewUnread]} numberOfLines={1}>
          {item.last_message ?? `Fais le premier pas avec ${item.display_name} !`}
        </Text>
      </View>
      <Pressable
        onPress={() => toggleFavorite(item.other_user_id)}
        hitSlop={12}
        style={({ pressed }) => [styles.star, pressed && { transform: [{ scale: 0.85 }] }]}
        accessibilityRole="button"
        accessibilityLabel={favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
      >
        <Ionicons
          name={favorite ? 'star' : 'star-outline'}
          size={26}
          color={favorite ? colors.gold : colors.textMuted}
        />
      </Pressable>
    </Pressable>
  );
});

// Conversation « Équipe Zola » : logo, badge certifié, lecture seule.
function TeamRow({ team, onPress }: { team: TeamInbox; onPress: () => void }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      onPress={onPress}
      accessibilityRole="button"
    >
      <View style={styles.avatarWrap}>
        <Image source={TEAM_AVATAR} style={styles.avatar} contentFit="cover" />
        {team.unread > 0 && <View style={styles.unreadDot} />}
        <View style={styles.verifiedWrap}>
          <VerifiedBadge size={18} />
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
    </Pressable>
  );
}

export default function Matches() {
  const router = useRouter();
  const beginTap = useLatestTap();
  const insets = useSafeAreaInsets();
  const badges = useBadges();
  const unreadNotices = useUnreadNotices();
  const favorites = useFavoriteIds();
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [likers, setLikers] = useState<Liker[]>([]);
  // Conversation « Équipe Zola » (migration 092) : null tant qu'aucun
  // message n'existe. Rangée parmi les autres selon sa date.
  const [team, setTeam] = useState<TeamInbox | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sort, setSort] = useState<SortKey>('recent');
  const [sortOpen, setSortOpen] = useState(false);
  const [preview, setPreview] = useState<{
    profile: ViewableProfile;
    matchId: string;
    hasMessages: boolean;
  } | null>(null);
  const prefetchedChats = useRef(false);

  // Les derniers messages des premières conversations partent en cache
  // local : ouvrir un chat affiche l'historique sans attendre le réseau.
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

  const load = useCallback(async (): Promise<boolean> => {
    const side = Promise.all([
      getTeamInbox()
        .then((t) => {
          setTeam(t);
          cacheSet('team-inbox', t);
        })
        .catch(() => {}),
      getLikers()
        .then((l) => {
          setLikers(l);
          cacheSet('likers', l);
          prefetchPhotos(l.slice(0, 1).map((x) => x.photos?.[0]?.path ?? null));
        })
        .catch(() => {}),
    ]);
    try {
      const data = await getMyMatches();
      // Les invitations DM en attente vivent dans Activité ; ici, seulement
      // les vraies conversations.
      const visible = data.filter((m) => m.status !== 'pending');
      setMatches(visible);
      cacheSet('matches', visible);
      prefetchPhotos(visible.map((m) => m.photo_path));
      prefetchConversations(visible);
      await side;
      return true;
    } catch {
      return false;
    } finally {
      setLoading(false);
    }
  }, [prefetchConversations]);

  // Affichage immédiat depuis le cache local, le réseau corrige ensuite.
  useEffect(() => {
    cacheGet<TeamInbox>('team-inbox').then((c) => c && setTeam((p) => p ?? c));
    cacheGet<Liker[]>('likers').then((c) => c && setLikers((p) => (p.length ? p : c)));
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
      refreshUnreadNotices();
    }, [load]),
  );

  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  }, [load]);

  // Nouveaux messages / matchs en temps réel : un seul abonnement pour la
  // vie de l'écran, sur un canal au nom unique.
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

  const onPullRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    refreshBadges();
    refreshUnreadNotices();
    setRefreshing(false);
  }, [load]);

  const openChat = useCallback(
    (item: MatchSummary) =>
      router.push({
        pathname: '/chat/[matchId]',
        params: {
          matchId: item.match_id,
          name: item.display_name,
          otherUserId: item.other_user_id,
          photoPath: item.photo_path ?? '',
        },
      }),
    [router],
  );

  const openPreview = useCallback(
    async (item: MatchSummary) => {
      const isCurrent = beginTap();
      try {
        const profile = await getProfileView(item.other_user_id);
        if (!isCurrent()) return;
        if (profile) {
          setPreview({ profile, matchId: item.match_id, hasMessages: !!item.last_message });
        } else openChat(item);
      } catch {
        if (isCurrent()) openChat(item);
      }
    },
    [beginTap, openChat],
  );

  const confirmArchive = useCallback((item: MatchSummary) => {
    Alert.alert('Archiver', `Ranger la conversation avec ${item.display_name} dans les archives ?`, [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Archiver',
        onPress: async () => {
          const set = (v: boolean) =>
            setMatches((prev) =>
              prev.map((m) => (m.match_id === item.match_id ? { ...m, is_archived: v } : m)),
            );
          set(true);
          try {
            await archiveMatch(item.match_id);
          } catch {
            set(false);
          }
        },
      },
    ]);
  }, []);

  const openLikes = useCallback(() => {
    router.navigate({ pathname: '/(tabs)/likes', params: { section: 'likers' } });
  }, [router]);

  const openTeam = useCallback(() => {
    setTeam((t) => (t ? { ...t, unread: 0 } : t));
    router.push('/team');
  }, [router]);

  // Dérivés de la liste, recalculés seulement quand les données changent.
  const { freshMatches, rows } = useMemo(() => {
    const visible = matches.filter((m) => !m.is_archived);
    // Un match sans message reste dans la bande « Likes et Matchs » ; il
    // descend dans Messages au premier message.
    const isFresh = (m: MatchSummary) => !m.last_message && m.status === 'active';
    const freshMatches = visible.filter(isFresh);
    const conv: Row[] = [
      ...visible
        .filter((m) => !isFresh(m))
        .map((m): Row => ({ kind: 'match', m, at: m.last_message_at ?? m.matched_at })),
      ...(team ? [{ kind: 'team', team, at: team.last_at } as Row] : []),
    ];
    const rank = (r: Row) => {
      if (sort === 'unread') {
        const unread = r.kind === 'match' ? r.m.unread_count : r.kind === 'team' ? r.team.unread : 0;
        return unread > 0 ? 0 : 1;
      }
      if (sort === 'favorites') {
        return r.kind === 'match' && favorites.has(r.m.other_user_id) ? 0 : 1;
      }
      return 0;
    };
    conv.sort((a, b) => rank(a) - rank(b) || (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
    const rows: Row[] = likers.length
      ? [
          {
            kind: 'likes',
            count: likers.length,
            photo: likers[0]?.photos?.[0]?.path ?? null,
            at: '',
          },
          ...conv,
        ]
      : conv;
    return { freshMatches, rows };
  }, [matches, team, likers, sort, favorites]);

  const bellCount = unreadNotices + badges.views;

  const renderItem = useCallback(
    ({ item: row }: { item: Row }) => {
      if (row.kind === 'likes') {
        return <LikesTeaserRow count={row.count} photo={row.photo} onPress={openLikes} />;
      }
      if (row.kind === 'team') return <TeamRow team={row.team} onPress={openTeam} />;
      return (
        <ConversationRow
          item={row.m}
          favorite={favorites.has(row.m.other_user_id)}
          onOpen={openChat}
          onPreview={openPreview}
          onArchive={confirmArchive}
        />
      );
    },
    [favorites, openChat, openPreview, confirmArchive, openLikes, openTeam],
  );

  if (loading) {
    return (
      <Centered>
        <ActivityIndicator size="large" color={colors.primary} />
      </Centered>
    );
  }

  const emptySlots = Math.max(0, MIN_STRIP_SLOTS - 1 - freshMatches.length);
  const strip = (
    <>
      <Text style={styles.sectionTitle}>Likes et Matchs</Text>
      <FlatList
        horizontal
        data={freshMatches}
        keyExtractor={(m) => m.match_id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.stripContent}
        initialNumToRender={6}
        ListHeaderComponent={
          <Pressable
            onPress={openLikes}
            style={styles.stripItem}
            accessibilityRole="button"
            accessibilityLabel={`Likes reçus : ${likers.length}`}
          >
            <View style={[styles.likesRing, badges.likes > 0 && styles.likesRingNew]}>
              {likers[0]?.photos?.[0]?.path ? (
                <Photo
                  path={likers[0].photos[0].path}
                  style={styles.stripAvatar}
                  contentFit="cover"
                  blurRadius={18}
                />
              ) : (
                <View style={[styles.stripAvatar, styles.stripPlaceholder]}>
                  <Ionicons name="heart-outline" size={30} color={colors.textMuted} />
                </View>
              )}
              <View style={styles.likesPill}>
                <Ionicons name="heart" size={13} color="#ffffff" />
                <Text style={styles.likesPillText}>
                  {likers.length > 99 ? '99+' : likers.length}
                </Text>
              </View>
            </View>
            <Text style={styles.stripLabel}>Likes</Text>
          </Pressable>
        }
        ListFooterComponent={
          emptySlots > 0 ? (
            <View style={styles.stripEmptyRow}>
              {Array.from({ length: emptySlots }, (_, i) => (
                <View key={i} style={styles.stripItem}>
                  <View style={[styles.stripAvatar, styles.stripEmpty]} />
                </View>
              ))}
            </View>
          ) : undefined
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => openChat(item)}
            onLongPress={() => openPreview(item)}
            style={styles.stripItem}
            accessibilityRole="button"
            accessibilityLabel={`Écrire à ${item.display_name}`}
          >
            <View style={styles.matchRing}>
              <Avatar path={item.photo_path} name={item.display_name} style={styles.stripAvatar} />
            </View>
            <Text style={styles.stripLabel} numberOfLines={1}>
              {item.display_name}
            </Text>
          </Pressable>
        )}
      />
      <View style={styles.messagesHead}>
        <Text style={styles.sectionTitleInline}>Messages</Text>
        <SortButton onPress={() => setSortOpen(true)} />
      </View>
    </>
  );

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Discussions</Text>
        <View style={styles.headerIcons}>
          <HeaderIcon
            icon="archive-outline"
            label="Archives"
            onPress={() => router.push('/archives')}
          />
          <HeaderIcon
            icon="notifications"
            label="Notifications"
            badge={bellCount}
            onPress={() => router.push('/notifications')}
          />
          <HeaderIcon icon="search" label="Rechercher" onPress={() => router.push('/chat-search')} />
        </View>
      </View>

      <FlatList
        data={rows}
        keyExtractor={(r) =>
          r.kind === 'match' ? r.m.match_id : r.kind === 'team' ? 'team' : 'likes'
        }
        renderItem={renderItem}
        ListHeaderComponent={strip}
        refreshing={refreshing}
        onRefresh={onPullRefresh}
        // Virtualisation : rendu par petits paquets, lignes hors écran
        // détachées. Les avatars viennent du cache disque (expo-image).
        initialNumToRender={12}
        maxToRenderPerBatch={10}
        windowSize={9}
        removeClippedSubviews
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.empty}>
            {freshMatches.length > 0 ? (
              <>
                <Text style={styles.emptyTitle}>Fais le premier pas.</Text>
                <Text style={styles.emptyText}>
                  Tes nouveaux matchs sont juste au-dessus. Écris-leur : la conversation viendra se
                  ranger ici dès le premier message.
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
          </View>
        }
      />

      <SortSheet
        visible={sortOpen}
        options={SORT_OPTIONS}
        value={sort}
        onChange={setSort}
        onClose={() => setSortOpen(false)}
      />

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
