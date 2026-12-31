import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { showMatch } from '@/components/MatchCelebration';
import { ProfileDetailModal } from '@/components/ProfileDetailModal';
import { showToast } from '@/components/TopToast';
import { Button } from '@/components/ui';
import { PAYMENTS_ENABLED } from '@/config/features';
import { useRouter } from '@/hooks/useRouter';
import { useAuth } from '@/providers/auth';
import { useWallet } from '@/providers/wallet';
import {
  getActiveMatchWith,
  getPassedProfiles,
  getProfileView,
  likeFromHistory,
  sendSwipe,
} from '@/services/api';
import { colors, spacing } from '@/theme';
import type { Profile, ViewableProfile } from '@/types';
import { haptic } from '@/utils/haptics';
import { isProfileId, keepSharedProfile } from '@/utils/profileLink';

// La fiche lue en base porte aussi ces champs, absents des profils du fil.
type SharedView = ViewableProfile & Partial<Pick<Profile, 'incognito' | 'looking_for'>>;

type State =
  | { kind: 'loading' }
  | { kind: 'missing' }
  | { kind: 'error' }
  | { kind: 'ready'; profile: SharedView };

// Profil ouvert par un lien partagé. Les règles habituelles tiennent : compte
// bloqué, en pause ou supprimé, le serveur ne rend rien ; profil invisible,
// seuls ses matchs le voient.
export default function SharedProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, profile: me } = useAuth();
  const { consumeLike } = useWallet();
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [liked, setLiked] = useState(false);
  const myId = session?.user.id;
  const ready = !!me?.is_onboarded;

  useEffect(() => {
    if (ready) return;
    // Pas encore de compte complet : Gate envoie ailleurs, le profil attend.
    if (isProfileId(id)) keepSharedProfile(id);
  }, [id, ready]);

  useEffect(() => {
    if (!ready || !myId) return;
    let alive = true;
    const load = async (): Promise<State> => {
      if (!isProfileId(id)) return { kind: 'missing' };
      const profile = (await getProfileView(id)) as SharedView | null;
      if (!profile) return { kind: 'missing' };
      if (profile.incognito && id !== myId && !(await getActiveMatchWith(id))) {
        return { kind: 'missing' };
      }
      return { kind: 'ready', profile };
    };
    load()
      .catch((): State => ({ kind: 'error' }))
      .then((next) => {
        if (alive) setState(next);
      });
    return () => {
      alive = false;
    };
  }, [id, myId, ready, attempt]);

  // dismissTo et non back : la fiche ouvre parfois l'app, il n'y a alors rien
  // derrière. Et un retour fermerait la fenêtre de navigation, ce qui
  // empêcherait « Ouvrir la conversation » (voir hooks/useRouter).
  const leave = useCallback(() => router.dismissTo('/(tabs)'), [router]);

  const like = async (profile: SharedView) => {
    if (busy) return;
    setBusy(true);
    haptic.impact();
    try {
      // Déjà passé dans Rencontres : swipe() garderait l'ancien choix, le
      // like se fait alors par l'historique.
      const passed = (await getPassedProfiles()).some((p) => p.user_id === profile.user_id);
      if (passed && PAYMENTS_ENABLED) {
        // Ce like-là coûte des pièces : il se confirme dans l'historique.
        leave();
        router.push('/history');
        return;
      }
      const result = passed
        ? await likeFromHistory(profile.user_id)
        : await sendSwipe(profile.user_id, true);
      if (result.status === 'limit_reached') {
        // Alert et non bandeau : la fiche, en plein écran, le cacherait.
        Alert.alert('Limite atteinte', 'Tu as utilisé tous tes likes du jour. Reviens demain.');
        return;
      }
      if (result.status === 'insufficient_coins') return;
      setLiked(true);
      if (result.status === 'match') {
        consumeLike();
        leave();
        showMatch({
          matchId: result.match_id,
          otherUserId: profile.user_id,
          name: profile.display_name,
          photoPath: profile.photos?.[0]?.path ?? null,
        });
        return;
      }
      const already = result.status === 'already_liked';
      if (!already) consumeLike();
      leave();
      showToast({
        text: already
          ? `Tu as déjà liké ${profile.display_name}.`
          : `Ton like est envoyé à ${profile.display_name}.`,
        tone: already ? 'info' : 'success',
      });
    } catch {
      Alert.alert('Erreur', "Ton like n'est pas parti. Réessaie.");
    } finally {
      setBusy(false);
    }
  };

  if (state.kind === 'ready') {
    const { profile } = state;
    const isSelf = profile.user_id === myId;
    // Mêmes règles que Rencontres (migration 122) : le lien ne permet pas de
    // liker quelqu'un que le fil n'aurait jamais proposé.
    const canLike =
      !isSelf &&
      !liked &&
      me?.looking_for === profile.gender &&
      (profile.looking_for === me?.gender ||
        (me?.gender === 'femme' && profile.gender === 'femme'));
    return (
      <View style={styles.safe}>
        <ProfileDetailModal
          profile={profile}
          onClose={leave}
          isSelf={isSelf}
          onLike={canLike ? () => like(profile) : undefined}
        />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.center}>
        {state.kind === 'loading' ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          <>
            <Text style={styles.title}>
              {state.kind === 'missing' ? "Ce profil n'est plus disponible" : 'Connexion instable'}
            </Text>
            <Text style={styles.text}>
              {state.kind === 'missing'
                ? 'La personne a peut-être masqué ou supprimé son compte.'
                : "Le profil n'a pas pu s'ouvrir."}
            </Text>
            {state.kind === 'error' && (
              <Button
                title="Réessayer"
                onPress={() => {
                  setState({ kind: 'loading' });
                  setAttempt((n) => n + 1);
                }}
              />
            )}
            <Button
              title="Voir les rencontres"
              variant={state.kind === 'error' ? 'ghost' : 'primary'}
              onPress={leave}
            />
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, justifyContent: 'center', padding: spacing.lg, gap: spacing.md },
  title: { fontSize: 22, fontWeight: '800', color: colors.text, textAlign: 'center' },
  text: { fontSize: 16, color: colors.textMuted, textAlign: 'center' },
});
