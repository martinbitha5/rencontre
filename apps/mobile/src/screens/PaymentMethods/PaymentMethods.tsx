import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useRouter } from '@/hooks/useRouter';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CongoFlag, DrcFlag, OperatorLogo, PackIcon, type OperatorBrandId } from '@/components/brand';
import { ScreenHeader, SectionLabel } from '@/components/ui';
import {
  findPurchase,
  MOBILE_MONEY_COUNTRIES,
  mobileMoneyPrice,
  operatorsFor,
  type MobileMoneyCountry,
} from '@/config/economy';
import { useMyCountry } from '@/utils/countries';
import { useAuth } from '@/providers/auth';
import { useWallet } from '@/providers/wallet';
import { getStoreOffer, purchaseStoreProduct, restoreStorePurchases } from '@/services/revenuecat';
import { getWallet } from '@/services/api';
import type { Wallet } from '@/types';
import { colors } from '@/theme';
import { styles } from './PaymentMethods.styles';

// Choix du moyen de paiement : récap de l'achat (pack de pièces ou abonnement
// Incognito, l'écran ne fait pas la différence), puis le store (App Store /
// Google Play) et, en second moyen, Mobile Money via pawaPay (seul moyen sur
// le web). Décision du 10/12/2026 : Mobile Money aussi dans les apps natives,
// malgré le risque de refus à la revue (Apple 3.1.1, Google Play Billing).
//
// Après un achat sur le store, le crédit n'est PAS fait par l'app : RevenueCat
// prévient le serveur (fonction revenuecat-webhook), qui crédite. L'écran
// attend donc de voir le solde ou l'échéance Incognito bouger avant de
// confirmer, au plus WAIT_MS.
const WAIT_MS = 30_000;
const POLL_MS = 2_500;

async function waitForCredit(before: Wallet | null, kind: string): Promise<boolean> {
  const deadline = Date.now() + WAIT_MS;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, POLL_MS));
    try {
      const now = await getWallet();
      if (kind === 'incognito') {
        if (now.incognito_until && now.incognito_until !== before?.incognito_until) return true;
      } else if (now.balance > (before?.balance ?? 0)) {
        return true;
      }
    } catch {
      // réseau instable : on retente au tour suivant
    }
  }
  return false;
}

export default function PaymentMethods() {
  const router = useRouter();
  const params = useLocalSearchParams<{ kind?: string; id?: string }>();
  const purchase = findPurchase(params.kind, params.id);
  const { session } = useAuth();
  const { refresh } = useWallet();
  const [storePrice, setStorePrice] = useState<string | null>(null);
  const [loadedProductId, setLoadedProductId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Achat payé, crédit attendu du serveur.
  const [waiting, setWaiting] = useState(false);

  // Pays Mobile Money : celui du profil par défaut, changeable d'un appui
  // (un Congolais de Brazzaville de passage à Kinshasa paie avec son numéro).
  const myCountry = useMyCountry();
  const [mmPick, setMmPick] = useState<MobileMoneyCountry | null>(null);
  const mmCountry: MobileMoneyCountry = mmPick ?? (myCountry === 'CG' ? 'CG' : 'CD');
  const mmPrice = mobileMoneyPrice(purchase, mmCountry);

  const isMobileStore = Platform.OS === 'ios' || Platform.OS === 'android';
  const storeName = Platform.OS === 'ios' ? 'App Store' : 'Google Play';

  useEffect(() => {
    let active = true;
    if (!isMobileStore || !session?.user.id) return;

    getStoreOffer(purchase.id, session.user.id).then((offer) => {
      if (!active) return;
      setStorePrice(offer?.price ?? null);
      setLoadedProductId(purchase.id);
    });

    return () => {
      active = false;
    };
  }, [isMobileStore, purchase.id, session?.user.id]);

  const payWithStore = async () => {
    if (!session?.user.id) {
      Alert.alert('Connexion requise', 'Reconnecte-toi puis réessaie cet achat.');
      return;
    }

    setBusy(true);
    const before = await getWallet().catch(() => null);
    const status = await purchaseStoreProduct(purchase.id, session.user.id);
    setBusy(false);

    if (status === 'cancelled') return;
    if (status === 'unavailable') {
      Alert.alert('Offre indisponible', `Le produit n’est pas encore proposé par ${storeName}.`);
      return;
    }
    if (status === 'error') {
      Alert.alert('Achat non abouti', 'Le store n’a pas pu terminer cet achat. Réessaie.');
      return;
    }

    setWaiting(true);
    const credited = await waitForCredit(before, purchase.kind);
    await refresh();
    setWaiting(false);
    if (credited) {
      Alert.alert(
        'Achat confirmé',
        purchase.kind === 'incognito'
          ? 'Ton mode Invisible est activé. Merci !'
          : `${purchase.detail} ajoutées à ton solde. Merci !`,
        [{ text: 'OK', onPress: () => router.back() }],
      );
    } else {
      Alert.alert(
        'Paiement reçu',
        'Le store a confirmé ton paiement. Le crédit arrive dans quelques instants : tu n’as rien à refaire.',
        [{ text: 'OK', onPress: () => router.back() }],
      );
    }
  };

  const restorePurchases = async () => {
    if (!session?.user.id) return;
    setBusy(true);
    const restored = await restoreStorePurchases(session.user.id);
    await refresh();
    setBusy(false);
    Alert.alert(
      restored ? 'Achats synchronisés' : 'Restauration indisponible',
      restored
        ? 'Tes achats ont été synchronisés avec ce compte.'
        : 'La restauration n’a pas abouti. Vérifie ta connexion et réessaie.',
    );
  };

  const storeLoading = isMobileStore && !!session?.user.id && loadedProductId !== purchase.id;
  const displayedStorePrice = storeLoading
    ? 'Chargement…'
    : loadedProductId === purchase.id
      ? storePrice ?? 'Indisponible'
      : 'Indisponible';

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScreenHeader
        title={isMobileStore ? `Paiement ${storeName}` : 'Paiement local'}
        right={Platform.OS === 'web' ? (mmCountry === 'CG' ? <CongoFlag width={28} /> : <DrcFlag width={28} />) : null}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.recap}>
          <PackIcon id={purchase.icon} size={28} />
          <Text style={styles.recapPack}>{purchase.title}</Text>
          <Text style={styles.recapCoins}>{purchase.detail}</Text>
          <Text style={styles.recapPrice}>
            {isMobileStore ? displayedStorePrice : mmPrice}
          </Text>
          {!!purchase.validityDays && !isMobileStore && (
            <Text style={styles.recapValidity}>Valables {purchase.validityDays} jours</Text>
          )}
          <Text style={styles.recapHint}>
            {isMobileStore
              ? `Paie avec ${storeName} ou par Mobile Money.`
              : 'Sélectionne ton opérateur Mobile Money.'}
          </Text>
        </View>

        {isMobileStore && (
          <>
            <SectionLabel>{Platform.OS === 'ios' ? 'Achat intégré' : 'Achat Google Play'}</SectionLabel>
            <View style={styles.group}>
              <Pressable
                disabled={busy || !storePrice}
                style={({ pressed }) => [styles.row, pressed && !busy && { opacity: 0.7 }]}
                onPress={payWithStore}
              >
                <View style={styles.rowIcon}>
                  <Ionicons
                    name={Platform.OS === 'ios' ? 'logo-apple' : 'logo-google-playstore'}
                    size={20}
                    color={colors.primary}
                  />
                </View>
                <Text style={styles.rowLabel}>{storeName}</Text>
                {busy || storeLoading ? (
                  <ActivityIndicator color={colors.primary} />
                ) : (
                  <Text style={styles.rowDetail}>{displayedStorePrice}</Text>
                )}
                <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
              </Pressable>
            </View>
          </>
        )}

        {/* Mobile Money (pawaPay), second moyen de paiement sur iOS et
            Android, seul moyen sur le web. Même tunnel que sur le web :
            numéro (/mobile-money), récap (/checkout), puis crédit accordé par
            pawapay-return seul, après revérification du dépôt. */}
        {isMobileStore && <SectionLabel>Mobile Money</SectionLabel>}
        <View style={styles.countryRow}>
          {(['CD', 'CG'] as const).map((c) => (
            <Pressable
              key={c}
              onPress={() => setMmPick(c)}
              style={[styles.countryChip, mmCountry === c && styles.countryChipOn]}
              accessibilityRole="radio"
              accessibilityState={{ checked: mmCountry === c }}
            >
              {c === 'CD' ? <DrcFlag width={22} /> : <CongoFlag width={22} />}
              <Text style={styles.countryChipText}>{MOBILE_MONEY_COUNTRIES[c].name}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.group}>
          {operatorsFor(MOBILE_MONEY_COUNTRIES[mmCountry].currency).map((op) => (
            <Pressable
              key={op.id}
              disabled={busy}
              style={({ pressed }) => [styles.row, pressed && !busy && { opacity: 0.7 }]}
              onPress={() =>
                router.push({
                  pathname: '/mobile-money',
                  params: { kind: purchase.kind, id: purchase.id, operator: op.id, country: mmCountry },
                })
              }
            >
              <OperatorLogo id={op.id as OperatorBrandId} size={38} />
              <Text style={styles.rowLabel}>{op.name}</Text>
              <Text style={styles.rowDetail}>{mmPrice}</Text>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </Pressable>
          ))}
        </View>

        {Platform.OS === 'ios' && (
          <Pressable
            disabled={busy}
            onPress={restorePurchases}
            style={({ pressed }) => [styles.row, pressed && !busy && { opacity: 0.7 }]}
          >
            <Text style={styles.rowLabel}>Restaurer mes achats</Text>
            <Ionicons name="refresh" size={18} color={colors.primary} />
          </Pressable>
        )}

        <Text style={styles.secure}>Tous les paiements sont sécurisés et cryptés.</Text>
      </ScrollView>

      {waiting && (
        <View style={styles.waitOverlay} accessibilityLiveRegion="polite">
          <View style={styles.waitCard}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.waitTitle}>Paiement confirmé</Text>
            <Text style={styles.waitText}>
              {purchase.kind === 'incognito'
                ? 'On active ton mode Invisible…'
                : 'On crédite ton solde…'}
            </Text>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}
