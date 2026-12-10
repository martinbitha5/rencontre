import type { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useRouter } from '@/hooks/useRouter';
import { useCallback, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CoinIcon } from '@/components/coins';
import {
  FlatHeaderIcon,
  FlatIcon,
  FlatRow,
  FlatSection,
  FlatTitle,
  FlatTopBar,
} from '@/components/FlatScreen';
import { CountUp } from '@/components/motion';
import { COIN_NAME_PLURAL, formatCoins } from '@/config/economy';
import { useWallet } from '@/providers/wallet';
import { colors } from '@/theme';
import { styles } from './Wallet.styles';

function formatDate(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

type Row = {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
  href: string;
};

const ROWS: Row[] = [
  {
    icon: 'add-circle-outline',
    title: 'Recharger',
    subtitle: 'Acheter un pack de pièces',
    href: '/recharge',
  },
  {
    icon: 'gift-outline',
    title: 'Obtenir plus de pièces',
    subtitle: 'Récompenses et parrainage',
    href: '/rewards',
  },
  {
    icon: 'receipt-outline',
    title: 'Transactions',
    subtitle: 'Tout l’historique de ton solde',
    href: '/(tabs)/profile/transactions',
  },
];

// Mon portefeuille, dans la langue visuelle de Discussions (voir
// components/FlatScreen). Le solde vient en tête et répond à « combien il me
// reste » sans défiler.
export default function Wallet() {
  const router = useRouter();
  const { wallet, refresh } = useWallet();
  // Rejoue le comptage du solde à chaque ouverture de l'écran : remonter le
  // CountUp (via key) relance l'animation 0 -> solde.
  const [replay, setReplay] = useState(0);

  useFocusEffect(
    useCallback(() => {
      refresh();
      setReplay((r) => r + 1);
    }, [refresh]),
  );

  const freeLeft = wallet ? Math.max(wallet.free_dm_quota - wallet.free_dms_used, 0) : null;
  // Part périssable du solde : annoncée clairement plutôt que de laisser le
  // solde fondre sans explication le jour de l'échéance.
  const expiring =
    wallet && wallet.expiring_balance > 0 && wallet.expiring_at ? wallet : null;

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <FlatTopBar
        right={<FlatHeaderIcon icon="refresh" onPress={refresh} label="Actualiser le solde" />}
      />

      <ScrollView contentContainerStyle={styles.content}>
        <FlatTitle title="Portefeuille" />

        <FlatSection title="Solde" first />
        <View style={styles.balanceRow}>
          {wallet ? (
            <CountUp
              key={replay}
              value={wallet.balance}
              duration={1100}
              format={formatCoins}
              style={styles.balanceValue}
            />
          ) : (
            <Text style={styles.balanceValue}>–</Text>
          )}
          <CoinIcon size={26} color={colors.gold} />
        </View>
        <Text style={styles.balanceUnit}>{COIN_NAME_PLURAL}</Text>
        {expiring && (
          <Text style={styles.balanceSub}>
            Dont {formatCoins(expiring.expiring_balance)} {COIN_NAME_PLURAL}
            {" valables jusqu'au "}
            {formatDate(expiring.expiring_at!)}
          </Text>
        )}
        {freeLeft !== null && (
          <Text style={styles.balanceSub}>Messages directs gratuits restants : {freeLeft}</Text>
        )}

        <FlatSection title="Gérer" />
        {ROWS.map((row) => (
          <FlatRow
            key={row.href}
            icon={<FlatIcon name={row.icon} />}
            title={row.title}
            subtitle={row.subtitle}
            onPress={() => router.push(row.href as never)}
          />
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
