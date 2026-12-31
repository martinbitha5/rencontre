import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useRouter } from '@/hooks/useRouter';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  addFavorite,
  getDiscoveryFeed,
  getEventFeed,
  getFavorites,
  getLikers,
  getMyEvents,
  isEventOverError,
  removeFavorite,
  sendEventSwipe,
  sendSwipe,
  updateSearchFilters,
} from '@/services/api';
import { useAuth } from '@/providers/auth';
import { CoinIcon, InsufficientCoinsModal } from '@/components/coins';
import { formatCoins } from '@/config/economy';
import { PAYMENTS_ENABLED } from '@/config/features';
import { haptic } from '@/utils/haptics';
import { cacheGet, cacheSet } from '@/utils/cache';
import { prefetchPhotos } from '@/utils/preload';
import { onReconnect } from '@/utils/network';
import { onPartyAccessChanged } from '@/utils/partySignal';
import { onFeedFiltersChanged } from '@/utils/feedSignal';
import { DirectMessageModal } from '@/components/DirectMessageModal';
import { FingerprintDraw } from '@/components/ZolaLogo';
import { PressableScale } from '@/components/motion';
import { ProfileDetailModal } from '@/components/ProfileDetailModal';
import { showToast } from '@/components/TopToast';
import { showMatch } from '@/components/MatchCelebration';
import { SwipeDeck, type SwipeDeckHandle } from './SwipeDeck';
import { Button, Centered } from '@/components/ui';
import { Mascot } from '@/components/mascot';
import { useWallet } from '@/providers/wallet';
import { likeLimitMessage } from '@/utils/likeLimit';
import { colors, spacing } from '@/theme';
import { tabBarSpace } from '@/navigation/tabBar';
import { BlurTargetView, BlurView } from 'expo-blur';
import {
  isNewMember,
  type DirectMessageResult,
  type EventSummary,
  type FeedProfile,
} from '@/types';
import { styles } from './Discover.styles';

// Durée de fermeture de la fiche profil (Modal en « slide ») avant de lancer
// l'envol de la carte : l'animation se joue sur un écran dégagé.
const DETAIL_CLOSE_MS = 320;

// Au-delà de cette absence en arrière-plan, ce que sert l'écran (soirée en
// cours et paquet de profils) est considéré comme périmé et rechargé au retour
// dans l'app. En deçà, et surtout d'un onglet à l'autre, rien ne se relance :
// on retrouve ses cartes là où on les avait laissées.
const STALE_AFTER_MS = 10 * 60 * 1000;
// Retour sur l'onglet Rencontres : nouveaux profils demandés en silence, au
// plus une fois toutes les FOCUS_REFRESH_MIN_MS (économie de données).
const FOCUS_REFRESH_MIN_MS = 30 * 1000;

// Paquet de cartes gardé sur le téléphone (02/12/2026) : à l'ouverture, les
// cartes du dernier passage s'affichent tout de suite, le serveur met le
// paquet à jour ensuite, sans écran d'attente. Au-delà de 3 jours, le paquet
// gardé est jugé trop ancien et on attend le serveur (12 heures jusqu'au
// 31/12/2026 : qui ouvre l'app une fois par jour attendait à chaque fois).
const FEED_CACHE_KEY = 'feed:rencontres';
const FEED_CACHE_MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;
type CachedFeed = { at: number; profiles: FeedProfile[] };

// Profils likés ou passés récemment, gardés eux aussi sur le téléphone
// (18/12/2026). Sans cette liste, une carte balayée juste avant de quitter
// l'app pouvait encore figurer dans le paquet gardé (écriture du paquet pas
// terminée, ou dernier profil du paquet) : à la réouverture elle réapparaissait
// quelques secondes, jusqu'à la réponse du serveur. Les deux listes sont lues
// ensemble et le paquet gardé est filtré AVANT d'être affiché.
const SWIPED_CACHE_KEY = 'feed:rencontres:swiped';
const SWIPED_CACHE_MAX = 300;
type SwipedEntry = { id: string; at: number };

// Miniatures des cartes téléchargées d'avance (une trentaine de Ko chacune) :
// aucune carte n'arrive vide. Les grandes photos se chargent dans SwipeDeck,
// celle qu'on regarde d'abord.
const PREFETCH_CARDS = 20;

// Conseil affiché aux nouveaux comptes à l'arrivée sur Rencontres, une fois.
const SWIPE_GOAL = 20;
const SWIPE_GOAL_MIN = 5;
const SWIPE_GOAL_KEY = 'zola:swipe-goal-day';

// Hauteur de la rangée de boutons (le plus grand rond).
const ACTIONS_HEIGHT = 72;

// Couleurs des boutons, comme les applis de rencontre qu'on connaît : croix
// blanche, avion bleu pour le message, coeur rouge.
const ACTION_BLUE = '#8fb4f0';
const ACTION_RED = '#ee3a2f';

// Rond de verre sombre (21/12/2026, comme Tinder) : posé sur le bas noirci
// de la carte, un verre clair virait au gris laiteux.
// La photo floutée passe dessous et teinte le bouton.
// iOS floute en direct ; Android floute la cible (Android 12 et plus), et
// se contente d'un voile translucide sur les versions plus anciennes.
function Glass({
  target,
  children,
}: {
  target: React.RefObject<React.ComponentRef<typeof View> | null>;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.glass}>
      <BlurView
        intensity={30}
        tint="dark"
        blurTarget={target}
        blurMethod="dimezisBlurViewSdk31Plus"
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.glassTint} />
      {children}
    </View>
  );
}

export default function Discover() {
  const router = useRouter();
  const { profile, refreshProfile } = useAuth();
  const { wallet, apply, likeQuota, consumeLike, refresh: refreshWallet } = useWallet();
  const [profiles, setProfiles] = useState<FeedProfile[]>([]);
  const [loading, setLoading] = useState(true);
  // Porte la limite renvoyée par le serveur, pas un simple booléen : le message
  // affiché cite alors le quota réellement appliqué.
  const [limitReached, setLimitReached] = useState<number | null>(null);
  // Limite des likes en retour (migration 115) plutôt que des likes.
  const [limitKind, setLimitKind] = useState<'like_back' | undefined>(undefined);
  // Texte de la fenêtre « limite atteinte » : 25 likes non vérifié, 100 vérifié.
  const limitMessage = likeLimitMessage(likeQuota, limitReached ?? likeQuota.limit, limitKind);
  // Nom du profil qui t'avait liké et que tu viens de passer. Purement
  // informatif : aucune action proposée, le profil reste dans l'historique.
  const [missedLiker, setMissedLiker] = useState<string | null>(null);
  const [detailProfile, setDetailProfile] = useState<FeedProfile | null>(null);
  const [dmTarget, setDmTarget] = useState<FeedProfile | null>(null);
  // Fiche d'où vient la feuille de message. Fermer la feuille sans envoyer
  // (Retour Android, croix) rouvre cette fiche, avec ses boutons Discuter et
  // Liker, au lieu de renvoyer à la liste.
  const dmFromProfile = useRef<FeedProfile | null>(null);
  const [insufficientCost, setInsufficientCost] = useState<number | null>(null);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [likeExplainer, setLikeExplainer] = useState<string | null>(null);
  // Soirée en cours : quand elle existe, le deck ne montre que les personnes
  // présentes à l'événement. Aucun sélecteur : l'algorithme décide seul.
  const [activeEvent, setActiveEvent] = useState<EventSummary | null>(null);
  // Le premier chargement du deck attend de savoir s'il y a une soirée : sans
  // cette barrière, on chargerait le fil classique puis, la soirée détectée,
  // le fil soirée — deux requêtes pour un seul affichage.
  const [eventsReady, setEventsReady] = useState(false);
  const refilling = useRef(false);
  const lastLoadedAt = useRef(0);
  // Qui m'a déjà liké, en mémoire. Le fil de découverte n'exclut pas ces
  // personnes : elles peuvent donc apparaître dans le paquet et être passées
  // sans qu'on sache ce qu'on laisse filer. On garde leurs identifiants pour
  // pouvoir le dire APRÈS coup — jamais avant, sinon le deck trahirait la
  // liste des likes reçus et biaiserait le choix.
  const likerIds = useRef<Set<string>>(new Set());
  // Profils déjà likés ou passés pendant cette session, swipe envoyé ou en
  // cours d'envoi. Un paquet demandé avant que le serveur ait enregistré le
  // swipe peut encore les contenir : ils sont filtrés à chaque chargement,
  // sinon la même carte revient et on la like une deuxième fois.
  const decided = useRef<Set<string>>(new Set());
  const notDecided = (feed: FeedProfile[]) => feed.filter((p) => !decided.current.has(p.user_id));
  // Copie persistée des swipes du fil Rencontres (voir SWIPED_CACHE_KEY).
  const swiped = useRef<SwipedEntry[]>([]);
  const rememberSwipe = useCallback((id: string, keep: boolean) => {
    const rest = swiped.current.filter((e) => e.id !== id);
    swiped.current = keep ? [...rest, { id, at: Date.now() }].slice(-SWIPED_CACHE_MAX) : rest;
    cacheSet(SWIPED_CACHE_KEY, swiped.current);
  }, []);
  // Poignée du paquet de cartes : les boutons Like / Passer déclenchent
  // l'animation d'envol au lieu de retirer la carte sèchement.
  const deck = useRef<SwipeDeckHandle>(null);
  const insets = useSafeAreaInsets();
  const blurTarget = useRef<React.ComponentRef<typeof View> | null>(null);
  // Hauteur de l'en-tête posé sur la photo, mesurée : la carte place ses
  // repères de photos juste dessous.
  const [overlayH, setOverlayH] = useState(0);

  // Détecte la soirée en cours. Appelé au premier lancement, au retour au
  // premier plan après une longue absence, sur rafraîchissement manuel et sur
  // signal de l'écran Scan — jamais sur un simple changement d'onglet.
  const syncEvent = useCallback(async () => {
    try {
      const events = await getMyEvents();
      const current = events[0] ?? null;
      // On ne remplace l'objet que si la soirée a réellement changé : le
      // remplacer à chaque lecture ferait repartir un chargement complet.
      setActiveEvent((prev) =>
        prev?.event_id === current?.event_id ? prev : current,
      );
    } catch {
      // échec réseau : on garde le mode courant
    } finally {
      setEventsReady(true);
    }
  }, []);

  // Premier paquet du fil Rencontres, demandé dès l'ouverture EN MÊME TEMPS
  // que la détection de soirée. Avant, il attendait la réponse des soirées :
  // deux allers-retours à la suite, soit une seconde de plus sur un réseau
  // mobile lent. Le cas courant (aucune soirée) consomme ce paquet ; en
  // soirée, il est simplement ignoré.
  const firstFeed = useRef<Promise<FeedProfile[]> | null>(null);
  // Rafraîchissement au retour sur l'onglet (voir plus bas) : un seul à la
  // fois, et pas plus d'un par FOCUS_REFRESH_MIN_MS.
  const focusRefreshing = useRef(false);
  const lastFocusRefreshAt = useRef(0);

  // Cartes affichées en ce moment, pour décider sans attendre l'état React.
  const shownCount = useRef(0);
  useEffect(() => {
    shownCount.current = profiles.length;
  }, [profiles.length]);

  // Paquet gardé du dernier passage : affiché tout de suite, s'il est récent.
  useEffect(() => {
    Promise.all([
      cacheGet<CachedFeed>(FEED_CACHE_KEY),
      cacheGet<SwipedEntry[]>(SWIPED_CACHE_KEY),
    ]).then(([cached, swipedList]) => {
      const now = Date.now();
      const recent = (swipedList ?? []).filter((e) => now - e.at < FEED_CACHE_MAX_AGE_MS);
      // Swipes faits depuis l'ouverture (rares à ce stade) gardés aussi.
      const known = new Set(recent.map((e) => e.id));
      swiped.current = [...recent, ...swiped.current.filter((e) => !known.has(e.id))];
      for (const e of recent) decided.current.add(e.id);
      if (!cached?.profiles?.length || now - cached.at > FEED_CACHE_MAX_AGE_MS) return;
      const cards = notDecided(cached.profiles);
      if (!cards.length) return;
      setProfiles((prev) => (prev.length ? prev : cards));
      setLoading(false);
    });
  }, []);

  // Premier lancement uniquement.
  useEffect(() => {
    if (!firstFeed.current) {
      const p = getDiscoveryFeed(20);
      // L'erreur éventuelle est lue plus tard par loadFeed : on évite
      // seulement qu'elle remonte comme « non gérée » en attendant.
      p.catch(() => {});
      firstFeed.current = p;
    }
    syncEvent();
  }, [syncEvent]);

  // QR scanné dans l'écran Scan : la soirée démarre sans attendre.
  useEffect(() => onPartyAccessChanged(syncEvent), [syncEvent]);

  // Dépend de l'identifiant, pas de l'objet : deux lectures successives de la
  // même soirée ne doivent pas compter comme un changement.
  const eventId = activeEvent?.event_id ?? null;
  // Une soirée a ses propres swipes : quand on change de mode, on repart à zéro.
  // De retour sur Rencontres, les swipes gardés du fil reprennent effet.
  useEffect(() => {
    decided.current = eventId ? new Set() : new Set(swiped.current.map((e) => e.id));
  }, [eventId]);
  const fetchFeed = useCallback(
    (limit: number) =>
      eventId ? getEventFeed(eventId, limit) : getDiscoveryFeed(limit),
    [eventId],
  );

  useEffect(() => {
    getFavorites()
      .then((favs) => setFavoriteIds(new Set(favs.map((f) => f.user_id))))
      .catch(() => {});
  }, []);

  const toggleFavorite = useCallback(async (profile: FeedProfile) => {
    if (favoriteIds.has(profile.user_id)) {
      setFavoriteIds((prev) => {
        const next = new Set(prev);
        next.delete(profile.user_id);
        return next;
      });
      await removeFavorite(profile.user_id).catch(() => {});
      return;
    }
    try {
      const result = await addFavorite(profile.user_id);
      if (result.status === 'limit_reached') {
        Alert.alert('Maximum atteint', 'Tu peux garder 10 favoris. Retire-en un pour continuer.');
        return;
      }
      setFavoriteIds((prev) => new Set(prev).add(profile.user_id));
      // Le profil quitte Rencontres sans like ni passe : il est rangé dans
      // Activité, onglet Favoris. La personne n'en sait rien.
      haptic.success();
      setProfiles((prev) => prev.filter((p) => p.user_id !== profile.user_id));
      showToast({
        text: `${profile.display_name} est dans tes favoris, onglet Activité. Personne n'est prévenu.`,
        tone: 'success',
        duration: 3000,
      });
    } catch {
      // silencieux, l'étoile restera vide
    }
  }, [favoriteIds]);

  const loadFeed = useCallback(async () => {
    // Des cartes sont déjà là (paquet gardé) : pas d'écran d'attente, la mise
    // à jour se fait en silence.
    if (!shownCount.current) setLoading(true);
    // Rafraîchi avec le paquet, et pas dans son propre effet : un jeu de
    // cartes neuf mérite une liste de likes reçus à jour, et les deux requêtes
    // partent alors ensemble.
    getLikers()
      .then((likers) => {
        likerIds.current = new Set(likers.map((l) => l.user_id));
      })
      .catch(() => {});
    try {
      // Paquet demandé à l'ouverture : servi une seule fois, et seulement
      // hors soirée.
      const early = firstFeed.current;
      firstFeed.current = null;
      const feed = notDecided(early && !eventId ? await early : await fetchFeed(20));
      // Cartes déjà à l'écran : on garde leur ordre (rien ne saute sous le
      // doigt), on retire celles qui ne sont plus proposées et on ajoute les
      // nouvelles derrière.
      setProfiles((prev) => {
        if (!prev.length) return feed;
        const fresh = new Map(feed.map((f) => [f.user_id, f]));
        const kept = prev.filter((p) => fresh.has(p.user_id)).map((p) => fresh.get(p.user_id)!);
        const keptIds = new Set(kept.map((p) => p.user_id));
        return [...kept, ...feed.filter((f) => !keptIds.has(f.user_id))];
      });
      lastLoadedAt.current = Date.now();
    } catch (error) {
      // La soirée s'est fermée depuis la dernière lecture : on la relit, ce
      // qui fait retomber le fil sur Rencontres. Toute autre erreur laisse un
      // paquet vide que l'utilisateur peut rafraîchir.
      if (isEventOverError(error)) syncEvent();
    } finally {
      setLoading(false);
    }
  }, [fetchFeed, syncEvent, eventId]);

  // Le paquet du fil Rencontres (hors soirée) est gardé à chaque changement,
  // et les miniatures des prochaines cartes partent d'avance.
  useEffect(() => {
    if (eventId) return;
    // Paquet vide aussi écrit : sinon le dernier profil balayé restait gardé.
    // Sauf pendant le premier chargement, pour ne pas effacer le paquet gardé
    // avant de l'avoir lu.
    if (profiles.length || !loading) {
      cacheSet(FEED_CACHE_KEY, { at: Date.now(), profiles: profiles.slice(0, 20) });
    }
    prefetchPhotos(
      profiles.slice(0, PREFETCH_CARDS).map((p) => p.photos?.[0]?.path),
      'thumb',
      PREFETCH_CARDS,
    );
  }, [profiles, eventId, loading]);

  // Premier affichage (une fois la soirée connue), et bascule automatique
  // quand la soirée en cours change (elle commence ou se termine).
  useEffect(() => {
    if (eventsReady) loadFeed();
  }, [eventsReady, loadFeed]);

  // Filtres de recherche enregistrés : les cartes affichées ne correspondent
  // plus. On les retire tout de suite (écran de chargement, jamais l'ancien
  // paquet) et on recharge le fil avec les nouveaux critères. Le retour sur
  // l'onglet qui suit ne relance pas de requête en double. En soirée, les
  // filtres ne s'appliquent pas : rien à recharger.
  useEffect(
    () =>
      onFeedFiltersChanged(() => {
        if (eventId) return;
        firstFeed.current = null;
        shownCount.current = 0;
        lastFocusRefreshAt.current = Date.now();
        setDetailProfile(null);
        setProfiles([]);
        setLoading(true);
        loadFeed();
      }),
    [eventId, loadFeed],
  );

  // Retour dans l'app après une longue absence : la soirée a pu se terminer et
  // les profils servis datent, on repart de zéro. Une absence courte, et à plus
  // forte raison une navigation entre onglets, ne déclenchent rien.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && Date.now() - lastLoadedAt.current > STALE_AFTER_MS) {
        syncEvent();
        loadFeed();
      }
    });
    return () => sub.remove();
  }, [syncEvent, loadFeed]);

  // Retour du réseau après une coupure : si le fil n'a jamais pu se charger
  // (ouverture hors ligne), on le recharge sans attendre un geste. Un fil
  // déjà affiché n'est pas remplacé sous les doigts de la personne.
  useEffect(
    () =>
      onReconnect(() => {
        if (lastLoadedAt.current !== 0) return;
        syncEvent();
        loadFeed();
      }),
    [syncEvent, loadFeed],
  );

  // Le filtre « profils en ligne » peut vider la file sans que rien ne
  // l'explique : on propose de le couper depuis l'écran vide.
  const disableOnlineFilter = useCallback(async () => {
    try {
      await updateSearchFilters({
        onlineOnly: false,
        goals: profile?.filter_goals ?? null,
        dmStrict: !!profile?.filter_dm_strict,
      });
      await refreshProfile();
      loadFeed();
    } catch {
      Alert.alert('Erreur', "Le filtre n'a pas pu être modifié. Réessaie.");
    }
  }, [profile, refreshProfile, loadFeed]);

  // L'haptique part au moment de l'appui sur le bouton, pas ici : le retour
  // sous le doigt doit être immédiat, pas au terme de l'animation.
  const handleSwipe = useCallback(
    async (profile: FeedProfile, liked: boolean) => {
      // Double appui, ou carte revenue par un paquet en retard : un seul swipe.
      if (decided.current.has(profile.user_id)) {
        setProfiles((prev) => prev.filter((p) => p.user_id !== profile.user_id));
        return;
      }
      decided.current.add(profile.user_id);
      if (!eventId) rememberSwipe(profile.user_id, true);
      setDetailProfile(null);
      setProfiles((prev) => prev.filter((p) => p.user_id !== profile.user_id));
      // Première fois qu'on like : petite explication du fonctionnement du match.
      if (liked) {
        AsyncStorage.getItem('zola:like-explainer').then((seen) => {
          if (!seen) {
            AsyncStorage.setItem('zola:like-explainer', '1').catch(() => {});
            setLikeExplainer(profile.display_name);
          }
        });
      }
      try {
        // En soirée, la décision est rangée dans la soirée : un recalage
        // s'effacera avec elle et ne touche pas l'historique de Rencontres.
        const result = eventId
          ? await sendEventSwipe(eventId, profile.user_id, liked)
          : await sendSwipe(profile.user_id, liked);
        if (result.status === 'limit_reached') {
          setLimitKind(result.kind);
          setLimitReached(result.limit);
          // le swipe n'a pas été compté : on remet le profil dans le paquet
          decided.current.delete(profile.user_id);
          if (!eventId) rememberSwipe(profile.user_id, false);
          setProfiles((prev) => [profile, ...prev]);
          return;
        }
        // Déjà liké (autre appareil, paquet en retard) : rien n'est décompté.
        if (result.status === 'already_liked') return;
        if (liked) consumeLike();
        if (result.status === 'match') {
          // L'écran de match dit déjà tout : l'explication du premier like
          // n'a pas à s'afficher par-dessus.
          setLikeExplainer(null);
          showMatch({
            matchId: result.match_id,
            otherUserId: profile.user_id,
            name: profile.display_name,
            photoPath: profile.photos?.[0]?.path ?? null,
          });
        } else if (!liked && likerIds.current.has(profile.user_id)) {
          // Averti seulement une fois le passage enregistré côté serveur : sur
          // un échec réseau la carte revient dans le paquet, il n'y a alors
          // rien de manqué à annoncer.
          haptic.warning();
          setMissedLiker(profile.display_name);
        }
      } catch (error) {
        if (isEventOverError(error)) {
          // La soirée vient de se terminer : rien n'a été enregistré, le fil
          // repasse sur Rencontres de lui-même.
          syncEvent();
          return;
        }
        // Échec réseau. Un like a pu être enregistré quand même (réponse
        // perdue) : le profil ne revient pas, il ne faut jamais pouvoir le
        // liker deux fois. S'il n'est pas parti, le serveur le reproposera à
        // la prochaine session. Un simple passage, lui, revient dans le paquet.
        if (liked) {
          showToast({
            text: `Connexion instable. Si ton like pour ${profile.display_name} n'est pas parti, son profil reviendra plus tard.`,
            tone: 'info',
            duration: 3000,
          });
          return;
        }
        decided.current.delete(profile.user_id);
        if (!eventId) rememberSwipe(profile.user_id, false);
        setProfiles((prev) => [profile, ...prev]);
      }
    },
    [consumeLike, eventId, syncEvent, rememberSwipe],
  );

  // Conseil de départ (17/12/2026) : à l'arrivée sur Rencontres, un bandeau
  // propose de liker N profils. Depuis le 31/12/2026, réservé aux comptes de
  // moins de 7 jours qui n'ont encore ni liké ni passé personne, et montré
  // une seule fois : au-delà il devenait pénible.
  // Seulement s'il y a des cartes à montrer, hors soirée, et
  // s'il reste assez de likes pour l'objectif : jamais une promesse que la
  // limite quotidienne empêcherait de tenir.
  const goalShownRef = useRef(false);
  const quotaUnlimited = likeQuota.unlimited;
  const quotaLeft = likeQuota.left;
  // Des likes déjà partis aujourd'hui, depuis n'importe quel téléphone.
  const likedToday = quotaLeft !== null && quotaLeft < likeQuota.limit;
  const newcomer = isNewMember(profile?.created_at) && !likedToday;
  const hasCards = !loading && profiles.length > 0;
  useFocusEffect(
    useCallback(() => {
      if (goalShownRef.current || !newcomer || !hasCards || eventId) return;
      if (!quotaUnlimited && quotaLeft === null) return; // quota pas encore connu
      const goal = quotaUnlimited ? SWIPE_GOAL : Math.min(SWIPE_GOAL, quotaLeft ?? 0);
      if (goal < SWIPE_GOAL_MIN) return;
      let cancelled = false;
      const timer = setTimeout(() => {
        if (swiped.current.length > 0) return;
        Promise.all([
          AsyncStorage.getItem(SWIPE_GOAL_KEY),
          AsyncStorage.getItem('zola:like-explainer'),
        ])
          .then(([seen, hasLiked]) => {
            if (cancelled || seen || hasLiked || swiped.current.length > 0) return;
            goalShownRef.current = true;
            AsyncStorage.setItem(SWIPE_GOAL_KEY, new Date().toDateString()).catch(() => {});
            showToast({
              text: `Swipe à droite ${goal} fois pour mettre toutes les chances de ton côté !`,
              tone: 'love',
              duration: 5000,
              key: 'swipe-goal',
            });
          })
          .catch(() => {});
      }, 1500);
      return () => {
        cancelled = true;
        clearTimeout(timer);
      };
    }, [newcomer, hasCards, eventId, quotaUnlimited, quotaLeft]),
  );

  // Recharge quand le paquet devient petit
  useEffect(() => {
    if (!loading && profiles.length === 2 && !refilling.current) {
      refilling.current = true;
      fetchFeed(20)
        .then((feed) => {
          setProfiles((prev) => {
            const known = new Set(prev.map((p) => p.user_id));
            return [...prev, ...notDecided(feed).filter((p) => !known.has(p.user_id))];
          });
        })
        .catch(() => {})
        .finally(() => {
          refilling.current = false;
        });
    }
  }, [profiles.length, loading, fetchFeed]);

  // Retour sur l'onglet Rencontres : on demande au serveur les profils
  // arrivés entre-temps (une inscrite toute neuve, par exemple) et on les
  // ajoute DERRIÈRE les cartes déjà là. Rien n'est retiré ni réordonné : le
  // profil en cours reste à l'écran. Un fil vide se remplit directement, sans
  // écran d'attente.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      // Le premier passage est déjà couvert par le chargement initial.
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      if (focusRefreshing.current || refilling.current) return;
      if (Date.now() - lastFocusRefreshAt.current < FOCUS_REFRESH_MIN_MS) return;
      focusRefreshing.current = true;
      lastFocusRefreshAt.current = Date.now();
      fetchFeed(20)
        .then((feed) => {
          const fresh = feed.filter((p) => !decided.current.has(p.user_id));
          if (!fresh.length) return;
          setProfiles((prev) => {
            const known = new Set(prev.map((p) => p.user_id));
            const added = fresh.filter((p) => !known.has(p.user_id));
            return added.length ? [...prev, ...added] : prev;
          });
          lastLoadedAt.current = Date.now();
        })
        .catch(() => {})
        .finally(() => {
          focusRefreshing.current = false;
        });
    }, [fetchFeed]),
  );

  const top = profiles[0];

  // Like ou Passer depuis le profil complet : la fiche se ferme, puis la
  // carte s'envole avec la même animation que sous les boutons du fil. Si le
  // profil n'est plus la carte du dessus (paquet rechargé entre-temps), la
  // décision part directement, sans animation.
  const decideFromDetail = useCallback(
    (p: FeedProfile, liked: boolean) => {
      setDetailProfile(null);
      if (top?.user_id !== p.user_id || !deck.current) {
        handleSwipe(p, liked);
        return;
      }
      // Le temps que la fiche finisse de glisser vers le bas.
      setTimeout(() => {
        if (deck.current) deck.current.swipeOut(liked);
        else handleSwipe(p, liked);
      }, DETAIL_CLOSE_MS);
    },
    [top, handleSwipe],
  );

  // En soirée, la flèche de retour ouvre l'historique DE LA SOIRÉE : ce qu'on
  // y a passé se revoit là, et nulle part ailleurs.
  const historyRoute =
    eventId && activeEvent
      ? {
          pathname: '/history' as const,
          params: { eventId, eventName: activeEvent.name },
        }
      : ('/history' as const);

  const onDmResult = (result: DirectMessageResult, target: { user_id: string; display_name: string }) => {
    setDmTarget(null);
    dmFromProfile.current = null;
    if (result.status === 'insufficient_coins') {
      apply({ balance: result.balance });
      setInsufficientCost(result.cost);
      return;
    }
    // Un DM était déjà parti vers cette personne : le serveur a refusé sans
    // rien débiter. Le profil sort quand même du paquet, il n'y a plus rien
    // à en faire ici.
    if (result.status === 'already_sent') {
      apply({ balance: result.balance });
      setDetailProfile(null);
      setProfiles((prev) => prev.filter((p) => p.user_id !== target.user_id));
      Alert.alert(
        'Message déjà envoyé',
        `Tu as déjà écrit à ${target.display_name}. Tu pourras lui répondre dès qu’elle aura répondu — ton message est dans DMs, partie Envoyés.`,
      );
      return;
    }
    setDetailProfile(null);
    // le serveur renvoie le solde et le quota restant : on synchronise sans refetch
    if (wallet) {
      apply({
        balance: result.balance,
        free_dms_used: wallet.free_dm_quota - result.free_dms_left,
      });
    } else {
      refreshWallet();
    }
    // le profil sort du feed : la conversation existe désormais
    setProfiles((prev) => prev.filter((p) => p.user_id !== target.user_id));
    // « Voir la conversation » n'a de sens que s'il y en a une : le raccourci
    // n'apparaît que lorsqu'un match actif existait déjà. Après un DM initial,
    // il n'y a rien à ouvrir — le message se retrouve dans DMs, partie
    // Envoyés, et la conversation naîtra de la réponse.
    Alert.alert(
      'Message envoyé',
      result.already_matched
        ? `Vous êtes déjà en match avec ${target.display_name} : ton message est parti dans votre conversation (onglet Messages).`
        : `${target.display_name} recevra ton message. Retrouve ton invitation dans DMs, partie Envoyés.`,
      result.already_matched
        ? [
            {
              text: 'Voir la conversation',
              onPress: () =>
                router.push({
                  pathname: '/chat/[matchId]',
                  params: {
                    matchId: result.match_id,
                    name: target.display_name,
                    otherUserId: target.user_id,
                  },
                }),
            },
            { text: 'Continuer', style: 'cancel' },
          ]
        : [{ text: 'Continuer', style: 'cancel' }],
    );
  };

  const bannersBlock = (
    <>
      {/* Bandeau de soirée : le paquet ne montre que les personnes présentes,
          et ce qu'on y décide reste dans la soirée. Le bandeau dit où l'on
          est, et mène à l'historique du soir. */}
      {activeEvent && (
        <Pressable
          style={styles.eventBanner}
          onPress={() => router.push(historyRoute)}
          accessibilityRole="button"
          accessibilityLabel={`Soirée ${activeEvent.name}, voir les profils passés`}
        >
          <View style={styles.eventIcon}>
            <Ionicons name="ticket" size={14} color={colors.textOnAccent} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.eventName} numberOfLines={1}>
              {activeEvent.name}
            </Text>
            <Text style={styles.eventHint} numberOfLines={1}>
              Les personnes présentes, et rien d’autre
            </Text>
          </View>
          <Text style={styles.eventAction}>Ce soir</Text>
        </Pressable>
      )}

      {/* Compteur de likes : montré uniquement quand il en reste peu (10 ou
          moins) ; tant qu'il reste large, le rappel serait du bruit. Un compte
          non vérifié peut toucher le bandeau pour se faire vérifier ; un
          compte vérifié n'a rien de plus à débloquer, le bandeau informe. */}
      {!likeQuota.unlimited && likeQuota.left !== null && likeQuota.left <= 10 && (
        <Pressable
          style={styles.quotaBanner}
          onPress={likeQuota.verified ? undefined : () => router.push('/verify-profile')}
          disabled={likeQuota.verified}
        >
          <Ionicons
            name={likeQuota.verified ? 'heart-outline' : 'shield-checkmark-outline'}
            size={16}
            color={colors.primary}
          />
          <Text style={styles.quotaText} numberOfLines={1}>
            {likeQuota.left > 0
              ? `Il te reste ${likeQuota.left} like${likeQuota.left > 1 ? 's' : ''} aujourd'hui`
              : 'Plus de likes aujourd’hui'}
          </Text>
          {likeQuota.verified ? (
            likeQuota.left === 0 && <Text style={styles.quotaAction}>À demain</Text>
          ) : (
            <Text style={styles.quotaAction}>
              {likeQuota.verifiedLimit ? `Passer à ${likeQuota.verifiedLimit}` : 'Liker sans limite'}
            </Text>
          )}
        </Pressable>
      )}

    </>
  );

  // Paquet affiché : la photo prend tout l'écran (20/12/2026). L'en-tête et
  // les bandeaux flottent sur elle, en blanc ; la barre d'état aussi. Sur
  // iOS, la photo passe sous la barre d'onglets de verre.
  const fullBleed = !loading && profiles.length > 0;
  const fg = fullBleed ? '#ffffff' : colors.text;

  const headerBlock = (
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={[styles.brand, fullBleed && styles.brandOnPhoto]}>
            {activeEvent ? 'Ce soir' : 'Rencontres'}
          </Text>
          {!fullBleed && (
            <Text style={styles.tagline} numberOfLines={2}>
              Like, matche et commence à discuter. Qui sait où ça peut mener ?
            </Text>
          )}
        </View>
        <View style={styles.headerGroup}>
          {/* Solde et recharge : masqués tant que l'app est gratuite. */}
          {PAYMENTS_ENABLED && (
            <Pressable
              onPress={() => router.push('/recharge')}
              hitSlop={8}
              style={styles.balance}
              accessibilityRole="button"
              accessibilityLabel="Recharger mes pièces"
            >
              <Text style={[styles.balanceText, { color: fg }]}>
                {wallet ? formatCoins(wallet.balance) : '–'}
              </Text>
              <CoinIcon size={16} />
            </Pressable>
          )}
          <Pressable
            onPress={() => router.push(historyRoute)}
            hitSlop={8}
            style={({ pressed }) => [styles.headerBtn, pressed && { opacity: 0.6 }]}
            accessibilityRole="button"
            accessibilityLabel={
              eventId ? 'Profils passés pendant la soirée' : 'Historique des profils vus'
            }
          >
            <Ionicons name="arrow-undo" size={22} color={fg} />
          </Pressable>
          <Pressable
            onPress={() => router.push('/preferences')}
            hitSlop={8}
            style={({ pressed }) => [styles.headerBtn, pressed && { opacity: 0.6 }]}
            accessibilityRole="button"
            accessibilityLabel="Préférences de recherche"
          >
            <Ionicons name="options-outline" size={24} color={fg} />
          </Pressable>
        </View>
      </View>
  );

  // Place des boutons en bas : au-dessus de la pilule d'onglets, que la
  // photo traverse. La carte garde son texte au-dessus des boutons.
  const underBar = tabBarSpace(insets.bottom);
  const actionsBottom = underBar + spacing.md;
  const cardBottomInset = actionsBottom + ACTIONS_HEIGHT + spacing.sm;

  return (
    <SafeAreaView
      style={[styles.safe, !fullBleed && { paddingBottom: underBar }]}
      edges={fullBleed ? [] : ['top']}
    >
      {!fullBleed && headerBlock}
      {!fullBleed && bannersBlock}

      {loading ? (
        // Pas de spinner : le logo empreinte se dessine, puis respire tant que
        // le paquet de profils n'est pas arrivé. Signature de marque plutôt
        // qu'attente.
        <Centered>
          <FingerprintDraw size={110} color={colors.accent} strokeWidth={2} pulse />
        </Centered>
      ) : profiles.length === 0 ? (
        // Plus personne à montrer : la mascotte à la loupe, puis les deux
        // vraies issues, élargir ses filtres ou revoir les profils passés.
        // Plus de bouton « Actualiser » : le paquet se recharge seul au retour
        // sur l'onglet et quand les filtres changent.
        <Centered>
          <Mascot variant="views" size={170} />
          <Text style={[styles.emptyTitle, { marginTop: spacing.md }]}>
            {eventId ? 'Tu as vu tout le monde' : 'Plus de profils ?'}
          </Text>
          <Text style={styles.emptyText}>
            {eventId
              ? 'Personne d’autre à cette soirée pour l’instant. Reviens quand elle se remplit !'
              : profile?.filter_online_only
                ? 'Ton filtre « en ligne » ne montre que les personnes connectées ces 15 dernières minutes. Il n’y en a aucune pour le moment.'
                : 'Élargis tes filtres ou reviens plus tard, de nouveaux profils arrivent.'}
          </Text>
          <View style={styles.emptyActions}>
            {!eventId &&
              (profile?.filter_online_only ? (
                <Button title="Voir tout le monde" onPress={disableOnlineFilter} />
              ) : (
                <Button title="Modifie les filtres" onPress={() => router.push('/preferences')} />
              ))}
            <Pressable
              onPress={() => router.push(historyRoute)}
              hitSlop={8}
              style={styles.emptyLink}
              accessibilityRole="button"
            >
              <Text style={styles.emptyLinkText}>Voir les profils passés</Text>
            </Pressable>
          </View>
        </Centered>
      ) : (
        <View style={styles.stage}>
          {/* Le paquet arrive en fondu : transition fluide depuis l'animation
              du logo, pas d'apparition sèche. */}
          {/* Cible du flou des boutons sur Android : le verre des ronds floute
              le paquet qui passe dessous. Sur iOS, une simple vue. */}
          <BlurTargetView ref={blurTarget} style={styles.deck}>
          <Animated.View entering={FadeIn.duration(350)} style={styles.deck}>
            <SwipeDeck
              ref={deck}
              profiles={profiles}
              onSwipe={handleSwipe}
              onOpenProfile={setDetailProfile}
              isFavorite={(p) => favoriteIds.has(p.user_id)}
              onToggleFavorite={toggleFavorite}
              topInset={overlayH || insets.top + 56}
              bottomInset={cardBottomInset}
            />
          </Animated.View>
          </BlurTargetView>
          {/* En-tête et bandeaux, posés sur la photo. */}
          <View
            style={[styles.overlay, { paddingTop: insets.top }]}
            pointerEvents="box-none"
            onLayout={(e) => setOverlayH(e.nativeEvent.layout.height)}
          >
            {headerBlock}
            {bannersBlock}
          </View>
          {/* Les trois décisions : Passer, DM, Like, uniquement par ces
              boutons. Glisser la carte fait défiler les photos, la flèche
              ouvre le profil. */}
          <Animated.View entering={FadeIn.duration(350)} style={[styles.actions, { bottom: actionsBottom }]}>
            <PressableScale
              style={styles.actionBtn}
              scaleTo={0.9}
              onPress={() => {
                if (!top) return;
                // Un passage reste discret sous le doigt.
                haptic.tap();
                deck.current?.swipeOut(false);
              }}
              accessibilityRole="button"
              accessibilityLabel="Passer ce profil"
            >
              <Glass target={blurTarget}>
                <Ionicons name="close" size={34} color="#ffffff" />
              </Glass>
            </PressableScale>
            <PressableScale
              style={[styles.actionBtn, styles.msgBtn]}
              scaleTo={0.9}
              onPress={() => top && setDmTarget(top)}
              accessibilityRole="button"
              accessibilityLabel="Envoyer un message direct"
            >
              <Glass target={blurTarget}>
                <Ionicons name="paper-plane" size={22} color={ACTION_BLUE} />
                {/* Pastille de coût : rien à signaler quand écrire est libre. */}
                {PAYMENTS_ENABLED && (
                  <View style={styles.msgCostBadge}>
                    <CoinIcon size={12} />
                  </View>
                )}
              </Glass>
            </PressableScale>
            <PressableScale
              style={[styles.actionBtn, styles.likeBtn]}
              scaleTo={0.9}
              onPress={() => {
                if (!top) return;
                // Un like se sent franchement.
                haptic.impact();
                deck.current?.swipeOut(true);
              }}
              accessibilityRole="button"
              accessibilityLabel="Liker ce profil"
            >
              <Glass target={blurTarget}>
                <Ionicons name="heart" size={34} color={ACTION_RED} />
              </Glass>
            </PressableScale>
          </Animated.View>
        </View>
      )}

      {/* Vue profil complète avant de se décider */}
      <ProfileDetailModal
        profile={detailProfile}
        onClose={() => setDetailProfile(null)}
        // Blocage ou signalement : le profil quitte le deck tout de suite,
        // sans attendre le prochain chargement.
        onBlocked={(id) => setProfiles((p) => p.filter((x) => x.user_id !== id))}
        // Étoile du milieu : le même favori que celui de la carte.
        favorite={!!detailProfile && favoriteIds.has(detailProfile.user_id)}
        onToggleFavorite={
          detailProfile
            ? () => {
                haptic.tap();
                toggleFavorite(detailProfile);
              }
            : undefined
        }
        onLike={
          detailProfile
            ? () => {
                haptic.impact();
                decideFromDetail(detailProfile, true);
              }
            : undefined
        }
        onDislike={
          detailProfile
            ? () => {
                haptic.tap();
                decideFromDetail(detailProfile, false);
              }
            : undefined
        }
        onMessage={
          detailProfile
            ? () => {
                // un seul Modal RN visible à la fois : on ferme la vue détail
                dmFromProfile.current = detailProfile;
                setDetailProfile(null);
                setDmTarget(detailProfile);
              }
            : undefined
        }
      />

      {/* Premier message sans match */}
      <DirectMessageModal
        target={dmTarget}
        onClose={() => {
          const back = dmFromProfile.current;
          dmFromProfile.current = null;
          setDmTarget(null);
          if (back) setDetailProfile(back);
        }}
        onResult={onDmResult}
      />

      <InsufficientCoinsModal
        cost={insufficientCost}
        onClose={() => setInsufficientCost(null)}
      />

      {/* Modal : explication au premier like */}
      <Modal
        visible={likeExplainer !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setLikeExplainer(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={[styles.modalIcon, styles.modalIconLove]}>
              <Ionicons name="heart" size={30} color="#ffffff" />
            </View>
            <Text style={styles.matchTitle}>{likeExplainer} te plaît !</Text>
            <Text style={styles.matchText}>
              {"Tu as montré ton intérêt. Si tu reçois un like en retour, c'est un match : vous pourrez alors discuter dans l'onglet Matchs."}
            </Text>
            <Button title="C'est compris !" onPress={() => setLikeExplainer(null)} />
          </View>
        </View>
      </Modal>


      {/* Modal : tu viens de passer quelqu'un qui t'avait liké. Informative,
          sans bouton de rattrapage : le profil reste dans l'historique, joignable
          par la flèche de retour en haut de l'écran. */}
      <Modal
        visible={missedLiker !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setMissedLiker(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            {/* Pastille rose pâle, pas magenta : rien n'est à faire ici. */}
            <View style={styles.modalIconSoft}>
              <Ionicons name="heart-dislike" size={30} color={colors.selectedInk} />
            </View>
            <Text style={styles.matchTitle}>Oups !</Text>
            <Text style={styles.matchText}>
              {missedLiker} t’avait liké, et tu viens de passer.{' '}
              {eventId
                ? 'Ce profil reste dans l’historique de la soirée, tant qu’elle dure.'
                : 'Ce profil reste dans ton historique.'}
            </Text>
            <Button title="Continuer" onPress={() => setMissedLiker(null)} />
          </View>
        </View>
      </Modal>

      {/* Modal : limite quotidienne */}
      <Modal
        visible={limitReached !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setLimitReached(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalIcon}>
              <Ionicons name="shield-checkmark-outline" size={30} color={colors.textOnAccent} />
            </View>
            <Text style={styles.matchTitle}>{limitMessage.title}</Text>
            <Text style={styles.matchText}>{limitMessage.text}</Text>
            {limitMessage.canVerify && (
              <Button
                title="Faire vérifier mon profil"
                onPress={() => {
                  router.openFromModal({ pathname: '/verify-profile' }, () => setLimitReached(null));
                }}
              />
            )}
            <Button
              title="Revenir demain"
              variant={limitMessage.canVerify ? 'ghost' : undefined}
              onPress={() => setLimitReached(null)}
            />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
