import { useLocalSearchParams } from 'expo-router';
import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CityAutocomplete } from '@/components/CityAutocomplete';
import { HeaderBackButton, ScreenHeader } from '@/components/ui';
import { useRouter } from '@/hooks/useRouter';
import { colors, spacing } from '@/theme';
import { pushCityChoice } from '@/utils/citySearchBridge';
import { useCitiesOf } from '@/utils/countries';

// Écran « Chercher une ville », ouvert depuis les filtres. Zola couvre les
// deux Congos : on tape le nom d'une ville de l'un ou de l'autre, les villes
// qui correspondent s'affichent dessous (rien n'est listé avant de taper), on
// touche la bonne et on revient aux filtres avec ce choix (voir
// utils/citySearchBridge). Une ville du Congo voisin montre les profils de
// là-bas.
export default function CitySearch() {
  const router = useRouter();
  const params = useLocalSearchParams<{ ownCityId?: string }>();
  const ownCityId = params.ownCityId ? Number(params.ownCityId) : null;
  const citiesCD = useCitiesOf('CD');
  const citiesCG = useCitiesOf('CG');
  const cities = useMemo(() => [...citiesCD, ...citiesCG], [citiesCD, citiesCG]);

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScreenHeader title="Chercher une ville" left={<HeaderBackButton />} />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.intro}>
          Tape le nom d’une ville de la RDC ou du Congo-Brazzaville. Tu verras les profils de
          cette ville. Ta ville sur ton profil ne change pas.
        </Text>
        <CityAutocomplete
          cities={cities}
          value={null}
          autoFocus
          maxResults={12}
          onChange={(c) => {
            if (!c) return;
            // Ma propre ville revient à « ma ville » (null).
            pushCityChoice({ mode: 'mine', cityId: c.id === ownCityId ? null : c.id });
            router.back();
          }}
          placeholder="Tape le nom d’une ville"
          notFoundText="Aucune ville de ce nom en RDC ni au Congo-Brazzaville."
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, gap: spacing.md },
  intro: { fontSize: 15, color: colors.textMuted, lineHeight: 21 },
});
