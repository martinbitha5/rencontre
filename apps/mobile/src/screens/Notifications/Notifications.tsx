import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, type Href } from 'expo-router';
import { useRouter } from '@/hooks/useRouter';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  getLikers,
  getMyNotifications,
  getProfileViews,
  markActivitySeen,
  markAllNotificationsRead,
  type UserNotification,
} from '@/services/api';
import { Photo } from '@/components/Photo';
import { ProfileDetailModal } from '@/components/ProfileDetailModal';
import { SortButton, SortSheet, type SortOption } from '@/components/SortSheet';
import { LikesTeaserRow } from '@/components/LikesTeaserRow';
import { VerifiedBadge } from '@/components/ui';
import { colors } from '@/theme';
import { cacheGet, cacheSet } from '@/utils/cache';
import { haptic } from '@/utils/haptics';
import { safeBack } from '@/utils/safeBack';
import { clearUnreadNotices } from '@/utils/noticeSignal';
import { toggleFavorite, useFavoriteIds } from '@/utils/favoritesStore';
import type { Liker, ProfileView, ViewableProfile } from '@/types';
import { styles } from './Notifications.styles';

// Notifications, ouvertes depuis la cloche de Discussions (et par le
// toucher d'un push de l'équipe Zola). Trois sortes de lignes :
//   - les likes reçus : photo nette et point rouge, vers la page Likes ;
//   - les visites de profil (24 h) : avatar, prénom 👋, « A vu votre
//     profil », étoile favori ; toucher ouvre la fiche ;
//   - les messages de l'équipe sur le compte (photo retirée, vérification…).
// Ouvrir l'écran marque tout comme lu ; le point reste visible pendant la
// visite.

type SortKey = 'recent' | 'unread' | 'views';
const SORT_OPTIONS: SortOption<SortKey>[] = [
  { key: 'recent', label: 'Les plus récentes', icon: 'time-outline' },
  { key: 'unread', label: 'Non lues d’abord', icon: 'mail-unread-outline' },
  { key: 'views', label: 'Visites de profil d’abord', icon: 'eye-outline' },
];

// Icône de chaque message de l'équipe : le sujet (photo, compte,
// signalement…) en grand, et quand il le faut un petit badge en coin qui dit
// ce qui lui est arrivé (✕ retiré ou refusé, ✓ validé). La vérification
// réussie montre le vrai badge bleu, celui qui s'affiche sur le profil.
type Tone = 'rose' | 'green' | 'orange' | 'red' | 'blue' | 'grey';
type IonName = keyof typeof Ionicons.glyphMap;
interface NoticeLook {
  icon: IonName | 'verified';
  tone: Tone;
  badge?: { icon: IonName; color: string };
}
const BADGE_RED = '#dc2626';
const BADGE_GREEN = '#16a34a';
const ICONS: Record<string, NoticeLook> = {
  // Une photo retirée : la photo, barrée d'une croix.
  photo_removed: { icon: 'image', tone: 'orange', badge: { icon: 'close-circle', color: BADGE_RED } },
  // Le badge bleu, tel qu'il apparaît désormais sur le profil.
  verification_approved: { icon: 'verified', tone: 'blue' },
  // Le selfie de vérification, refusé.
  verification_rejected: { icon: 'person-circle', tone: 'orange', badge: { icon: 'close-circle', color: BADGE_RED } },
  // Un avertissement : le triangle, en rouge.
  warning: { icon: 'warning', tone: 'red' },
  // Le compte rouvert : le cadenas ouvert.
  account_restored: { icon: 'lock-open', tone: 'green' },
  // Mode Invisible : l'oeil barré quand il s'active, l'oeil ouvert quand le
  // profil redevient visible.
  incognito_granted: { icon: 'eye-off', tone: 'rose' },
  incognito_revoked: { icon: 'eye', tone: 'grey' },
  // Un signalement traité : le drapeau du signalement, coché.
  report_reviewed: { icon: 'flag', tone: 'rose', badge: { icon: 'checkmark-circle', color: BADGE_GREEN } },
};
const DEFAULT_LOOK: NoticeLook = { icon: 'notifications', tone: 'rose' };

function when(iso: string): string {
  const d = new Date(iso);
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return 'À l’instant';
  if (mins < 60) return `Il y a ${mins} min`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `Il y a ${hours} h`;
  const days = Math.round(hours / 24);
  if (days < 7) return days === 1 ? 'Hier' : `Il y a ${days} jours`;
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
}

type Row =
  | { kind: 'likes'; key: string; count: number; photo: string | null }
  | { kind: 'view'; key: string; v: ProfileView; at: string; unread: boolean }
  | { kind: 'notice'; key: string; n: UserNotification; at: string; unread: boolean };

const ViewRow = React.memo(function ViewRow({
  v,
  favorite,
  onOpen,
}: {
  v: ProfileView;
  favorite: boolean;
  onOpen: (p: ViewableProfile) => void;
}) {
  const photo = v.photos?.[0]?.path;
  return (
    <Pressable
      onPress={() => onOpen(v)}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      accessibilityRole="button"
    >
      {photo ? (
        <Photo path={photo} style={styles.avatar} contentFit="cover" recyclingKey={photo} />
      ) : (
        <View style={[styles.avatar, styles.avatarFallback]}>
          <Text style={styles.avatarLetter}>{v.display_name?.[0]?.toUpperCase() ?? '?'}</Text>
        </View>
      )}
      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={1}>
          {v.display_name} 👋
        </Text>
        <Text style={styles.sub} numberOfLines={1}>
          A vu votre profil · {when(v.viewed_at)}
        </Text>
      </View>
      <Pressable
        onPress={() => toggleFavorite(v.user_id)}
        hitSlop={12}
        style={styles.star}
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

export default function Notifications() {
  const router = useRouter();
  const favorites = useFavoriteIds();
  const [items, setItems] = useState<UserNotification[] | null>(null);
  const [views, setViews] = useState<ProfileView[]>([]);
  const [likers, setLikers] = useState<Liker[]>([]);
  // Instant de l'ouverture : ce qui est arrivé après la dernière visite
  // (read_at vide, ou vue plus récente que la dernière ouverture) garde son
  // point pendant toute la visite.
  const [lastOpen, setLastOpen] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [sort, setSort] = useState<SortKey>('recent');
  const [sortOpen, setSortOpen] = useState(false);
  const [preview, setPreview] = useState<ViewableProfile | null>(null);

  useEffect(() => {
    cacheGet<string>('notifications-opened-at').then((at) => {
      setLastOpen(at ?? '');
      cacheSet('notifications-opened-at', new Date().toISOString());
    });
    cacheGet<Liker[]>('likers').then((c) => c && setLikers((p) => (p.length ? p : c)));
  }, []);

  const load = useCallback(async () => {
    const [list, v, l] = await Promise.all([
      getMyNotifications().catch(() => null),
      getProfileViews().catch(() => null),
      getLikers().catch(() => null),
    ]);
    if (v) setViews(v);
    if (l) {
      setLikers(l);
      cacheSet('likers', l);
    }
    if (list) {
      setItems(list);
      if (list.some((n) => !n.read_at)) markAllNotificationsRead().catch(() => {});
    } else {
      setItems((prev) => prev ?? []);
    }
    clearUnreadNotices();
    // Les visites sont lues ici aussi : la pastille de la cloche (et celle
    // de la page Vues d'Activité) retombe.
    markActivitySeen('views').catch(() => {});
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const rows = useMemo<Row[]>(() => {
    const isNew = (at: string) => lastOpen !== null && (!lastOpen || at > lastOpen);
    const list: Row[] = [
      ...views.map(
        (v): Row => ({ kind: 'view', key: `v:${v.user_id}`, v, at: v.viewed_at, unread: isNew(v.viewed_at) }),
      ),
      ...(items ?? []).map(
        (n): Row => ({ kind: 'notice', key: `n:${n.id}`, n, at: n.created_at, unread: !n.read_at }),
      ),
    ];
    const rank = (r: Row) =>
      sort === 'unread'
        ? r.kind !== 'likes' && r.unread
          ? 0
          : 1
        : sort === 'views'
          ? r.kind === 'view'
            ? 0
            : 1
          : 0;
    const at = (r: Row) => (r.kind === 'likes' ? '' : r.at);
    list.sort((a, b) => rank(a) - rank(b) || (at(a) < at(b) ? 1 : at(a) > at(b) ? -1 : 0));
    // Les likes restent en tête, comme sur la liste des Discussions.
    return likers.length
      ? [
          { kind: 'likes', key: 'likes', count: likers.length, photo: likers[0]?.photos?.[0]?.path ?? null },
          ...list,
        ]
      : list;
  }, [views, items, likers, sort, lastOpen]);

  const openLikes = useCallback(() => {
    router.navigate({ pathname: '/(tabs)/likes', params: { section: 'likers' } });
  }, [router]);

  const renderItem = useCallback(
    ({ item }: { item: Row }) => {
      if (item.kind === 'likes') {
        return <LikesTeaserRow count={item.count} photo={item.photo} onPress={openLikes} />;
      }
      if (item.kind === 'view') {
        return <ViewRow v={item.v} favorite={favorites.has(item.v.user_id)} onOpen={setPreview} />;
      }
      const n = item.n;
      const look = ICONS[n.type] ?? DEFAULT_LOOK;
      return (
        <Pressable
          style={({ pressed }) => [styles.row, pressed && n.url && styles.rowPressed]}
          disabled={!n.url}
          onPress={() => {
            if (!n.url) return;
            haptic.tap();
            router.push(n.url as Href);
          }}
        >
          <View style={[styles.icon, styles[`tone_${look.tone}`]]}>
            {look.icon === 'verified' ? (
              <VerifiedBadge size={32} />
            ) : (
              <Ionicons name={look.icon} size={28} color={styles[`ink_${look.tone}`].color} />
            )}
            {look.badge && (
              <View style={styles.cornerBadge}>
                <Ionicons name={look.badge.icon} size={20} color={look.badge.color} />
              </View>
            )}
            {item.unread && <View style={styles.redDot} />}
          </View>
          <View style={styles.body}>
            <Text style={styles.name} numberOfLines={2}>
              {n.title}
            </Text>
            <Text style={styles.text}>{n.body}</Text>
            <Text style={styles.time}>{when(n.created_at)}</Text>
          </View>
          {n.url ? <Ionicons name="chevron-forward" size={18} color={colors.textMuted} /> : null}
        </Pressable>
      );
    },
    [favorites, openLikes, router],
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Pressable
          onPress={() => safeBack(router)}
          style={styles.back}
          accessibilityRole="button"
          accessibilityLabel="Retour"
        >
          <Ionicons name="chevron-back" size={28} color={colors.primaryDeep} />
        </Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>
          Notifications
        </Text>
        <View style={styles.back} />
      </View>
      <View style={styles.sortRow}>
        <SortButton onPress={() => setSortOpen(true)} />
      </View>
      {items === null ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(r) => r.key}
          renderItem={renderItem}
          initialNumToRender={12}
          windowSize={9}
          contentContainerStyle={rows.length ? styles.list : styles.emptyWrap}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <View style={styles.emptyIcon}>
                <Ionicons name="notifications-outline" size={30} color={colors.primary} />
              </View>
              <Text style={styles.emptyTitle}>Rien de nouveau</Text>
              <Text style={styles.emptyText}>
                Tes likes, les visites de ton profil et les messages de l’équipe Zola arriveront ici.
              </Text>
            </View>
          }
        />
      )}

      <SortSheet
        visible={sortOpen}
        options={SORT_OPTIONS}
        value={sort}
        onChange={setSort}
        onClose={() => setSortOpen(false)}
      />
      <ProfileDetailModal profile={preview} onClose={() => setPreview(null)} />
    </SafeAreaView>
  );
}
