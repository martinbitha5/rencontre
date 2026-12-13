import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useRouter } from '@/hooks/useRouter';
import { useCallback, useState } from 'react';
import { Alert, ScrollView, Share, Text, View } from 'react-native';
import { KeyboardAvoidingView } from '@/components/keyboard';
import { SafeAreaView } from 'react-native-safe-area-context';
import { claimReward, getRewards, redeemReferralCode } from '@/services/api';
import { CoinIcon } from '@/components/coins';
import {
  flat,
  FlatIcon,
  FlatRow,
  FlatSection,
  FlatTag,
  FlatTitle,
  FlatTopBar,
} from '@/components/FlatScreen';
import { Button, Input } from '@/components/ui';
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
      <FlatTopBar />
      {/* Le champ du code de parrainage vit en bas de la page : sans ça, le
          clavier le recouvrait et le bouton Valider exigeait deux appuis. */}
      <KeyboardAvoidingView style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <FlatTitle
            title="Obtenir des pièces"
            subtitle={`Gagne des ${COIN_NAME_PLURAL} gratuites avec des actions simples qui font grandir Zola.`}
          />
          <View style={styles.balanceLine}>
            <Text style={styles.balanceText}>
              Solde : {state ? formatCoins(state.balance) : '–'}
            </Text>
            <CoinIcon size={15} />
          </View>

          <FlatSection title="Acheter" />
          <FlatRow
            icon={
              <FlatIcon>
                <CoinIcon size={26} />
              </FlatIcon>
            }
            title="Acheter des pièces"
            titleExtra={<FlatTag label="Recommandé" />}
            subtitle={`Discute avec qui tu veux grâce aux ${COIN_NAME_PLURAL}.`}
            onPress={() => router.push('/recharge')}
            accessibilityLabel="Acheter des pièces"
          />

          {(state?.rewards ?? []).length > 0 && <FlatSection title="Récompenses" />}
          {(state?.rewards ?? []).map((reward) => {
            const copy = REWARD_COPY[reward.kind];
            if (!copy) return null;
            return (
              <FlatRow
                key={reward.kind}
                icon={<FlatIcon name={copy.icon} />}
                title={copy.title}
                subtitle={
                  <>
                    <Text style={styles.rowText}>{copy.text}</Text>
                    {reward.kind === 'referral' && !!state?.referral_code && (
                      <Text style={styles.codeLine}>
                        Ton code : <Text style={styles.code}>{state.referral_code}</Text>
                        {state.referrals_paid > 0
                          ? ` · ${state.referrals_paid} filleul${state.referrals_paid > 1 ? 's' : ''} récompensé${state.referrals_paid > 1 ? 's' : ''}`
                          : ''}
                      </Text>
                    )}
                  </>
                }
                right={
                  reward.claimed ? (
                    <Ionicons name="checkmark-circle" size={24} color={colors.success} />
                  ) : (
                    <View style={styles.amount}>
                      <Text style={flat.value}>+{formatCoins(reward.amount)}</Text>
                      <CoinIcon size={13} />
                    </View>
                  )
                }
                chevron={!reward.claimed}
                dimmed={reward.claimed}
                disabled={busy || reward.claimed}
                onPress={() => onPressReward(reward.kind, reward.claimed)}
                accessibilityLabel={`${copy.title}, ${reward.claimed ? 'déjà reçue' : `${reward.amount} pièces`}`}
              />
            );
          })}

          {/* L'incognito n'est pas une récompense en pièces : il a sa propre
              section pour ne pas se faire passer pour une prime gratuite. */}
          <FlatSection title="Aller plus loin" />
          <FlatRow
            icon={<FlatIcon name="eye-off-outline" />}
            title="Deviens invisible"
            subtitle="Ton profil sort du fil Rencontres et ton statut en ligne reste privé."
            onPress={() => router.push('/incognito')}
          />

          {state && !state.has_sponsor && !state.is_verified && (
            <>
              <FlatSection title="Code de parrainage" />
              <View style={styles.sponsor}>
                <Text style={styles.rowText}>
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
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
