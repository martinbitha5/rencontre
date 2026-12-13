import { useRouter } from '@/hooks/useRouter';
import { useState } from 'react';
import { Platform, ScrollView, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Mascot } from '@/components/mascot';
import {
  flat,
  FlatIcon,
  FlatRow,
  FlatSection,
  FlatTitle,
  FlatTopBar,
} from '@/components/FlatScreen';
import { GlassSurface, PressableScale } from '@/components/motion';
import { Button } from '@/components/ui';
import { INCOGNITO_PLANS, planSavingPercent } from '@/config/economy';
import { INCOGNITO_PERKS as PERKS } from '@/config/incognito';
import { spacing } from '@/theme';
import { storePriceLabel, useStorePrices } from '@/hooks/useStorePrices';
import { styles } from './Incognito.styles';

// Ce que l'abonnement débloque vit dans config/incognito.ts : la même liste
// nourrit la feuille d'introduction du profil, une promesse ne peut pas
// diverger d'un écran à l'autre.

export default function Incognito() {
  const router = useRouter();
  const storeName = Platform.OS === 'ios' ? 'App Store' : 'Google Play';
  // La barre du bas est en verre pleine largeur : elle file jusqu'au bord de
  // l'écran, et le bouton remonte au-dessus de la barre de gestes.
  const insets = useSafeAreaInsets();
  const [selected, setSelected] = useState(1);
  const storePrices = useStorePrices();

  const subscribe = () => {
    const plan = INCOGNITO_PLANS[selected] ?? INCOGNITO_PLANS[0];
    router.push({ pathname: '/payment', params: { kind: 'incognito', id: plan.id } });
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlatTopBar />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.titleRow}>
          <View style={{ flex: 1 }}>
            <FlatTitle
              title="Passe en mode Invisible"
              subtitle="Disparais du fil public tout en gardant le contrôle."
            />
          </View>
          {/* La mascotte de l'app : l'écran vend un abonnement, il mérite un
              accueil qui a de la personnalité. */}
          <Mascot variant="views" size={72} />
        </View>

        <FlatSection title="Ce que tu débloques" />
        {PERKS.map((perk) => (
          <FlatRow
            key={perk.title}
            icon={<FlatIcon name={perk.icon} />}
            title={perk.title}
            subtitle={perk.text}
          />
        ))}

        <FlatSection title="Nos forfaits" />
        {/* Les forfaits gardent leurs cartes côte à côte d'origine. */}
        <View style={styles.plansRow}>
          {INCOGNITO_PLANS.map((plan, i) => {
            const saving = planSavingPercent(plan);
            const active = selected === i;
            return (
              <PressableScale
                key={plan.id}
                onPress={() => setSelected(i)}
                containerStyle={styles.planOuter}
                style={[styles.plan, active && styles.planActive]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`Forfait ${plan.months} mois, ${
                  Platform.OS === 'web' ? plan.priceCdfLabel : storePriceLabel(storePrices, plan.id)
                }`}
              >
                <View style={[styles.planBadge, saving <= 0 && styles.planBadgeEmpty]}>
                  <Text style={styles.planBadgeText}>
                    {saving > 0 ? `Économise ${saving} %` : ' '}
                  </Text>
                </View>
                <View style={styles.planBody}>
                  <Text style={styles.planMonths}>
                    {plan.months} <Text style={styles.planMonthsUnit}>Mois</Text>
                  </Text>
                  <Text style={styles.planPrice}>
                    {Platform.OS === 'web' ? plan.priceCdfLabel : storePriceLabel(storePrices, plan.id)}
                  </Text>
                  <Text style={styles.planPriceUsd}>
                    {Platform.OS === 'web' ? `ou ${plan.price}` : `${storeName} ou Mobile Money`}
                  </Text>
                </View>
              </PressableScale>
            );
          })}
        </View>

        <Text style={flat.note}>
          {"Abonnement sans engagement : il ne se renouvelle pas tout seul, tu reprends la main à l'échéance."}
        </Text>
      </ScrollView>

      <GlassSurface intensity={60} style={styles.footer}>
        <View style={[styles.footerInner, { paddingBottom: spacing.md + insets.bottom }]}>
          <Button title="Continuer" variant="secondary" onPress={subscribe} />
        </View>
      </GlassSurface>
    </SafeAreaView>
  );
}
