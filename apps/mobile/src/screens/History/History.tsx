
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useRouter } from '@/hooks/useRouter';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  getEventPassedProfiles,
  getPassedProfiles,
  hidePassedProfile,
  isEventOverError,
  likeFromEventHistory,
  likeFromHistory,
} from '@/services/api';
import { InsufficientCoinsModal } from '@/components/coins';
import { COIN_NAME_PLURAL, formatCoins } from '@/config/economy';
import { PAYMENTS_ENABLED } from '@/config/features';
import { DirectMessageModal } from '@/components/DirectMessageModal';
import { ProfileDetailModal } from '@/components/ProfileDetailModal';
import { Centered, ScreenHeader } from '@/components/ui';
import { useWallet } from '@/providers/wallet';
import { likeLimitMessage } from '@/utils/likeLimit';
import { colors, onLight, spacing } from '@/theme';
import { ageFromBirthDate, timeAgo, type DirectMessageResult, type PassedProfile } from '@/types';
import { Ionicons } from '@expo/vector-icons';
import { styles } from './History.styles';
import { safeBack } from '@/utils/safeBack';

import { Photo } from '@/components/Photo';
import { showMatch } from '@/components/MatchCelebration';

// Un profil passé reste 7 jours dans l'historique (migration 116, réglage
// serveur economy_config.history_days). Le serveur fait foi ; le client
// filtre aussi, pour qu'un profil échu disparaisse même sans recharger.
const HISTORY_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

function historyMsLeft(swipedAt: string): number {
  return new Date(swipedAt).getTime() + HISTORY_DAYS * DAY_MS - Date.now();
}

// « Plus que 3 j », « Dernier jour » : le temps qu'il reste pour se raviser.
function historyLeftLabel(swipedAt: string): string {
  const days = Math.ceil(historyMsLeft(swipedAt) / DAY_MS);
  if (days <= 1) return 'Dernier jour';
  return `Plus que ${days} j`;
}

// Historique des profils passés : on peut se raviser et liker (le rewind,
// payant en pièces depuis la migration 106, avec confirmation avant, et
// soumis à la même limite du jour que partout, 25 ou 200 likes selon que le
// profil est vérifié), ou écrire directement un premier message, comme
// depuis Rencontres.
//
// Deux historiques, deux durées de vie. Sans paramètre, c'est celui de
// Rencontres, permanent. Avec `eventId`, c'est celui de la soirée en cours :
// il ne contient que ce qu'on y a recalé ce soir, et il s'efface quand la
// soirée se termine. Les deux ne se mélangent jamais.
export default function History() {
  const router = useRouter();
  const { eventId, eventName } = useLocalSearchParams<{ eventId?: string; eventName?: string }>();
  const { wallet, costs, likeQuota, apply, consumeLike, refresh: refreshWallet } = useWallet();
  const [passed, setPassed] = useState<PassedProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<PassedProfile | null>(null);
  const [busy, setBusy] = useState(false);
  const [dmTarget, setDmTarget] = useState<PassedProfile | null>(null);
  // Fiche d'où vient la feuille de message. Fermer la feuille sans envoyer
  // (Retour Android, croix) rouvre cette fiche, avec ses boutons Discuter et
  // Liker, au lieu de renvoyer à la liste.
  const dmFromProfile = useRef<PassedProfile | null>(null);
  const [insufficientCost, setInsufficientCost] = useState<number | null>(null);

  // Soirée terminée pendant qu'on regardait la liste : elle n'existe plus, on
  // le dit et on referme.
  const eventOver = useCallback(() => {
    Alert.alert(
      'Soirée terminée',
      'La soirée est finie : son historique s’est effacé avec elle. Les matchs, eux, restent.',
      [{ text: 'OK', onPress: () => safeBack(router) }],
    );
  }, [router]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        try {
          const data = eventId ? await getEventPassedProfiles(eventId) : await getPassedProfiles();
          if (!cancelled) setPassed(data);
        } catch (error) {
          if (!cancelled && isEventOverError(error)) eventOver();
          // sinon liste vide en cas d'erreur réseau
        } finally {
          if (!cancelled) setLoading(false);
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [eventId, eventOver]),
  );

  // Croix sur une carte : retire l'entrée de l'historique (le profil ne
  // revient pas pour autant dans le feed Découvrir). Pas de croix en soirée :
  // cet historique-là s'efface tout seul à la fin.
  const hide = async (profile: PassedProfile) => {
    setPassed((prev) => prev.filter((p) => p.user_id !== profile.user_id));
    try {
      await hidePassedProfile(profile.user_id);
    } catch {
      setPassed((prev) => [profile, ...prev]);
    }
  };

  // Le rewind coûte des pièces : on le dit avant, et la personne choisit.
  // Le serveur reste seul juge du débit (il renvoie insufficient_coins si le
  // solde ne suffit plus) ; en mode gratuit le coût vaut 0 et rien ne s'affiche.
  const like = (profile: PassedProfile) => {
    if (busy) return;
    const cost = PAYMENTS_ENABLED ? costs.rewind_cost : 0;
    if (cost <= 0) {
      void sendLike(profile);
      return;
    }
    if (wallet && wallet.balance < cost) {
      setDetail(null);
      setInsufficientCost(cost);
      return;
    }
    Alert.alert(
      'Information',
      `Ce rewind te coûtera ${formatCoins(cost)} ${COIN_NAME_PLURAL}. Tu veux continuer ?`,
      [
        { text: 'Non', style: 'cancel' },
        { text: 'Oui', onPress: () => void sendLike(profile) },
      ],
    );
  };

  const sendLike = async (profile: PassedProfile) => {
    if (busy) return;
    setBusy(true);
    try {
      const result = eventId
        ? await likeFromEventHistory(eventId, profile.user_id)
        : await likeFromHistory(profile.user_id);
      if (result.status === 'limit_reached') {
        const msg = likeLimitMessage(likeQuota, result.limit, result.kind);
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
        return;
      }
      if (result.status === 'insufficient_coins') {
        setDetail(null);
        setInsufficientCost(result.cost);
        refreshWallet();
        return;
      }
      consumeLike();
      if (PAYMENTS_ENABLED && costs.rewind_cost > 0) refreshWallet();
      setDetail(null);
      setPassed((prev) => prev.filter((p) => p.user_id !== profile.user_id));
      if (result.status === 'match') {
        showMatch({
          matchId: result.match_id,
          otherUserId: profile.user_id,
          name: profile.display_name,
          photoPath: profile.photos?.[0]?.path ?? null,
          delayMs: 350,
        });
        return;
      }
      Alert.alert('Like envoyé', `Si ${profile.display_name} te like aussi, c'est un match.`);
    } catch (error) {
      if (isEventOverError(error)) {
        setDetail(null);
        eventOver();
        return;
      }
      if (error instanceof Object && 'message' in error && String(error.message).includes('historique_expire')) {
        setDetail(null);
        setPassed((list) => list.filter((p) => p.user_id !== profile.user_id));
        Alert.alert(
          'Trop tard',
          `Ce profil a quitté ton historique : on peut se raviser pendant ${HISTORY_DAYS} jours.`,
        );
        return;
      }
      Alert.alert('Erreur', "Impossible de liker ce profil pour l'instant.");
    } finally {
      setBusy(false);
    }
  };

  // Même traitement que dans Rencontres : une fois le message parti, la
  // conversation existe et le profil quitte l'historique.
  const onDmResult = (result: DirectMessageResult, target: { user_id: string; display_name: string }) => {
    setDmTarget(null);
    dmFromProfile.current = null;
    if (result.status === 'insufficient_coins') {
      apply({ balance: result.balance });
      setInsufficientCost(result.cost);
      return;
    }
    setPassed((prev) => prev.filter((p) => p.user_id !== target.user_id));
    if (result.status === 'already_sent') {
      apply({ balance: result.balance });
      Alert.alert(
        'Message déjà envoyé',
        `Tu as déjà écrit à ${target.display_name}. Ton message est dans DMs, partie Envoyés.`,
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
    Alert.alert(
      'Message envoyé',
      result.already_matched
        ? `Vous êtes déjà en match avec ${target.display_name} : ton message est parti dans votre conversation.`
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

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScreenHeader title={eventId ? 'Ce soir' : 'Historique'} />
      <Text style={styles.subtitle}>
        {eventId
          ? `Les profils que tu as passés à « ${eventName ?? 'la soirée'} ». Tu peux te raviser tant que la soirée dure : après, cette liste s’efface.`
          : `Les profils que tu as passés ces ${HISTORY_DAYS} derniers jours. Tu as encore une chance de changer d’avis : like-les ou écris-leur. Après ${HISTORY_DAYS} jours, ils quittent la liste.`}
      </Text>
      {loading ? (
        <Centered>
          <ActivityIndicator size="large" color={colors.primary} />
        </Centered>
      ) : passed.length === 0 ? (
        <Centered>
          <Text style={styles.emptyText}>
            {eventId
              ? 'Tu n’as encore passé personne ce soir. Ceux que tu passes dans le paquet de la soirée apparaîtront ici.'
              : `Aucun profil passé ces ${HISTORY_DAYS} derniers jours. Ceux que tu passes dans Rencontres restent ici ${HISTORY_DAYS} jours.`}
          </Text>
        </Centered>
      ) : (
        <FlatList
          data={eventId ? passed : passed.filter((p) => historyMsLeft(p.swiped_at) > 0)}
          numColumns={2}
          keyExtractor={(p) => p.user_id}
          columnWrapperStyle={{ gap: spacing.sm }}
          contentContainerStyle={{ padding: spacing.md, gap: spacing.sm }}
          ListFooterComponent={<Text style={styles.endText}>Fin de la liste</Text>}
          renderItem={({ item }) => (
            <Pressable style={styles.cell} onPress={() => setDetail(item)}>
              {item.photos?.[0] ? (
                <Photo
                  path={item.photos[0].path}
                  style={styles.photo}
                  contentFit="cover"
                />
              ) : (
                <View style={[styles.photo, styles.noPhoto]}>
                  <Text style={styles.noPhotoText}>
                    {item.display_name?.[0]?.toUpperCase() ?? '?'}
                  </Text>
                </View>
              )}
              <View style={styles.cellOverlay}>
                <Text style={styles.cellName} numberOfLines={1}>
                  {item.display_name}, {ageFromBirthDate(item.birth_date)}
                </Text>
                <Text style={styles.cellTime} numberOfLines={1}>
                  {eventId ? timeAgo(item.swiped_at) : historyLeftLabel(item.swiped_at)}
                </Text>
              </View>
              {!eventId && (
                <Pressable style={styles.removeBtn} onPress={() => hide(item)} hitSlop={8}>
                  <Ionicons name="close" size={16} color={onLight.ink} />
                </Pressable>
              )}
            </Pressable>
          )}
        />
      )}

      <ProfileDetailModal
        profile={detail}
        onClose={() => setDetail(null)}
        onLike={detail ? () => like(detail) : undefined}
        likeCost={PAYMENTS_ENABLED && costs.rewind_cost > 0 ? costs.rewind_cost : undefined}
        onMessage={
          detail
            ? () => {
                // Une seule Modal visible à la fois : la fiche se ferme avant.
                dmFromProfile.current = detail;
                setDetail(null);
                setDmTarget(detail);
              }
            : undefined
        }
      />

      <DirectMessageModal
        target={dmTarget}
        onClose={() => {
          const back = dmFromProfile.current;
          dmFromProfile.current = null;
          setDmTarget(null);
          if (back) setDetail(back);
        }}
        onResult={onDmResult}
      />

      <InsufficientCoinsModal cost={insufficientCost} onClose={() => setInsufficientCost(null)} />
    </SafeAreaView>
  );
}
