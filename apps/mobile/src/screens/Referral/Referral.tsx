import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useFocusEffect } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Share, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getRewards, redeemReferralCode } from '@/services/api';
import { track } from '@/services/analytics';
import { Button, ScreenHeader } from '@/components/ui';
import { KeyboardAvoidingView } from '@/components/keyboard';
import { formatCoins } from '@/config/economy';
import { PAYMENTS_ENABLED } from '@/config/features';
import { haptic } from '@/utils/haptics';
import { colors, keyboardAppearance } from '@/theme';
import type { RedeemReferralResult, RewardsState } from '@/types';
import { styles } from './Referral.styles';

const SITE = 'https://zola-rdc.com';

// Écran Parrainage, structure : grand titre avec le montant,
// section « Tu obtiens », section « Avantage pour tes amis », le code avec
// son bouton Copier, le lien FAQ, et le bouton Inviter des amis en bas.
//
// Tant que PAYMENTS_ENABLED vaut false, les montants en pièces sont masqués :
// l'écran se réduit à « Ton code » (copier, inviter) et « Entrer un code ».
// Ce dernier bloc sert à qui a sauté l'étape du code pendant l'inscription.
const REDEEM_MESSAGES: Record<RedeemReferralResult['status'], string> = {
  ok: 'Code enregistré. Merci !',
  already_referred: 'Tu as déjà un parrain.',
  unknown_code: 'Ce code n’existe pas. Vérifie-le.',
  self_referral: 'Tu ne peux pas utiliser ton propre code.',
  too_late: 'Ton profil est déjà vérifié : un code ne peut plus être ajouté.',
};

export default function Referral() {
  const [state, setState] = useState<RewardsState | null>(null);
  const [copied, setCopied] = useState(false);
  const [code, setCode] = useState('');
  const [redeeming, setRedeeming] = useState(false);
  const [redeemMsg, setRedeemMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const reload = useCallback(() => {
    getRewards().then(setState).catch(() => {});
  }, []);
  useFocusEffect(reload);

  const submitCode = async () => {
    const value = code.trim().toUpperCase();
    if (!value || redeeming) return;
    setRedeeming(true);
    setRedeemMsg(null);
    try {
      const res = await redeemReferralCode(value);
      setRedeemMsg({ ok: res.status === 'ok', text: REDEEM_MESSAGES[res.status] });
      if (res.status === 'ok') {
        haptic.success();
        track('referral_code_redeemed', { source: 'settings' });
        setCode('');
        reload();
      }
    } catch {
      setRedeemMsg({ ok: false, text: 'Impossible de contacter le serveur. Réessaie.' });
    } finally {
      setRedeeming(false);
    }
  };

  const sponsorAmount =
    state?.rewards.find((r) => r.kind === 'referral')?.amount ?? 0;
  const friendBonus = state?.referred_bonus ?? 0;

  const copyCode = async () => {
    if (!state) return;
    await Clipboard.setStringAsync(state.referral_code).catch(() => {});
    haptic.success();
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const invite = async () => {
    if (!state) return;
    try {
      await Share.share({
        message: PAYMENTS_ENABLED
          ? `Rejoins-moi sur Zola, l'application de rencontre de la RDC. ` +
            `Inscris-toi avec mon code de parrainage ${state.referral_code} : ` +
            `tu recevras ${formatCoins(friendBonus)} pièces bonus à la vérification de ton compte. ${SITE}`
          : `Rejoins-moi sur Zola, l'application de rencontre de la RDC. ` +
            `À l'inscription, entre mon code de parrainage ${state.referral_code}. ${SITE}`,
      });
    } catch {
      // partage annulé : rien à faire
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <ScreenHeader title="Parrainage" />
      <KeyboardAvoidingView style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {PAYMENTS_ENABLED ? (
        <>
        <Text style={styles.title}>
          Tu veux gagner {sponsorAmount ? formatCoins(sponsorAmount) : '…'} pièces avec
          chaque parrainage ?
        </Text>
        <Text style={styles.subtitle}>
          Pour chaque ami que tu invites avec succès à s’inscrire et à faire vérifier son
          compte.
        </Text>

        <Text style={styles.sectionTitle}>Tu obtiens</Text>
        <View style={styles.benefitRow}>
          <View style={[styles.benefitIcon, styles.benefitIconGift]}>
            <Ionicons name="gift" size={22} color="#16a34a" />
          </View>
          <View style={styles.benefitBody}>
            <Text style={styles.benefitTitle}>
              {formatCoins(sponsorAmount)} pièces gratuites par ami parrainé
            </Text>
            <Text style={styles.benefitText}>
              Créditées dès que ton ami s’inscrit avec ton code et fait vérifier son
              compte.
            </Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Avantage pour tes amis</Text>
        <View style={styles.benefitRow}>
          <View style={[styles.benefitIcon, styles.benefitIconFriend]}>
            <Ionicons name="happy" size={22} color={colors.accent} />
          </View>
          <View style={styles.benefitBody}>
            <Text style={styles.benefitTitle}>
              {formatCoins(friendBonus)} pièces offertes à chaque ami
            </Text>
            <Text style={styles.benefitText}>
              Un bonus crédité à ton ami dès la vérification de son compte, s’il s’est
              inscrit avec ton code.
            </Text>
          </View>
        </View>
        </>
        ) : (
          <>
            <Text style={styles.title}>Invite tes amis sur Zola</Text>
            <Text style={styles.subtitle}>
              Partage ton code : tes amis l’entrent à l’inscription, ou plus tard dans leurs
              paramètres.
            </Text>
          </>
        )}

        <Text style={styles.codeLabel}>Ton code</Text>
        <View style={styles.codeBox}>
          <Text style={styles.codeText}>{state?.referral_code ?? '……'}</Text>
          <Pressable
            style={({ pressed }) => [styles.copyBtn, pressed && { opacity: 0.85 }]}
            onPress={copyCode}
            disabled={!state}
          >
            <Text style={styles.copyBtnText}>{copied ? 'Copié' : 'Copier'}</Text>
          </Pressable>
        </View>

        {state && state.referrals_paid > 0 && (
          <Text style={styles.paidLine}>
            {state.referrals_paid} filleul{state.referrals_paid > 1 ? 's' : ''} déjà
            récompensé{state.referrals_paid > 1 ? 's' : ''}.
          </Text>
        )}

        {/* Entrer le code d'un ami : pour qui a sauté l'étape à l'inscription. */}
        <Text style={styles.codeLabel}>Entrer un code de parrainage</Text>
        {state?.has_sponsor ? (
          <Text style={styles.paidLine}>Ton code de parrainage est déjà enregistré.</Text>
        ) : state?.is_verified ? (
          <Text style={styles.hint}>
            Ton profil est déjà vérifié : un code ne peut plus être ajouté.
          </Text>
        ) : (
          <>
            <View style={styles.codeBox}>
              <TextInput
                keyboardAppearance={keyboardAppearance}
                style={styles.codeInput}
                value={code}
                onChangeText={(t) => {
                  setCode(t.replace(/\s/g, '').toUpperCase());
                  setRedeemMsg(null);
                }}
                placeholder="CODE"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={16}
                returnKeyType="done"
                onSubmitEditing={submitCode}
              />
              <Pressable
                style={({ pressed }) => [
                  styles.copyBtn,
                  (!code.trim() || redeeming) && { opacity: 0.5 },
                  pressed && { opacity: 0.85 },
                ]}
                onPress={submitCode}
                disabled={!code.trim() || redeeming || !state}
                accessibilityRole="button"
                accessibilityLabel="Valider le code"
              >
                {redeeming ? (
                  <ActivityIndicator color={colors.textOnAccent} />
                ) : (
                  <Text style={styles.copyBtnText}>Valider</Text>
                )}
              </Pressable>
            </View>
            {redeemMsg && (
              <Text style={redeemMsg.ok ? styles.paidLine : styles.errorLine}>
                {redeemMsg.text}
              </Text>
            )}
          </>
        )}

        {PAYMENTS_ENABLED && (
        <Text style={styles.faqLine}>
          Tu as d’autres questions ?{' '}
          <Text
            style={styles.faqLink}
            onPress={() => WebBrowser.openBrowserAsync(`${SITE}/faq.html`).catch(() => {})}
          >
            Consulter la FAQ
          </Text>
        </Text>
        )}
      </ScrollView>

      <View style={styles.footer}>
        <Button title="Inviter des amis" onPress={invite} disabled={!state} />
      </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
