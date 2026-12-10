import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from 'expo-router';
import { useRouter } from '@/hooks/useRouter';
import { useCallback, useState } from 'react';
import { Alert, ScrollView, Share, Text, View } from 'react-native';
import { KeyboardAvoidingView } from '@/components/keyboard';
import { SafeAreaView } from 'react-native-safe-area-context';
import { claimReward, getRewards, redeemReferralCode } from '@/services/api';
import { CoinIcon } from '@/components/coins';
import { PressableScale, Reveal } from '@/components/motion';
import { Button, Input, ScreenHeader } from '@/components/ui';
import { COIN_NAME_PLURAL, formatCoins } from '@/config/economy';
import { useWallet } from '@/providers/wallet';
import { colors } from '@/theme';
import type { RewardKind, RewardsState } from '@/types';
import { styles } from './Rewards.styles';

const SITE = 'https://zola-rdc.com';

// Libellés des primes. L'ordre d'affichage suit celui renvoyé par le serveur.
const REWARD_COPY: Record<RewardKind, { icon: keyof typeof Ionicons.glyphMap; title: string; text: string }> = {
  referral: {
    icon: 'people-outline',
    title: 'Parraine un ami',
    text: "Pour chaque ami que tu invites et qui fait vérifier son compte.",
  },
  share_app: {
    icon: 'share-social-outline',
    title: "Partage l'application",
    text: "Fais connaître Zola autour de toi, une seule fois.",
  },
  verify_account: {
    icon: 'shield-checkmark-outline',
    title: 'Certifie ton compte',
    text: 'Les profils vérifiés sont mieux mis en avant et reçoivent plus de réponses.',
  },
};

export default function Rewards() {
  const router = useRouter();
  const { refresh } = useWallet();
  const [state, setState] = useState<RewardsState | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  const reload = useCallback(() => {
    getRewards()
      .then(setState)
      .catch(() => {});
    refresh();
  }, [refresh]);

  useFocusEffect(reload);

  // Le crédit est décidé par le serveur : on ne fait qu'annoncer le résultat.
  const claim = async (kind: RewardKind) => {
    setBusy(true);
    try {
      const res = await claimReward(kind);
      if (res.status === 'granted') {
        Alert.alert(
          'Pièces créditées',
          `+${formatCoins(res.amount)} ${COIN_NAME_PLURAL} ajoutées à ton solde.`,
        );
      } else if (res.status === 'not_eligible') {
        Alert.alert(
          'Pas encore',
          "Fais d'abord vérifier ton profil, la prime tombera juste après.",
        );
      } else if (res.status === 'already_claimed') {
        Alert.alert('Déjà reçue', 'Cette récompense a déjà été créditée.');
      }
      reload();
    } catch {
      Alert.alert('Erreur', 'Impossible de contacter le serveur. Réessaie.');
    } finally {
      setBusy(false);
    }
  };

  const shareApp = async () => {
    try {
      // Le partage porte le code de parrainage : l'ami qui s'inscrit avec
      // rattache son compte à celui qui a partagé.
      const referral = state?.referral_code
        ? ` À l'inscription, entre mon code de parrainage ${state.referral_code}.`
        : '';
      const res = await Share.share({
        message: `Rejoins-moi sur Zola, l'application de rencontre en RDC.${referral} ${SITE}`,
      });
      if (res.action === Share.sharedAction) await claim('share_app');
    } catch {
      // partage annulé : rien à faire
    }
  };

  const submitCode = async () => {
    setBusy(true);
    try {
      const res = await redeemReferralCode(code.trim().toUpperCase());
      const message = {
        ok: 'Code enregistré. Ton parrain sera récompensé dès que ton compte sera vérifié.',
        already_referred: 'Tu as déjà un parrain.',
        unknown_code: "Ce code n'existe pas.",
        self_referral: 'On ne peut pas se parrainer soi-même.',
        too_late: 'Ton compte est déjà vérifié, le code ne peut plus être ajouté.',
      }[res.status];
      Alert.alert(res.status === 'ok' ? 'Merci' : 'Code refusé', message);
      if (res.status === 'ok') setCode('');
      reload();
    } catch {
      Alert.alert('Erreur', 'Impossible de contacter le serveur. Réessaie.');
    } finally {
      setBusy(false);
    }
  };

  const onPressReward = (kind: RewardKind, claimed: boolean) => {
    if (claimed) return;
    // Le parrainage a son propre écran (code, avantages, invitation).
    if (kind === 'referral') return router.push('/referral');
    if (kind === 'share_app') return shareApp();
    if (!state?.is_verified) return router.push('/verify-profile');
    return claim('verify_account');
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScreenHeader title="Obtenir des pièces" />
      {/* Le champ du code de parrainage vit en bas de la page : sans ça, le
          clavier le recouvrait et le bouton Valider exigeait deux appuis. */}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
      >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <LinearGradient
          colors={[colors.washFrom, colors.washTo]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.hero}
        >
          <Text style={styles.heroTitle}>RÉCOMPENSES</Text>
          <Text style={styles.heroText}>
            Gagne des {COIN_NAME_PLURAL} gratuites en effectuant des actions simples qui
            contribuent à notre croissance.
          </Text>
          <View style={styles.heroPill}>
            <Text style={styles.heroPillText}>
              Solde : {state ? formatCoins(state.balance) : '–'}
            </Text>
            <CoinIcon size={15} />
          </View>
        </LinearGradient>

        <View style={styles.sheet}>
          <PressableScale
            style={[styles.card, styles.cardFeatured]}
            onPress={() => router.push('/recharge')}
            accessibilityRole="button"
            accessibilityLabel="Acheter des pièces"
          >
            <View style={styles.badge}>
              <Text style={styles.badgeText}>Recommandé</Text>
            </View>
            <View style={[styles.cardIcon, styles.cardIconFeatured]}>
              <CoinIcon size={22} />
            </View>
            <View style={styles.cardBody}>
              <Text style={styles.cardTitle}>Acheter des pièces</Text>
              <Text style={styles.cardText}>
                Grâce aux {COIN_NAME_PLURAL}, tu peux discuter avec qui tu veux sur
                {" l'application."}
              </Text>
            </View>
          </PressableScale>

          {(state?.rewards ?? []).map((reward, i) => {
            const copy = REWARD_COPY[reward.kind];
            if (!copy) return null;
            return (
              <Reveal key={reward.kind} index={i}>
                <PressableScale
                  disabled={busy || reward.claimed}
                  style={[styles.card, reward.claimed && styles.cardDone]}
                  onPress={() => onPressReward(reward.kind, reward.claimed)}
                  accessibilityRole="button"
                  accessibilityLabel={`${copy.title}, ${reward.claimed ? 'déjà reçue' : `${reward.amount} pièces`}`}
                >
                <View style={styles.amountPill}>
                  {reward.claimed ? (
                    <Ionicons name="checkmark" size={16} color={colors.success} />
                  ) : (
                    <>
                      <Text style={styles.amountText}>{formatCoins(reward.amount)}</Text>
                      <CoinIcon size={12} />
                    </>
                  )}
                </View>
                <View style={styles.cardBody}>
                  <Text style={styles.cardTitle}>{copy.title}</Text>
                  <Text style={styles.cardText}>{copy.text}</Text>
                  {reward.kind === 'referral' && !!state?.referral_code && (
                    <Text style={styles.codeLine}>
                      Ton code : <Text style={styles.code}>{state.referral_code}</Text>
                      {state.referrals_paid > 0
                        ? ` · ${state.referrals_paid} filleul${state.referrals_paid > 1 ? 's' : ''} récompensé${state.referrals_paid > 1 ? 's' : ''}`
                        : ''}
                    </Text>
                  )}
                </View>
                  <Ionicons
                    name={reward.claimed ? 'checkmark-circle' : 'chevron-forward'}
                    size={reward.claimed ? 20 : 18}
                    color={reward.claimed ? colors.success : colors.textMuted}
                  />
                </PressableScale>
              </Reveal>
            );
          })}

          {/* L'incognito n'est pas une récompense en pièces : il a sa propre
              section pour ne pas se faire passer pour une prime gratuite. */}
          <Text style={styles.sectionLabel}>Aller plus loin</Text>
          <PressableScale
            style={styles.card}
            onPress={() => router.push('/incognito')}
            accessibilityRole="button"
            accessibilityLabel="Deviens invisible"
          >
            <View style={styles.cardIcon}>
              <Ionicons name="eye-off-outline" size={22} color={colors.primary} />
            </View>
            <View style={styles.cardBody}>
              <Text style={styles.cardTitle}>Deviens invisible</Text>
              <Text style={styles.cardText}>
                Passe en mode Invisible : ton profil sort du fil Rencontres et ton statut en
                ligne reste privé.
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </PressableScale>

          {state && !state.has_sponsor && !state.is_verified && (
            <View style={styles.sponsorBox}>
              <Text style={styles.sponsorTitle}>Tu as un code de parrainage ?</Text>
              <Text style={styles.cardText}>
                Entre-le avant la vérification de ton compte pour que ton parrain soit
                récompensé.
              </Text>
              <Input
                placeholder="Ex. TJXFDJ"
                autoCapitalize="characters"
                maxLength={6}
                value={code}
                onChangeText={setCode}
              />
              <Button
                title="Valider le code"
                onPress={submitCode}
                loading={busy}
                disabled={code.trim().length < 6}
              />
            </View>
          )}
        </View>
      </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
