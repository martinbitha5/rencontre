import { Ionicons } from '@expo/vector-icons';
import { useRouter } from '@/hooks/useRouter';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CongoFlag, DrcFlag, PackIcon } from '@/components/brand';
import {
  flat,
  FlatIcon,
  FlatRow,
  FlatSection,
  FlatTag,
  FlatTitle,
  FlatTopBar,
} from '@/components/FlatScreen';
import {
  COIN_NAME,
  COIN_NAME_PLURAL,
  COIN_PACKS,
  formatCoins,
  mobileMoneyPrice,
} from '@/config/economy';
import { useMyCountry } from '@/utils/countries';
import { haptic } from '@/utils/haptics';
import { storePriceLabel, useStorePrices } from '@/hooks/useStorePrices';
import { colors } from '@/theme';
import { styles } from './Recharge.styles';

// Boutique de pièces, dans la langue visuelle de Discussions (voir
// components/FlatScreen) : une rangée sélectionnable par pack, puis le bouton
// Continuer. Le drapeau du pays rappelle que le paiement Mobile Money est
// local. Le crédit du solde se fait côté serveur, jamais par le client.
//
// Les pièces n'achètent que des actions dans l'application. L'entrée en soirée
// ne passe pas par ici : elle se paie au moment du scan.
export default function Recharge() {
  const router = useRouter();
  // Prix Mobile Money dans la devise du pays du profil (CDF ou FCFA).
  const mmCountry = useMyCountry() === 'CG' ? 'CG' : 'CD';
  const [selected, setSelected] = useState(1);
  const storePrices = useStorePrices();
  const web = Platform.OS === 'web';

  const buy = () => {
    const pack = COIN_PACKS[selected] ?? COIN_PACKS[0];
    router.push({ pathname: '/payment', params: { kind: 'coins', id: pack.id } });
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <FlatTopBar
        right={
          <View style={styles.flag}>
            {mmCountry === 'CG' ? <CongoFlag width={28} /> : <DrcFlag width={28} />}
          </View>
        }
      />
      <ScrollView contentContainerStyle={styles.content}>
        <FlatTitle
          title="Obtenir des pièces"
          subtitle={`Achète des ${COIN_NAME_PLURAL} et débloque toutes les options pour prendre le contrôle total de ton expérience.`}
        />

        <FlatSection title="Packs" />
        {COIN_PACKS.map((pack, i) => {
          const active = selected === i;
          return (
            <FlatRow
              key={pack.id}
              icon={
                <FlatIcon>
                  <PackIcon id={pack.icon} size={28} />
                </FlatIcon>
              }
              title={`${pack.name}${pack.validityDays && web ? '*' : ''}`}
              titleExtra={pack.tag ? <FlatTag label={pack.tag} /> : undefined}
              subtitle={
                <>
                  <Text style={styles.coins}>
                    {formatCoins(pack.coins)} {COIN_NAME_PLURAL}
                  </Text>
                  <Text style={styles.price}>
                    {web ? pack.priceCdfLabel : storePriceLabel(storePrices, pack.id)}
                    <Text style={styles.priceAlt}>
                      {web
                        ? `  ou ${pack.price}`
                        : `  ou ${mobileMoneyPrice(pack, mmCountry)} en Mobile Money`}
                    </Text>
                  </Text>
                </>
              }
              right={
                <Ionicons
                  name={active ? 'radio-button-on' : 'radio-button-off'}
                  size={24}
                  color={active ? colors.accent : colors.textMuted}
                />
              }
              chevron={false}
              selected={active}
              onPress={() => {
                haptic.select();
                setSelected(i);
              }}
              accessibilityLabel={`Pack ${pack.name}, ${formatCoins(pack.coins)} ${COIN_NAME_PLURAL}`}
            />
          );
        })}

        {web ? (
          COIN_PACKS.filter((p) => p.validityDays).map((p) => (
            <Text key={p.id} style={flat.note}>
              (*) En Mobile Money, les {COIN_NAME_PLURAL} du pack {p.name} sont valables{' '}
              {p.validityDays} jours et sont dépensées en premier.
            </Text>
          ))
        ) : (
          <Text style={flat.note}>
            Les pièces achetées via le store n’expirent pas. En Mobile Money, celles du pack
            Prestige sont valables 30 jours.
          </Text>
        )}

        <Text style={flat.note}>
          La {COIN_NAME} est la monnaie interne de Zola : un simple solde rechargeable,
          utilisable uniquement dans {"l'application"}.
        </Text>

        <Pressable
          onPress={() => {
            haptic.impact();
            buy();
          }}
          style={({ pressed }) => [
            styles.buyBtn,
            pressed && { backgroundColor: colors.accentPressed, transform: [{ scale: 0.98 }] },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Continuer"
        >
          <Text style={styles.buyText}>Continuer</Text>
        </Pressable>
        <Text style={styles.soon}>
          {web
            ? 'Paiement local par Mobile Money.'
            : 'Paiement sécurisé via le store de ton appareil ou par Mobile Money.'}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
