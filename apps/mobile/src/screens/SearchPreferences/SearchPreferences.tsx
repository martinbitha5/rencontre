import { Ionicons } from '@expo/vector-icons';
import { useRouter } from '@/hooks/useRouter';
import { useCallback, useState } from 'react';
import { useFocusEffect, usePreventRemove } from 'expo-router';
import { Alert, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import Animated, { FadeOutDown, SlideInDown } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { updateMyProfile, updateSearchFilters } from '@/services/api';
import { CoinIcon, InsufficientCoinsModal } from '@/components/coins';
import { RangeSlider } from './RangeSlider';
import {
  Button,
  HeaderBackButton,
  ScreenHeader,
  Segmented,
  VerifiedBadge,
} from '@/components/ui';
import { COIN_NAME_PLURAL, formatCoins } from '@/config/economy';
import { PAYMENTS_ENABLED } from '@/config/features';
import { useAuth } from '@/providers/auth';
import { useWallet } from '@/providers/wallet';
import {
  AGE_MAX,
  AGE_MIN,
  GOAL_OPTIONS,
  goalIcon,
  languageOptionsFor,
  religionOptionsFor,
} from '@/profileOptions';
import { countryName, useCitiesOf, useMyCities } from '@/utils/countries';
import { takeCityChoice } from '@/utils/citySearchBridge';
import { colors, spacing, switchThumb } from '@/theme';
import { styles } from './SearchPreferences.styles';
import { notifyFeedFiltersChanged } from '@/utils/feedSignal';

type TriState = 'oui' | 'non' | null;

// Interrupteurs à l'encre du thème (noir et blanc, 18/12/2026).
const TOGGLE_ON = colors.primary;

// Une icône par intention, posée dans la carte de sélection : toutes à
// l'encre du texte depuis le passage en noir et blanc.
const GOAL_COLORS: Record<string, string> = {
  relation_serieuse: colors.text,
  mariage: colors.text,
  amitie: colors.text,
  rien_de_serieux: colors.text,
  je_me_laisse_surprendre: colors.text,
};
const GOAL_ICONS: Record<string, { name: keyof typeof Ionicons.glyphMap; color: string }> =
  Object.fromEntries(
    Object.entries(GOAL_COLORS).map(([k, color]) => [k, { name: goalIcon(k), color }]),
  );

// Badge de coût en pièces, posé sur le coin d'une carte premium. Un seul
// endroit à neutraliser pour que les trois filtres autrefois payants se
// présentent comme les autres tant que l'app est gratuite.
function CostBadge({ cost }: { cost: number }) {
  if (!PAYMENTS_ENABLED) return null;
  return (
    <View style={styles.costBadge}>
      <Text style={styles.costBadgeText}>{formatCoins(cost)}</Text>
      <CoinIcon size={12} />
    </View>
  );
}

// Oui / Non / Pas de préférence.
function TriStateRow({
  title,
  value,
  onChange,
}: {
  title: string;
  value: TriState;
  onChange: (v: TriState) => void;
}) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{title}</Text>
      <Segmented<'oui' | 'non' | 'any'>
        options={[
          { key: 'oui', label: 'Oui' },
          { key: 'non', label: 'Non' },
          { key: 'any', label: 'Pas de préférence' },
        ]}
        value={value ?? 'any'}
        onChange={(k) => onChange(k === 'any' ? null : k)}
      />
    </View>
  );
}

// Sélection multiple où null veut dire « pas de préférence » = tout le monde.
// Sans préférence, toutes les options s'affichent cochées (01/12/2026) :
// toucher une option la décoche, et on garde les autres. Tout recocher, ou
// tout décocher, revient à « pas de préférence ».
function toggleInSelection(values: string[] | null, v: string, all: string[]): string[] | null {
  const current = values ?? all;
  const next = current.includes(v) ? current.filter((x) => x !== v) : [...current, v];
  if (next.length === 0 || all.every((x) => next.includes(x))) return null;
  return next;
}

// Chips multi-sélection avec coche + pilule « Pas de préférence » (= null).
function MultiChips({
  title,
  options,
  values,
  onChange,
  badge,
}: {
  title: string;
  options: { value: string; label: string }[];
  values: string[] | null;
  onChange: (v: string[] | null) => void;
  badge?: number;
}) {
  const all = options.map((o) => o.value);
  const toggle = (v: string) => onChange(toggleInSelection(values, v, all));
  return (
    <View style={styles.card}>
      {typeof badge === 'number' && <CostBadge cost={badge} />}
      <Text style={styles.cardTitle}>{title}</Text>
      <View style={styles.chipWrap}>
        {options.map((o) => {
          const active = values === null || values.includes(o.value);
          return (
            <Pressable
              key={o.value}
              style={[styles.checkChip, active && styles.checkChipActive]}
              onPress={() => toggle(o.value)}
            >
              <Text style={[styles.checkChipText, active && { color: colors.primary }]}>
                {o.label}
              </Text>
              {active && (
                <View style={styles.chipBadge}>
                  <Ionicons name="checkmark" size={10} color={colors.textOnPrimary} />
                </View>
              )}
            </Pressable>
          );
        })}
        <Pressable
          style={[styles.noPrefPill, values === null && styles.noPrefPillActive]}
          onPress={() => onChange(null)}
        >
          <Text
            style={[styles.noPrefText, values === null && { color: colors.textOnPrimary }]}
          >
            Pas de préférence
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

// Filtres de recherche, structure : ville + tout le pays, filtre DM,
// âge, intentions, enfants, en ligne, religions, langues, fumeurs.
export default function SearchPreferences() {
  const router = useRouter();
  const { profile, refreshProfile } = useAuth();
  const { costs, apply } = useWallet();
  const insets = useSafeAreaInsets();
  const [insufficientCost, setInsufficientCost] = useState<number | null>(null);
  // Les profils à voir (hommes ou femmes) se choisissent à l'inscription et se
  // changent dans Modifier le profil. Ils ne se règlent plus dans les filtres
  // (01/12/2026) et ne sont pas réécrits ici.
  const [ageMin, setAgeMin] = useState(profile?.age_min ?? 18);
  const [ageMax, setAgeMax] = useState(Math.min(profile?.age_max ?? AGE_MAX, AGE_MAX));
  const [wholeCountry, setWholeCountry] = useState(
    profile?.search_scope ? profile.search_scope !== 'city' : (profile?.search_whole_country ?? false),
  );
  // Ville où chercher, dans l'un ou l'autre Congo (migrations 093, 095).
  // null = ma ville.
  const [searchCityId, setSearchCityId] = useState<number | null>(profile?.search_city_id ?? null);
  const [dmStrict, setDmStrict] = useState(profile?.filter_dm_strict ?? false);
  const [verifiedOnly, setVerifiedOnly] = useState(profile?.filter_verified_only ?? false);
  const [goals, setGoals] = useState<string[] | null>(profile?.filter_goals ?? null);
  const [religions, setReligions] = useState<string[] | null>(profile?.filter_religions ?? null);
  const [languages, setLanguages] = useState<string[] | null>(profile?.filter_languages ?? null);
  const [hasChildren, setHasChildren] = useState<TriState>(profile?.filter_has_children ?? null);
  const [smoking, setSmoking] = useState<TriState>(profile?.filter_smoking ?? null);
  const [onlineOnly, setOnlineOnly] = useState(profile?.filter_online_only ?? false);
  const [saving, setSaving] = useState(false);
  // Départ confirmé sans appliquer : la retenue du retour est levée.
  const [discarding, setDiscarding] = useState(false);

  // La ville du profil reste celle de l'inscription, validée par la
  // position. Ici on choisit seulement OÙ chercher : n'importe quelle ville
  // des deux Congos (ma ville par défaut), ou tout le pays de cette ville.
  const { country } = useMyCities();
  const citiesCD = useCitiesOf('CD');
  const citiesCG = useCitiesOf('CG');
  const ownCityId = profile?.city_id ?? null;
  const shownCityId = searchCityId ?? ownCityId;
  const shownCity = [...citiesCD, ...citiesCG].find((c) => c.id === shownCityId) ?? null;
  const cityName = shownCity?.name ?? '…';
  const isOwnCity = shownCityId === ownCityId;
  // Religions et langues proposées : celles du pays de la ville cherchée.
  const searchCountry = shownCity?.country ?? country;

  // Recherche de ville : un écran à part (Chercher une ville). Le choix
  // revient ici à son retour, sans être encore enregistré.
  const openCitySearch = () => {
    router.push({ pathname: '/city-search', params: { ownCityId: ownCityId ? String(ownCityId) : '' } });
  };
  useFocusEffect(
    useCallback(() => {
      const choice = takeCityChoice();
      if (!choice) return;
      setSearchCityId(choice.cityId);
      // Choisir une ville précise, c'est chercher dans cette ville.
      setWholeCountry(false);
    }, []),
  );

  const sameArray = (a: string[] | null, b: string[] | null) =>
    JSON.stringify(a === null ? null : [...a].sort()) ===
    JSON.stringify(b === null ? null : [...b].sort());

  // Coût des options payantes en cours d'ACTIVATION (le serveur ne débite
  // que le passage de inactif à actif ; désactiver reste gratuit). Tant que
  // ce total est positif, le bouton du bas devient « Payer X pièces ».
  // Gratuit : plus rien à annoncer, la barre « Payer X pièces » disparaît et
  // le bouton d'enregistrement reprend son libellé normal.
  const pendingCost = !PAYMENTS_ENABLED
    ? 0
    : (onlineOnly && !profile?.filter_online_only ? costs.filter_online_cost : 0) +
      (goals !== null && (profile?.filter_goals ?? null) === null ? costs.filter_goals_cost : 0) +
      (dmStrict && !profile?.filter_dm_strict ? costs.filter_dm_cost : 0);

  const dirty =
    ageMin !== (profile?.age_min ?? 18) ||
    ageMax !== (profile?.age_max ?? AGE_MAX) ||
    wholeCountry !== (profile?.search_scope ? profile.search_scope !== 'city' : (profile?.search_whole_country ?? false)) ||
    searchCityId !== (profile?.search_city_id ?? null) ||
    dmStrict !== (profile?.filter_dm_strict ?? false) ||
    verifiedOnly !== (profile?.filter_verified_only ?? false) ||
    !sameArray(goals, profile?.filter_goals ?? null) ||
    !sameArray(religions, profile?.filter_religions ?? null) ||
    !sameArray(languages, profile?.filter_languages ?? null) ||
    hasChildren !== (profile?.filter_has_children ?? null) ||
    smoking !== (profile?.filter_smoking ?? null) ||
    onlineOnly !== (profile?.filter_online_only ?? false);

  // Remet l'écran sur les filtres enregistrés (bouton « Annuler » de la
  // barre du bas).
  const reset = () => {
    setAgeMin(profile?.age_min ?? 18);
    setAgeMax(Math.min(profile?.age_max ?? AGE_MAX, AGE_MAX));
    setWholeCountry(
      profile?.search_scope ? profile.search_scope !== 'city' : (profile?.search_whole_country ?? false),
    );
    setSearchCityId(profile?.search_city_id ?? null);
    setDmStrict(profile?.filter_dm_strict ?? false);
    setVerifiedOnly(profile?.filter_verified_only ?? false);
    setGoals(profile?.filter_goals ?? null);
    setReligions(profile?.filter_religions ?? null);
    setLanguages(profile?.filter_languages ?? null);
    setHasChildren(profile?.filter_has_children ?? null);
    setSmoking(profile?.filter_smoking ?? null);
    setOnlineOnly(profile?.filter_online_only ?? false);
  };

  const save = async () => {
    const min = Math.max(18, ageMin);
    const max = Math.min(AGE_MAX, ageMax);
    if (min > max) {
      return Alert.alert('Filtres invalides', "L'âge minimum dépasse l'âge maximum.");
    }
    setSaving(true);
    try {
      // Filtres gratuits d'abord (update direct sous RLS).
      await updateMyProfile({
        age_min: min,
        age_max: max,
        search_whole_country: wholeCountry,
        search_scope: wholeCountry ? 'country' : 'city',
        search_city_id: searchCityId,
        // L'ancien réglage « Voir aussi l'autre Congo » n'existe plus : une
        // ville de l'autre Congo se choisit directement ci-dessus.
        other_congo_enabled: false,
        other_congo_city_id: null,
        filter_verified_only: verifiedOnly,
        filter_religions: religions,
        // Envoyé seulement s'il a changé : tant que la migration 101 n'est
        // pas en base, enregistrer les autres filtres continue de marcher.
        ...(!sameArray(languages, profile?.filter_languages ?? null)
          ? { filter_languages: languages }
          : {}),
        filter_has_children: hasChildren,
        filter_smoking: smoking,
      });
      // Filtres premium ensuite : la RPC débite les pièces à l'activation.
      const result = await updateSearchFilters({
        onlineOnly,
        goals,
        dmStrict,
      });
      if (result.status === 'insufficient_coins') {
        apply({ balance: result.balance });
        await refreshProfile();
        setInsufficientCost(result.cost);
        return;
      }
      apply({ balance: result.balance });
      await refreshProfile();
      // Une fois enregistré, pas d'alerte : Rencontres vide ses cartes et
      // recharge le fil avec les nouveaux critères, et l'écran ramène
      // directement sur l'onglet Rencontres, d'où que l'on vienne.
      notifyFeedFiltersChanged();
      router.dismissTo('/(tabs)');
    } catch {
      Alert.alert('Erreur', "Impossible d'enregistrer.");
    } finally {
      setSaving(false);
    }
  };

  // Retour (flèche, geste, bouton Android) avec des filtres modifiés mais
  // pas appliqués (19/12/2026) : beaucoup ne voyaient pas le bouton tout en
  // bas et perdaient leurs réglages sans le savoir. On demande avant de
  // quitter. Ouvrir la recherche de ville n'est pas un départ : rien ne
  // s'affiche.
  // Pendant l'enregistrement la retenue est levée : l'écran se referme de
  // lui-même une fois les filtres appliqués.
  usePreventRemove(dirty && !saving && !discarding, ({ repeat }) => {
    if (pendingCost > 0) {
      Alert.alert('Filtres non enregistrés', 'Tes modifications seront perdues.', [
        { text: 'Rester', style: 'cancel' },
        {
          text: 'Quitter',
          style: 'destructive',
          onPress: () => {
            setDiscarding(true);
            repeat();
          },
        },
      ]);
      return;
    }
    const leave = () => {
      setDiscarding(true);
      repeat();
    };
    Alert.alert('Appliquer tes filtres ?', 'Tu as modifié tes filtres sans les appliquer.', [
      { text: 'Ne pas appliquer', style: 'destructive', onPress: leave },
      { text: 'Appliquer', onPress: () => void save() },
    ]);
  });

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      {/* Retour explicite : l'écran s'ouvre depuis Rencontres comme depuis
          Paramètres, on doit pouvoir en sortir sans passer par les onglets. */}
      <ScreenHeader title="Filtres" left={<HeaderBackButton />} />
      <ScrollView
        contentContainerStyle={[styles.content, dirty && pendingCost === 0 && styles.contentWithBar]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.intro}>
          Affine ta recherche pour voir les profils qui te correspondent le mieux.
        </Text>

        {/* Ville où chercher + périmètre. Toucher la ville ouvre l'écran de
            recherche (villes des deux Congos). L'interrupteur, décoché,
            cherche dans cette ville ; coché, dans tout son pays. */}
        <View style={styles.card}>
          {/* La ville s'affiche comme avant ; la toucher ouvre la recherche. */}
          <Pressable
            style={({ pressed }) => [styles.cityRow, pressed && { opacity: 0.7 }]}
            onPress={openCitySearch}
            accessibilityRole="button"
            accessibilityLabel={`Ville de recherche, ${cityName}. Changer`}
          >
            <Text style={styles.rowLabel}>Ville</Text>
            <Text style={styles.cityValue} numberOfLines={1}>
              {cityName}, {countryName(shownCity?.country ?? country)}
            </Text>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>
          {!isOwnCity && (
            <Text style={[styles.hint, { marginTop: spacing.xs }]}>
              Ta ville reste la même sur ton profil.
            </Text>
          )}
          <View style={[styles.rowBetween, { marginTop: spacing.md }]}>
            <Text style={[styles.rowLabel, { flex: 1, paddingRight: spacing.md }]}>
              {wholeCountry
                ? (shownCity?.country ?? country) === 'CG'
                  ? 'Chercher dans tout le Congo-Brazzaville'
                  : 'Chercher dans toute la RDC'
                : isOwnCity
                  ? 'Chercher uniquement dans ma ville'
                  : `Chercher uniquement à ${cityName}`}
            </Text>
            <Switch
              value={wholeCountry}
              onValueChange={setWholeCountry}
              trackColor={{ true: TOGGLE_ON, false: colors.border }}
              thumbColor={switchThumb(wholeCountry)}
            />
          </View>

        </View>

        {/* Filtre de réception des DM (premium) */}
        <View style={styles.card}>
          <CostBadge cost={costs.filter_dm_cost} />
          <View style={styles.rowBetween}>
            <View style={{ flex: 1, paddingRight: spacing.md }}>
              <Text style={styles.cardTitle}>Messages Directs (DM)</Text>
              <Text style={styles.hint}>
                {"Active cela pour ne recevoir que les DM des profils qui correspondent exactement à tes critères. Sans cela, tout le monde peut t'envoyer un DM."}
              </Text>
            </View>
            <Switch
              value={dmStrict}
              onValueChange={setDmStrict}
              trackColor={{ true: TOGGLE_ON, false: colors.border }}
              thumbColor={switchThumb(dmStrict)}
            />
          </View>
        </View>

        {/* Âge : deux poignées sur un rail, la fourchette s'affiche en clair */}
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.cardTitle}>Âge</Text>
            <Text style={styles.rowValue}>
              Entre {ageMin}-{ageMax} ans
            </Text>
          </View>
          <RangeSlider
            min={AGE_MIN}
            max={AGE_MAX}
            initialLow={ageMin}
            initialHigh={ageMax}
            onChange={(low, high) => {
              setAgeMin(low);
              setAgeMax(high);
            }}
          />
        </View>

        {/* Profils certifiés uniquement (gratuit) */}
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <View style={styles.verifiedLabelRow}>
              <Text style={styles.rowLabel}>Profils certifiés uniquement</Text>
              <VerifiedBadge size={18} />
            </View>
            <Switch
              value={verifiedOnly}
              onValueChange={setVerifiedOnly}
              trackColor={{ true: TOGGLE_ON, false: colors.border }}
              thumbColor={switchThumb(verifiedOnly)}
            />
          </View>
        </View>

        {/* Intentions (premium) : cartes icône + libellé, coche sur le coin */}
        <View style={styles.card}>
          <CostBadge cost={costs.filter_goals_cost} />
          <Text style={styles.cardTitle}>
            Montrer uniquement les profils ayant ces intentions
          </Text>
          <View style={styles.chipWrap}>
            {GOAL_OPTIONS.map((o) => {
              const active = goals === null || goals.includes(o.value);
              const icon = GOAL_ICONS[o.value];
              const toggleGoal = () =>
                setGoals(
                  toggleInSelection(
                    goals,
                    o.value,
                    GOAL_OPTIONS.map((g) => g.value),
                  ),
                );
              return (
                <Pressable
                  key={o.value}
                  style={[styles.goalCard, active && styles.goalCardActive]}
                  onPress={toggleGoal}
                >
                  {icon && <Ionicons name={icon.name} size={17} color={icon.color} />}
                  <Text style={[styles.goalCardText, active && { color: colors.primary }]}>
                    {o.label}
                  </Text>
                  {active && (
                    <View style={styles.chipBadge}>
                      <Ionicons name="checkmark" size={10} color={colors.textOnPrimary} />
                    </View>
                  )}
                </Pressable>
              );
            })}
            <Pressable
              style={[styles.noPrefPill, goals === null && styles.noPrefPillActive]}
              onPress={() => setGoals(null)}
            >
              <Text style={[styles.noPrefText, goals === null && { color: colors.textOnPrimary }]}>
                Pas de préférence
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Enfants */}
        <TriStateRow
          title="Montrer les profils ayant des enfants"
          value={hasChildren}
          onChange={setHasChildren}
        />

        {/* En ligne uniquement (premium) */}
        <View style={styles.card}>
          <CostBadge cost={costs.filter_online_cost} />
          <View style={styles.rowBetween}>
            <View style={styles.onlineLabelRow}>
              <Text style={[styles.cardTitle, { flexShrink: 1 }]}>
                Profils en ligne uniquement
              </Text>
              <View style={styles.onlineDot} />
            </View>
            <Switch
              value={onlineOnly}
              onValueChange={setOnlineOnly}
              trackColor={{ true: TOGGLE_ON, false: colors.border }}
              thumbColor={switchThumb(onlineOnly)}
            />
          </View>
        </View>

        {/* Religions */}
        <MultiChips
          title="Religion(s) souhaitée(s)"
          options={religionOptionsFor(searchCountry, religions ?? []).map((r) => ({ value: r, label: r }))}
          values={religions}
          onChange={setReligions}
        />

        {/* Langues : au moins une langue en commun (migration 101). */}
        <MultiChips
          title="Langue(s) parlée(s)"
          options={languageOptionsFor(searchCountry, languages ?? []).map((l) => ({ value: l, label: l }))}
          values={languages}
          onChange={setLanguages}
        />

        {/* Fumeurs */}
        <TriStateRow
          title="Montrer les profils fumeurs"
          value={smoking}
          onChange={setSmoking}
        />

        <View style={styles.footerZone}>
          {!dirty && <Text style={styles.footerIdle}>Aucune modification effectuée.</Text>}
        </View>
      </ScrollView>

      {/* Dès qu'un filtre change, la barre « Appliquer » monte en bas de
          l'écran (19/12/2026) : plus besoin de descendre jusqu'en bas. */}
      {dirty && pendingCost === 0 && (
        <Animated.View
          entering={SlideInDown.duration(220)}
          exiting={FadeOutDown.duration(160)}
          style={[styles.applyBar, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}
        >
          <View style={styles.applyBarSide}>
            <Button title="Annuler" variant="outline" onPress={reset} disabled={saving} />
          </View>
          <View style={styles.applyBarMain}>
            <Button title="Appliquer" onPress={save} loading={saving} />
          </View>
        </Animated.View>
      )}

      {/* Une option payante vient d'être choisie : barre fixe en bas de
          l'écran, le montant est annoncé avant de débiter. */}
      {pendingCost > 0 && (
        <View style={styles.payBar}>
          <View style={styles.payBarInfo}>
            <CoinIcon size={16} />
            <Text style={styles.payBarText}>
              Option premium — {formatCoins(pendingCost)} {COIN_NAME_PLURAL}
            </Text>
          </View>
          <Button
            title={`Payer ${formatCoins(pendingCost)} ${COIN_NAME_PLURAL}`}
            onPress={save}
            loading={saving}
          />
        </View>
      )}

      <InsufficientCoinsModal
        cost={insufficientCost}
        onClose={() => setInsufficientCost(null)}
      />

    </SafeAreaView>
  );
}
