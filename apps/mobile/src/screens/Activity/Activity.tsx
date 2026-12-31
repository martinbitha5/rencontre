import { Ionicons } from '@expo/vector-icons';

import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useRouter } from '@/hooks/useRouter';
import { useLatestTap } from '@/hooks/useLatestTap';
import React, { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  getFavorites,
  getLikers,
  getMyMatches,
  getProfileView,
  getProfileViews,
  likeBack,
  markActivitySeen,
  markMessagesRead,
  removeFavorite,
  sendSwipe,
  unmatch,
} from '@/services/api';
import { InsufficientCoinsModal } from '@/components/coins';
import { DirectMessageModal } from '@/components/DirectMessageModal';
import { Mascot, type MascotVariant } from '@/components/mascot';
import { ProfileDetailModal } from '@/components/ProfileDetailModal';
import { ReplyModal } from './ReplyModal';
import { Centered, VerifiedBadge } from '@/components/ui';
import { PAYMENTS_ENABLED } from '@/config/features';
import { useAuth } from '@/providers/auth';
import { cacheGet, cacheSet } from '@/utils/cache';
import { prefetchPhotos } from '@/utils/preload';
import { badgeLabel, useBadges } from '@/utils/badgeSignal';
import { setFavoriteFlag, toggleFavorite, useFavoriteIds } from '@/utils/favoritesStore';
import { haptic } from '@/utils/haptics';
import { useWallet } from '@/providers/wallet';
import { likeLimitMessage } from '@/utils/likeLimit';
import { colors } from '@/theme';
import { styles } from './Activity.styles';
import {
  activeLabel,
  ageFromBirthDate,
  timeAgo,
  type DirectMessageResult,
  type FavoriteProfile,
  type Liker,
  type MatchSummary,
  type ProfileView,
  type ViewableProfile,
} from '@/types';
import { Photo } from '@/components/Photo';
import { showMatch } from '@/components/MatchCelebration';

// Fermeture de la fiche profil (Modal) avant l'écran de match.
const DETAIL_CLOSE_MS = 350;

// L'onglet Activité regroupe tout ce qui bouge autour
// de ton profil : les demandes de message reçues, tes favoris, et les likes.
type Section = 'requests' | 'favorites' | 'likers' | 'views';

// L'ordre des pages du pager, identique à celui des onglets du bandeau. On
// navigue au doigt (balayage horizontal) comme au toucher des onglets, les
// deux restent synchronisés par l'index de page.
const SECTIONS: Section[] = ['requests', 'likers', 'views', 'favorites'];

// Bleu des deux coches d'un message lu, le repère que tout le monde connaît.
const READ_BLUE = '#34B7F1';

// État vide centré : la licorne mascotte de Zola, avec le badge propre à
// chaque page (bulle, cœur, œil, étoile), texte gris en dessous.
function EmptyState({
  variant,
  text,
}: {
  variant: MascotVariant;
  text: string;
}) {
  return (
    <Centered>
      <View style={styles.emptyMascot}>
        <Mascot variant={variant} size={190} />
      </View>
      <Text style={styles.emptyText}>{text}</Text>
    </Centered>
  );
}

// Hauteur fixe d'une rangée (64 d'avatar + 2 × 10 de marge) : la liste
// connaît la position de chaque ligne sans la mesurer (getItemLayout), le
// défilement et le saut vers une page restent fluides.
const ROW_H = 84;
// Marge latérale de la rangée d'onglets (le trait se calcule dessus).
const TABS_PAD = 12;
const rowLayout = (_: unknown, index: number) => ({ length: ROW_H, offset: ROW_H * index, index });

// Réglages communs des listes : rendu par petits paquets, lignes hors écran
// détachées, rien de plus que ce que l'écran montre.
// Grille des likes reçus : marges et espace entre les deux colonnes.
const LIKER_GRID_PAD = 16;
const LIKER_GRID_GAP = 12;

const LIST_PERF = {
  initialNumToRender: 10,
  maxToRenderPerBatch: 8,
  windowSize: 7,
  removeClippedSubviews: true,
  getItemLayout: rowLayout,
} as const;

// Fonction stable qui appelle toujours la dernière version de `fn` : les
// rangées mémoïsées reçoivent des poignées qui ne changent jamais
// d'identité, un état qui bouge ailleurs ne les redessine pas.
function useStable<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
  const ref = useRef(fn);
  useEffect(() => {
    ref.current = fn;
  });
  return useCallback((...args: A) => ref.current(...args), []);
}

// Avatar rond des rangées : photo ou initiale, badge bleu certifié qui mord
// sur le coin quand le profil est vérifié. Même gabarit que Discussions.
function RowAvatar({
  path,
  name,
  verified,
  dot,
}: {
  path?: string | null;
  name?: string | null;
  verified?: boolean;
  dot?: boolean;
}) {
  return (
    <View>
      {path ? (
        <Photo path={path} style={styles.rowAvatar} contentFit="cover" recyclingKey={path} />
      ) : (
        <View style={[styles.rowAvatar, styles.noPhoto]}>
          <Text style={styles.rowAvatarLetter}>{name?.[0]?.toUpperCase() ?? '?'}</Text>
        </View>
      )}
      {dot && <View style={styles.rowDot} />}
      {verified && (
        <View style={styles.rowBadge}>
          <VerifiedBadge size={18} />
        </View>
      )}
    </View>
  );
}

// Ligne de sous-titre d'une rangée : ville et moment, séparés d'un point.
function subLine(...parts: (string | null | undefined | false)[]): string {
  return parts.filter(Boolean).join(' · ');
}

// En-tête discret d'une page : ce qu'elle contient, en une ligne grise.
function PageCaption({ text }: { text: string }) {
  return <Text style={styles.pageCaption}>{text}</Text>;
}

// Étoile favori à droite d'une rangée.
function StarButton({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={12}
      style={({ pressed }) => [styles.starBtn, pressed && { transform: [{ scale: 0.85 }] }]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons name={on ? 'star' : 'star-outline'} size={26} color={on ? colors.gold : colors.textMuted} />
    </Pressable>
  );
}

const RequestRow = React.memo(function RequestRow({
  item,
  onProfile,
  onReply,
}: {
  item: MatchSummary;
  onProfile: (m: MatchSummary) => void;
  onReply: (m: MatchSummary) => void;
}) {
  // Une invitation reçue se LIT ici ; elle ne mène pas à l'écran de
  // conversation : c'est la réponse qui crée le match. La rangée ouvre la
  // fiche, la pilule ouvre le composeur.
  return (
    <Pressable
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      onPress={() => onProfile(item)}
      accessibilityRole="button"
      accessibilityLabel={`Voir le profil de ${item.display_name}`}
    >
      <RowAvatar
        path={item.photo_path}
        name={item.display_name}
        verified={item.is_verified}
        dot={item.unread_count > 0}
      />
      <View style={styles.rowBody}>
        <View style={styles.rowTitleLine}>
          <Text style={styles.rowName} numberOfLines={1}>
            {item.display_name}
          </Text>
          <Text style={styles.rowTime}>{timeAgo(item.last_message_at ?? item.matched_at)}</Text>
        </View>
        <Text style={styles.rowSub} numberOfLines={1}>
          {item.last_message ?? 'Nouveau message'}
        </Text>
      </View>
      <Pressable
        style={({ pressed }) => [styles.accentPill, pressed && { opacity: 0.8 }]}
        onPress={() => onReply(item)}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={`Répondre à ${item.display_name}`}
      >
        <Text style={styles.accentPillText}>Répondre</Text>
      </Pressable>
    </Pressable>
  );
});

const SentCard = React.memo(function SentCard({
  item,
  onProfile,
  onWithdraw,
}: {
  item: MatchSummary;
  onProfile: (m: MatchSummary) => void;
  onWithdraw: (m: MatchSummary) => void;
}) {
  const read = item.sent_read === true;
  // Carte volontairement INERTE : un DM parti se consulte, il ne s'ouvre pas.
  // Le nom mène à la FICHE, jamais à la conversation ; seule « Retirer »
  // agit sur l'invitation.
  return (
    <View style={styles.sentCard}>
      <Pressable
        style={({ pressed }) => [styles.sentHead, pressed && { opacity: 0.6 }]}
        onPress={() => onProfile(item)}
        accessibilityRole="button"
        accessibilityLabel={`Voir le profil de ${item.display_name}`}
      >
        <RowAvatar path={item.photo_path} name={item.display_name} verified={item.is_verified} />
        <View style={styles.rowBody}>
          <Text style={styles.rowName} numberOfLines={1}>
            {item.display_name}
          </Text>
          <Text style={styles.rowSub}>Envoyé {timeAgo(item.last_message_at ?? item.matched_at)}</Text>
        </View>
      </Pressable>
      <View style={styles.sentBubble}>
        <Text style={styles.sentBubbleText}>{item.last_message ?? 'Message envoyé'}</Text>
      </View>
      <View style={styles.sentFooter}>
        <View style={styles.sentWaiting} accessibilityLabel={read ? 'Message lu' : 'Message reçu'}>
          <Ionicons name="checkmark-done" size={17} color={read ? READ_BLUE : colors.textMuted} />
          <Text style={[styles.sentStatusText, read && { color: READ_BLUE }]} numberOfLines={1}>
            {read ? 'Message lu' : 'Message reçu'}
          </Text>
        </View>
        <Pressable
          style={({ pressed }) => [styles.withdrawBtn, pressed && { opacity: 0.6 }]}
          onPress={() => onWithdraw(item)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`Retirer le message envoyé à ${item.display_name}`}
        >
          <Ionicons name="trash-outline" size={16} color={colors.danger} />
          <Text style={styles.withdrawText}>Retirer</Text>
        </Pressable>
      </View>
    </View>
  );
});

// Carte d'un like reçu, en grille de deux colonnes : la photo d'abord
// (portrait 3:4, nette), le prénom et l'âge posés en bas sur un dégradé
// sombre, la ville et le moment du like en dessous. Pas de cœur sur la
// carte : on like en retour depuis la fiche complète, qui s'ouvre au toucher
// (on regarde la personne avant de répondre).
const LikerCard = React.memo(function LikerCard({
  item,
  cardWidth,
  onOpen,
}: {
  item: Liker;
  cardWidth: number;
  onOpen: (l: Liker) => void;
}) {
  const path = item.photos?.[0]?.path;
  return (
    <Pressable
      style={({ pressed }) => [
        styles.likerCard,
        { width: cardWidth, height: Math.round((cardWidth * 4) / 3) },
        pressed && { opacity: 0.9 },
      ]}
      onPress={() => onOpen(item)}
      accessibilityRole="button"
      accessibilityLabel={`${item.display_name}, ${ageFromBirthDate(item.birth_date)}, t’a liké ${timeAgo(item.liked_at)}`}
    >
      {path ? (
        <Photo path={path} style={StyleSheet.absoluteFill} contentFit="cover" recyclingKey={path} />
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.noPhoto]}>
          <Text style={styles.likerCardLetter}>{item.display_name?.[0]?.toUpperCase() ?? '?'}</Text>
        </View>
      )}
      <LinearGradient
        colors={['transparent', 'rgba(0,0,0,0.72)']}
        style={styles.likerCardShade}
        pointerEvents="none"
      />
      <View style={styles.likerCardInfo} pointerEvents="none">
        <View style={styles.likerCardNameLine}>
          <Text style={styles.likerCardName} numberOfLines={1}>
            {item.display_name.trim().split(/\s+/)[0]}, {ageFromBirthDate(item.birth_date)}
          </Text>
          {item.is_verified && <VerifiedBadge size={16} />}
        </View>
        <Text style={styles.likerCardSub} numberOfLines={1}>
          {subLine(item.city_name, timeAgo(item.liked_at))}
        </Text>
      </View>
    </Pressable>
  );
});

const ViewRow = React.memo(function ViewRow({
  item,
  favorite,
  onOpen,
  onStar,
}: {
  item: ProfileView;
  favorite: boolean;
  onOpen: (v: ProfileView) => void;
  onStar: (v: ProfileView) => void;
}) {
  return (
    <Pressable
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      onPress={() => onOpen(item)}
      accessibilityRole="button"
    >
      <RowAvatar path={item.photos?.[0]?.path} name={item.display_name} verified={item.is_verified} />
      <View style={styles.rowBody}>
        <Text style={styles.rowName} numberOfLines={1}>
          {item.display_name}, {ageFromBirthDate(item.birth_date)} 👋
        </Text>
        <Text style={styles.rowSub} numberOfLines={1}>
          {subLine('A vu ton profil', timeAgo(item.viewed_at))}
        </Text>
      </View>
      <StarButton
        on={favorite}
        label={favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
        onPress={() => onStar(item)}
      />
    </Pressable>
  );
});

const FavoriteRow = React.memo(function FavoriteRow({
  item,
  onOpen,
  onRemove,
}: {
  item: FavoriteProfile;
  onOpen: (f: FavoriteProfile) => void;
  onRemove: (f: FavoriteProfile) => void;
}) {
  const online = activeLabel(item.last_active_at);
  return (
    <Pressable
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      onPress={() => onOpen(item)}
      accessibilityRole="button"
    >
      <RowAvatar path={item.photos?.[0]?.path} name={item.display_name} verified={item.is_verified} />
      <View style={styles.rowBody}>
        <Text style={styles.rowName} numberOfLines={1}>
          {item.display_name}, {ageFromBirthDate(item.birth_date)}
        </Text>
        <View style={styles.onlineRow}>
          {online === 'En ligne' && <View style={styles.onlineDot} />}
          <Text style={styles.rowSub} numberOfLines={1}>
            {subLine(item.city_name, online)}
          </Text>
        </View>
      </View>
      <StarButton on label="Retirer des favoris" onPress={() => onRemove(item)} />
    </Pressable>
  );
});

export default function Activity() {
  const router = useRouter();
  const beginTap = useLatestTap();
  const { session } = useAuth();
  const myId = session?.user.id;
  const { wallet, costs, likeQuota, apply, consumeLike, refresh: refreshWallet } = useWallet();

  // Limite du jour atteinte : à un compte non vérifié, la vérification est la
  // sortie (gratuite) ; à un compte vérifié, c'est demain. Même message partout
  // (utils/likeLimit) pour que la règle s'apprenne d'un seul coup.
  const promptVerification = (limit: number, kind?: 'like_back') => {
    const msg = likeLimitMessage(likeQuota, limit, kind);
    Alert.alert(
      msg.title,
      msg.text,
      msg.canVerify
        ? [
            { text: 'Faire vérifier', onPress: () => router.push('/verify-profile') },
            { text: 'Plus tard', style: 'cancel' },
          ]
        : [{ text: 'OK', style: 'cancel' }],
    );
  };
  // Ouverture sur les DMs : c'est la section la plus consultée, elle prime
  // sur les likes.
  const [section, setSection] = useState<Section>('requests');
  const badges = useBadges();

  // Ouvrir la page Likes ou Vues (onglet Activité à l'écran) remet sa
  // pastille à zéro côté serveur.
  useFocusEffect(
    useCallback(() => {
      if (section === 'likers') markActivitySeen('likes').catch(() => {});
      else if (section === 'views') markActivitySeen('views').catch(() => {});
    }, [section]),
  );
  // DMs : demandes reçues / invitations envoyées (l'option payante).
  // Les deux vues vivent ici, dans Activité.
  const [dmView, setDmView] = useState<'received' | 'sent'>('received');
  const [requests, setRequests] = useState<MatchSummary[]>([]);
  const [sent, setSent] = useState<MatchSummary[]>([]);
  const [likers, setLikers] = useState<Liker[]>([]);
  const [favorites, setFavorites] = useState<FavoriteProfile[]>([]);
  const [views, setViews] = useState<ProfileView[]>([]);
  const [viewDetail, setViewDetail] = useState<ProfileView | null>(null);
  const [loading, setLoading] = useState(true);
  const [likerDetail, setLikerDetail] = useState<Liker | null>(null);
  const [favoriteDetail, setFavoriteDetail] = useState<FavoriteProfile | null>(null);
  const [dmTarget, setDmTarget] = useState<FavoriteProfile | null>(null);
  // Fiche d'où vient la feuille de message. Fermer la feuille sans envoyer
  // (Retour Android, croix) rouvre cette fiche, avec ses boutons Discuter et
  // Liker, au lieu de renvoyer à la liste.
  const dmFromProfile = useRef<FavoriteProfile | null>(null);
  const [insufficientCost, setInsufficientCost] = useState<number | null>(null);
  // Fiche de l'autre personne d'un DM. MatchSummary ne porte que le nom, la
  // photo et le badge : la fiche complète se demande au serveur.
  const [sentDetail, setSentDetail] = useState<ViewableProfile | null>(null);
  // Invitation reçue à laquelle on est en train de répondre.
  const [replyTarget, setReplyTarget] = useState<MatchSummary | null>(null);
  const [busy, setBusy] = useState(false);

  // Affichage immédiat depuis le cache local, le réseau corrige ensuite.
  useEffect(() => {
    cacheGet<{
      likers: Liker[];
      favorites: FavoriteProfile[];
      requests: MatchSummary[];
      sent?: MatchSummary[];
      views?: ProfileView[];
    }>('activity').then((cached) => {
      if (cached) {
        setLikers((prev) => (prev.length ? prev : cached.likers));
        setFavorites((prev) => (prev.length ? prev : cached.favorites));
        setRequests((prev) => (prev.length ? prev : cached.requests));
        setSent((prev) => (prev.length ? prev : cached.sent ?? []));
        setViews((prev) => (prev.length ? prev : cached.views ?? []));
        setLoading(false);
      }
    });
  }, []);

  // Chargement des listes, réutilisé au focus de l'écran et après un envoi
  // de DM (sinon la vue Envoyés reste sur son ancien état).
  const reloadActivity = useCallback(async () => {
    const [likersData, favoritesData, matchesData, viewsData] = await Promise.all([
      getLikers(),
      getFavorites(),
      getMyMatches(),
      getProfileViews(),
    ]);
    setLikers(likersData);
    setFavorites(favoritesData);
    setViews(viewsData);
    // Demandes = invitations DM reçues ; Envoyés = celles que J'AI initiées
    // (l'option payante). Les deux vivent ici, pas dans Discussions : une
    // invitation sans réponse n'est pas encore une conversation.
    const requestsData = matchesData.filter(
      (m) => m.status === 'pending' && m.initiated_by && m.initiated_by !== myId,
    );
    const sentData = matchesData.filter(
      (m) => m.status === 'pending' && m.initiated_by === myId,
    );
    setRequests(requestsData);
    setSent(sentData);
    cacheSet('activity', {
      likers: likersData,
      favorites: favoritesData,
      requests: requestsData,
      sent: sentData,
      views: viewsData,
    });
    // Les photos des quatre listes partent en cache tout de suite : balayer
    // vers un onglet voisin montre des vignettes déjà chargées.
    prefetchPhotos([
      ...likersData.map((l) => l.photos?.[0]?.path),
      ...favoritesData.map((f) => f.photos?.[0]?.path),
      ...viewsData.map((v) => v.photos?.[0]?.path),
      ...requestsData.map((r) => r.photo_path),
      ...sentData.map((s) => s.photo_path),
    ]);
  }, [myId]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      reloadActivity()
        .catch(() => {
          // listes vides en cas d'erreur réseau
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
      return () => {
        cancelled = true;
      };
    }, [reloadActivity]),
  );

  // Les invitations reçues se lisent dans la liste des DMs reçus, pas dans une
  // conversation. Dès que cette liste est à l'écran, leurs messages comptent
  // comme lus : chez l'expéditeur, les deux coches passent au bleu. Une
  // invitation ne porte qu'un message, elle n'est donc signalée qu'une fois.
  const markedRead = useRef(new Set<string>());
  useFocusEffect(
    useCallback(() => {
      if (section !== 'requests' || dmView !== 'received') return;
      for (const r of requests) {
        if (markedRead.current.has(r.match_id)) continue;
        markedRead.current.add(r.match_id);
        markMessagesRead(r.match_id).catch(() => markedRead.current.delete(r.match_id));
      }
    }, [section, dmView, requests]),
  );

  // Un profil bloqué ou signalé disparaît de toutes les listes d'un coup :
  // le serveur l'a déjà retiré, l'écran se met au diapason sans recharger.
  const dropBlocked = useCallback((id: string) => {
    setLikers((l) => l.filter((x) => x.user_id !== id));
    setViews((v) => v.filter((x) => x.user_id !== id));
    setFavorites((f) => f.filter((x) => x.user_id !== id));
  }, []);

  // Fiche de l'autre personne d'un DM, reçu comme envoyé. Consultation et
  // rien d'autre : la modale s'ouvre SANS action d'écriture, ni like ni
  // message. Regarder quelqu'un et lui écrire sont deux choses distinctes,
  // et seule la seconde passe par la règle du DM.
  const openMatchProfile = async (item: MatchSummary) => {
    const isCurrent = beginTap();
    try {
      const profile = await getProfileView(item.other_user_id);
      if (profile && isCurrent()) setSentDetail(profile);
    } catch {
      // profil indisponible : on ne bloque pas l'écran pour autant
    }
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

  const doLikeBack = async (liker: Liker) => {
    if (busy) return;
    setBusy(true);
    try {
      const result = await likeBack(liker.user_id);
      if (result.status === 'insufficient_coins') {
        apply({ balance: result.balance });
        setLikerDetail(null);
        setInsufficientCost(result.cost);
        return;
      }
      if (typeof result.balance === 'number') apply({ balance: result.balance });
      setLikerDetail(null);
      setLikers((prev) => prev.filter((l) => l.user_id !== liker.user_id));
      // Match créé : le profil sort aussi des favoris, la conversation prend le relais.
      setFavorites((prev) => prev.filter((f) => f.user_id !== liker.user_id));
      showMatch({
        matchId: result.match_id,
        otherUserId: liker.user_id,
        name: liker.display_name,
        photoPath: liker.photos?.[0]?.path ?? null,
        delayMs: DETAIL_CLOSE_MS,
      });
    } catch (error) {
      // Limite des likes en retour du jour (migration 115) : le serveur
      // répond par une exception, le nombre est dans `details`.
      const err = error as { message?: string; details?: string } | null;
      if (err?.message === 'like_back_limit') {
        setLikerDetail(null);
        const limit = Number(err.details);
        promptVerification(
          Number.isFinite(limit) && limit > 0
            ? limit
            : likeQuota.verified
              ? (likeQuota.verifiedLikeBackLimit ?? 10)
              : 5,
          'like_back',
        );
        return;
      }
      Alert.alert('Erreur', "Impossible de liker ce profil pour l'instant.");
    } finally {
      setBusy(false);
    }
  };

  // Like classique depuis les favoris (le profil est encore dans le pool).
  const likeFavorite = async (profile: FavoriteProfile) => {
    if (busy) return;
    setBusy(true);
    try {
      const result = await sendSwipe(profile.user_id, true);
      setFavoriteDetail(null);
      if (result.status === 'limit_reached') {
        promptVerification(result.limit, result.kind);
        return;
      }
      consumeLike();
      // Like envoyé : le favori libère sa place (le serveur l'a déjà retiré,
      // migration 070), match ou pas.
      setFavorites((prev) => prev.filter((f) => f.user_id !== profile.user_id));
      if (result.status === 'match') {
        setLikers((prev) => prev.filter((l) => l.user_id !== profile.user_id));
        showMatch({
          matchId: result.match_id,
          otherUserId: profile.user_id,
          name: profile.display_name,
          photoPath: profile.photos?.[0]?.path ?? null,
          delayMs: DETAIL_CLOSE_MS,
        });
      } else {
        Alert.alert('Like envoyé', `Si ${profile.display_name} te like aussi, c'est un match.`);
      }
    } catch {
      Alert.alert('Erreur', "Impossible de liker ce profil pour l'instant.");
    } finally {
      setBusy(false);
    }
  };

  // Corbeille d'un DM envoyé : l'invitation est retirée pour les deux côtés
  // (le match pending se ferme). Optimiste, avec retour arrière si le serveur
  // refuse. Les pièces dépensées ne sont pas remboursées.
  const withdrawDm = (item: MatchSummary) => {
    Alert.alert(
      "Supprimer l'invitation",
      `Ton DM envoyé à ${item.display_name} sera retiré et ne sera plus visible.${
        PAYMENTS_ENABLED ? ' Les pièces utilisées ne sont pas remboursées.' : ''
      }`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: async () => {
            setSent((prev) => prev.filter((m) => m.match_id !== item.match_id));
            try {
              await unmatch(item.match_id);
            } catch {
              setSent((prev) =>
                prev.some((m) => m.match_id === item.match_id) ? prev : [item, ...prev],
              );
              Alert.alert('Erreur', "Impossible de supprimer l'invitation pour l'instant.");
            }
          },
        },
      ],
    );
  };

  const unfavorite = async (profile: FavoriteProfile) => {
    haptic.select();
    setFavorites((prev) => prev.filter((f) => f.user_id !== profile.user_id));
    setFavoriteFlag(profile.user_id, false);
    try {
      await removeFavorite(profile.user_id);
    } catch {
      setFavorites((prev) => [profile, ...prev]);
      setFavoriteFlag(profile.user_id, true);
    }
  };

  const onDmResult = (result: DirectMessageResult, target: { user_id: string; display_name: string }) => {
    setDmTarget(null);
    dmFromProfile.current = null;
    if (result.status === 'insufficient_coins') {
      apply({ balance: result.balance });
      setInsufficientCost(result.cost);
      return;
    }
    // Un DM était déjà parti vers cette personne : le serveur a refusé sans
    // rien débiter. C'est le cas atteignable depuis Vues, Favoris ou J'aime,
    // où la fiche d'un profil déjà contacté reste ouvrable.
    if (result.status === 'already_sent') {
      apply({ balance: result.balance });
      Alert.alert(
        'Message déjà envoyé',
        `Tu as déjà écrit à ${target.display_name}. Retrouve ton message dans DMs, partie Envoyés — tu pourras lui répondre dès qu’elle aura répondu.`,
      );
      return;
    }
    if (wallet) {
      apply({
        balance: result.balance,
        free_dms_used: wallet.free_dm_quota - result.free_dms_left,
      });
    } else {
      refreshWallet();
    }
    // DM parti : la personne quitte les favoris (retirée côté serveur par la
    // migration 070), sa place se libère.
    setFavorites((prev) => prev.filter((f) => f.user_id !== target.user_id));
    // La vue Envoyés doit refléter le DM tout de suite, sans attendre un
    // retour sur l'écran.
    reloadActivity().catch(() => {});
    Alert.alert(
      'Message envoyé',
      result.already_matched
        ? `Vous êtes déjà en match avec ${target.display_name} : ton message est parti dans votre conversation, retrouve-la dans Messages.`
        : `${target.display_name} recevra ton message. Retrouve ton invitation dans DMs, partie Envoyés.`,
    );
  };

  // ------------------------------------------------------------------
  // Pager : les quatre pages défilent au balayage horizontal. Toucher un
  // onglet fait défiler le pager au même endroit ; à la fin d'un balayage,
  // l'onglet actif se cale sur la page affichée.
  // ------------------------------------------------------------------
  const { width } = useWindowDimensions();
  const pagerRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const didInitScroll = useRef(false);
  const { section: wanted } = useLocalSearchParams<{ section?: string }>();
  // Page à montrer à la première mise en page, et pager caché tant qu'il n'y
  // est pas (ouverture directe sur Likes).
  const startSection = useRef<Section | null>(null);
  const [pagerPlaced, setPagerPlaced] = useState(!wanted);

  const syncSection = useCallback((index: number) => {
    const next = SECTIONS[Math.max(0, Math.min(SECTIONS.length - 1, index))];
    setSection((prev) => (prev === next ? prev : next));
  }, []);

  // Défilement horizontal du pager, lu par le trait des onglets.
  const [scrollX] = useState(() => new Animated.Value(0));
  const favoriteIds = useFavoriteIds();
  // Poignées stables pour les rangées mémoïsées.
  const openMatchProfileS = useStable(openMatchProfile);
  const withdrawDmS = useStable(withdrawDm);
  const unfavoriteS = useStable(unfavorite);
  // Étoile d'une visite : le favori part au serveur, puis la page Favoris
  // se relit pour l'accueillir (ou le retirer).
  const starViewS = useStable((v: ProfileView) => {
    toggleFavorite(v.user_id).then(() =>
      getFavorites()
        .then(setFavorites)
        .catch(() => {}),
    );
  });

  const goToSection = (key: Section) => {
    haptic.select();
    setSection(key);
    pagerRef.current?.scrollTo({ x: SECTIONS.indexOf(key) * width, animated: true });
  };

  // Ouverture demandée depuis un autre écran (bulle « Likes » de
  // Discussions, ligne de likes des Notifications) : /likes?section=likers.
  // Le paramètre est consommé une fois, puis effacé, pour que revenir sur
  // l'onglet ne ramène pas de force sur cette page.
  useEffect(() => {
    if (loading || !wanted || !SECTIONS.includes(wanted as Section)) return;
    const key = wanted as Section;
    // La page se place tout de suite : DMs ne s'affiche pas avant.
    startSection.current = key;
    pagerRef.current?.scrollTo({ x: SECTIONS.indexOf(key) * width, animated: false });
    requestAnimationFrame(() => {
      setSection(key);
      setPagerPlaced(true);
    });
    router.setParams({ section: undefined });
  }, [wanted, loading, width, router]);

  if (loading) {
    return (
      <Centered>
        <ActivityIndicator size="large" color={colors.primary} />
      </Centered>
    );
  }

  const tabs: { key: Section; label: string; count: number }[] = [
    { key: 'requests', label: 'DMs', count: badges.requests },
    { key: 'likers', label: 'Likes', count: badges.likes },
    { key: 'views', label: 'Vues', count: badges.views },
    { key: 'favorites', label: 'Favoris', count: 0 },
  ];
  // Trait sous l'onglet actif : il suit le doigt pendant le balayage du
  // pager (Animated natif, aucun aller-retour JS), au lieu de sauter une
  // fois la page posée.
  const tabW = (width - TABS_PAD * 2) / tabs.length;
  const indicatorX = scrollX.interpolate({
    inputRange: [0, width * (tabs.length - 1)],
    outputRange: [0, tabW * (tabs.length - 1)],
    extrapolate: 'clamp',
  });
  const pageList = dmView === 'received' ? requests : sent;

  return (
    <SafeAreaView edges={['top']} style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Activité</Text>
        <View style={styles.tabs}>
          {tabs.map((t) => {
            const active = section === t.key;
            return (
              <Pressable
                key={t.key}
                style={styles.tab}
                onPress={() => goToSection(t.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                accessibilityLabel={t.count > 0 ? `${t.label}, ${t.count} nouveau(x)` : t.label}
              >
                <Text style={active ? styles.tabTextActive : styles.tabText}>{t.label}</Text>
                {t.count > 0 && (
                  <View style={styles.tabCount}>
                    <Text style={styles.tabCountText}>{badgeLabel(t.count)}</Text>
                  </View>
                )}
              </Pressable>
            );
          })}
          <Animated.View
            pointerEvents="none"
            style={[styles.tabIndicatorTrack, { width: tabW, transform: [{ translateX: indicatorX }] }]}
          >
            <View style={styles.tabIndicator} />
          </Animated.View>
        </View>
      </View>

      <View style={[styles.pagerWrap, !pagerPlaced && { opacity: 0 }]}>
        {/* Les quatre pages défilent au balayage horizontal ; toucher un
            onglet amène à la même page. Toutes restent montées : les listes
            sont déjà chargées, changer de page est instantané. */}
        <Animated.ScrollView
          ref={pagerRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
            useNativeDriver: true,
          })}
          // contentOffset initial n'est pas fiable sur Android : on cale la
          // page de départ à la première mise en page, sans animation.
          onLayout={() => {
            if (didInitScroll.current) return;
            didInitScroll.current = true;
            pagerRef.current?.scrollTo({
              x: SECTIONS.indexOf(startSection.current ?? section) * width,
              animated: false,
            });
          }}
          onMomentumScrollEnd={(e) => syncSection(Math.round(e.nativeEvent.contentOffset.x / width))}
        >
          {/* ---- DMs : Reçus / Envoyés ---- */}
          <View style={{ width }}>
            <View style={styles.dmSegmentWrap}>
              <View style={styles.dmSegment}>
                {(
                  [
                    { key: 'received', label: 'Reçus', n: requests.length },
                    { key: 'sent', label: 'Envoyés', n: sent.length },
                  ] as { key: 'received' | 'sent'; label: string; n: number }[]
                ).map((o) => {
                  const active = dmView === o.key;
                  return (
                    <Pressable
                      key={o.key}
                      style={[styles.dmSegmentItem, active && styles.dmSegmentItemActive]}
                      onPress={() => {
                        haptic.select();
                        setDmView(o.key);
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                    >
                      <Text style={[styles.dmSegmentText, active && styles.dmSegmentTextActive]}>
                        {o.label}
                        {o.n > 0 ? ` (${o.n})` : ''}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            {pageList.length === 0 ? (
              <EmptyState
                variant="dm"
                text={
                  dmView === 'received'
                    ? 'Lorsque d’autres profils t’enverront des DM, tu les verras ici.'
                    : 'Tu n’as pas encore envoyé de DM. Envoie des DM pour entrer rapidement en contact avec d’autres profils.'
                }
              />
            ) : dmView === 'received' ? (
              <FlatList
                data={requests}
                keyExtractor={(m) => m.match_id}
                style={styles.pageList}
                contentContainerStyle={styles.listContent}
                {...LIST_PERF}
                renderItem={({ item }) => (
                  <RequestRow item={item} onProfile={openMatchProfileS} onReply={setReplyTarget} />
                )}
              />
            ) : (
              <FlatList
                data={sent}
                keyExtractor={(m) => m.match_id}
                style={styles.pageList}
                contentContainerStyle={styles.sentContent}
                initialNumToRender={6}
                windowSize={7}
                renderItem={({ item }) => (
                  <SentCard item={item} onProfile={openMatchProfileS} onWithdraw={withdrawDmS} />
                )}
              />
            )}
          </View>

          {/* ---- Likes ---- */}
          <View style={{ width }}>
            {likers.length === 0 ? (
              <EmptyState
                variant="likes"
                text="Personne pour l'instant. Les likes reçus restent ici 7 jours, continue à liker."
              />
            ) : (
              <FlatList
                data={likers}
                keyExtractor={(l) => l.user_id}
                numColumns={2}
                columnWrapperStyle={styles.likerGridRow}
                style={styles.pageList}
                contentContainerStyle={[styles.listContent, styles.likerGrid]}
                ListHeaderComponent={
                  <PageCaption
                    text={`${likers.length} ${likers.length > 1 ? 'personnes t’ont liké' : 'personne t’a liké'} · un cœur et c’est un match`}
                  />
                }
                {...LIST_PERF}
                getItemLayout={undefined}
                renderItem={({ item }) => (
                  <LikerCard
                    item={item}
                    cardWidth={(width - LIKER_GRID_PAD * 2 - LIKER_GRID_GAP) / 2}
                    onOpen={setLikerDetail}
                  />
                )}
              />
            )}
          </View>

          {/* ---- Vues ---- */}
          <View style={{ width }}>
            {views.length === 0 ? (
              <EmptyState
                variant="views"
                text="Personne n'a ouvert ton profil ces dernières 24 heures. Complète tes photos pour attirer les regards."
              />
            ) : (
              <FlatList
                data={views}
                keyExtractor={(v) => v.user_id}
                style={styles.pageList}
                contentContainerStyle={styles.listContent}
                ListHeaderComponent={<PageCaption text="Les visites de ton profil ces dernières 24 heures" />}
                {...LIST_PERF}
                getItemLayout={undefined}
                renderItem={({ item }) => (
                  <ViewRow
                    item={item}
                    favorite={favoriteIds.has(item.user_id)}
                    onOpen={setViewDetail}
                    onStar={starViewS}
                  />
                )}
              />
            )}
          </View>

          {/* ---- Favoris ---- */}
          <View style={{ width }}>
            {favorites.length === 0 ? (
              <EmptyState
                variant="favorites"
                text="Aucun favori. Appuie sur l'étoile d'un profil pour le garder ici. Personne ne sait que tu l'as mis en favori."
              />
            ) : (
              <FlatList
                data={favorites}
                keyExtractor={(f) => f.user_id}
                style={styles.pageList}
                contentContainerStyle={styles.listContent}
                ListHeaderComponent={
                  <PageCaption text={`${favorites.length}/10 · privé, personne ne le sait`} />
                }
                {...LIST_PERF}
                getItemLayout={undefined}
                renderItem={({ item }) => (
                  <FavoriteRow item={item} onOpen={setFavoriteDetail} onRemove={unfavoriteS} />
                )}
              />
            )}
          </View>
        </Animated.ScrollView>
      </View>

      {/* Détail d'un profil qui m'a liké : like retour payant (gratuit tant
          que PAYMENTS_ENABLED est false — la pastille de coût disparaît). */}
      <ProfileDetailModal
        profile={likerDetail}
        onClose={() => setLikerDetail(null)}
        onBlocked={dropBlocked}
        onLike={likerDetail ? () => doLikeBack(likerDetail) : undefined}
        likeCost={PAYMENTS_ENABLED ? costs.like_back_cost : undefined}
      />

      {/* Détail d'un visiteur : consultation libre, l'action reste payante */}
      <ProfileDetailModal
        profile={viewDetail}
        onClose={() => setViewDetail(null)}
        onBlocked={dropBlocked}
      />

      {/* Fiche de l'autre personne d'un DM, reçu ou envoyé : consultation
          SEULE. Aucun onLike ni onMessage — proposer d'écrire ici rouvrirait
          par la bande le chemin que le verrouillage du DM vient de fermer. */}
      <ProfileDetailModal
        profile={sentDetail}
        onClose={() => setSentDetail(null)}
        onBlocked={dropBlocked}
      />

      {/* Détail d'un favori : like classique + message */}
      <ProfileDetailModal
        profile={favoriteDetail}
        onClose={() => setFavoriteDetail(null)}
        onBlocked={dropBlocked}
        onLike={favoriteDetail ? () => likeFavorite(favoriteDetail) : undefined}
        onMessage={
          favoriteDetail
            ? () => {
                dmFromProfile.current = favoriteDetail;
                setFavoriteDetail(null);
                setDmTarget(favoriteDetail);
              }
            : undefined
        }
      />

      {/* Répondre à une invitation reçue. La réponse crée le match côté
          serveur ; c'est seulement à ce moment que la conversation existe et
          qu'on y emmène la personne. */}
      <ReplyModal
        target={replyTarget}
        onClose={() => setReplyTarget(null)}
        onSent={(match) => {
          setReplyTarget(null);
          haptic.success();
          // L'invitation quitte la liste des demandes : ce n'en est plus une.
          setRequests((prev) => prev.filter((r) => r.match_id !== match.match_id));
          reloadActivity().catch(() => {});
          openChat(match);
        }}
      />

      <DirectMessageModal
        target={dmTarget}
        onClose={() => {
          const back = dmFromProfile.current;
          dmFromProfile.current = null;
          setDmTarget(null);
          if (back) setFavoriteDetail(back);
        }}
        onResult={onDmResult}
      />

      <InsufficientCoinsModal
        cost={insufficientCost}
        onClose={() => setInsufficientCost(null)}
      />
    </SafeAreaView>
  );
}
