import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useRef, useState, type ComponentRef } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, keyboardAppearance, radius, spacing } from '@/theme';
import type { City } from '@/types';
import { countryName } from '@/utils/countries';

// Champ de ville avec suggestions, le même partout (inscription, filtres).
//
// Rien n'est listé d'avance : on tape, et les villes qui correspondent
// s'affichent sous le champ, accents ignorés, celles qui COMMENCENT par le
// texte en premier. Chaque suggestion se lit au même format que la ville
// choisie : le nom, puis « Province, Pays ».
//
// Une fois la ville choisie, le champ l'affiche ; le toucher permet d'en
// chercher une autre. Si on quitte le champ sans choisir, la ville d'avant
// revient.

const MAX_SUGGESTIONS = 6;

const flat = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

export function cityLine(c: City): string {
  return c.province ? `${c.province}, ${countryName(c.country)}` : countryName(c.country);
}

// Le nom avec la partie tapée en gras : on voit tout de suite pourquoi la
// ville est proposée.
function Highlight({ name, query }: { name: string; query: string }) {
  const q = flat(query);
  const i = q ? flat(name).indexOf(q) : -1;
  if (i < 0) return <Text style={styles.sugName}>{name}</Text>;
  return (
    <Text style={styles.sugName}>
      {name.slice(0, i)}
      <Text style={styles.sugMatch}>{name.slice(i, i + q.length)}</Text>
      {name.slice(i + q.length)}
    </Text>
  );
}

export function CityAutocomplete({
  cities,
  otherCities,
  value,
  onChange,
  placeholder = 'Ta ville',
  nullLabel,
  clearable = false,
  suggested,
  suggestedLabel = 'Près de toi',
  valueHint,
  valueTone,
  notFoundText = 'Aucune ville ne correspond.',
  autoFocus,
  maxResults = MAX_SUGGESTIONS,
}: {
  cities: City[];
  // Villes de l'autre pays : proposées seulement si aucune de `cities` ne
  // correspond à ce qui est tapé.
  otherCities?: City[];
  value: City | null;
  onChange: (c: City | null) => void;
  placeholder?: string;
  // Texte affiché quand aucune ville n'est choisie (« Toutes les villes »).
  nullLabel?: string;
  // La croix remet à « aucune ville » au lieu de seulement rouvrir la recherche.
  clearable?: boolean;
  // Villes proposées avant même de taper (la ville où l'on se trouve).
  suggested?: City[];
  suggestedLabel?: string;
  // Sous la ville choisie : une précision, et sa couleur.
  valueHint?: string;
  valueTone?: 'ok' | 'warn';
  notFoundText?: string;
  // Ouvre le clavier tout de suite (champ affiché dans une fenêtre).
  autoFocus?: boolean;
  // Nombre de suggestions affichées (plus sur un écran dédié).
  maxResults?: number;
}) {
  const [editing, setEditing] = useState(!value && !nullLabel);
  const [query, setQuery] = useState('');
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);

  const results = useMemo(() => {
    const q = flat(query.trim());
    if (!q) return [];
    const matching = (list: City[]) => list.filter((c) => flat(c.name).includes(q));
    const own = matching(cities);
    return (own.length ? own : matching(otherCities ?? []))
      .sort(
        (a, b) =>
          Number(!flat(a.name).startsWith(q)) - Number(!flat(b.name).startsWith(q)) ||
          a.name.localeCompare(b.name, 'fr'),
      )
      .slice(0, maxResults);
  }, [cities, otherCities, query, maxResults]);

  const openSearch = () => {
    setQuery('');
    setEditing(true);
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  const pick = (c: City) => {
    onChange(c);
    setQuery('');
    setEditing(false);
    Keyboard.dismiss();
  };

  // Champ quitté sans rien choisir : on revient à la ville d'avant.
  const onBlur = () => {
    if (value || nullLabel) {
      setEditing(false);
      setQuery('');
    }
  };

  if (!editing) {
    return (
      <View>
        <Pressable
          onPress={openSearch}
          style={({ pressed }) => [
            styles.field,
            !!value && styles.fieldChosen,
            valueTone === 'warn' && styles.fieldWarn,
            pressed && { opacity: 0.85 },
          ]}
          accessibilityRole="button"
          accessibilityLabel={value ? `${value.name}, ${cityLine(value)}. Changer de ville` : placeholder}
        >
          {/* Pas d'icône devant une ville choisie : son nom suffit. */}
          {(!value || valueTone === 'warn') && (
            <Ionicons
              name={value ? 'alert-circle' : 'search'}
              size={18}
              color={value ? colors.danger : colors.textMuted}
            />
          )}
          <View style={{ flex: 1 }}>
            <Text
              style={value ? styles.valueName : styles.placeholder}
              numberOfLines={1}
            >
              {value ? value.name : (nullLabel ?? placeholder)}
            </Text>
            {!!value && (
              <Text style={styles.valueLine} numberOfLines={1}>
                {cityLine(value)}
              </Text>
            )}
          </View>
          {value && clearable ? (
            <Pressable
              hitSlop={10}
              onPress={() => onChange(null)}
              accessibilityLabel="Retirer la ville"
            >
              <Ionicons name="close-circle" size={20} color={colors.textMuted} />
            </Pressable>
          ) : (
            <Text style={styles.change}>{value ? 'Changer' : 'Choisir'}</Text>
          )}
        </Pressable>
        {!!value && !!valueHint && (
          <Text style={[styles.hint, valueTone === 'warn' && { color: colors.danger }]}>
            {valueHint}
          </Text>
        )}
      </View>
    );
  }

  const q = query.trim();
  const showSuggested = !q && !!suggested?.length;

  return (
    <View>
      <View style={[styles.field, styles.fieldFocused]}>
        <Ionicons name="search" size={18} color={colors.accent} />
        <TextInput
          ref={inputRef}
          keyboardAppearance={keyboardAppearance}
          style={styles.input}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          value={query}
          onChangeText={setQuery}
          onBlur={onBlur}
          autoFocus={autoFocus ?? (!!value || !!nullLabel)}
          autoCorrect={false}
          autoCapitalize="words"
          returnKeyType="search"
          onSubmitEditing={() => results[0] && pick(results[0])}
        />
        {query.length > 0 && (
          <Pressable hitSlop={10} onPress={() => setQuery('')} accessibilityLabel="Effacer">
            <Ionicons name="close-circle" size={18} color={colors.textMuted} />
          </Pressable>
        )}
      </View>

      {(results.length > 0 || showSuggested) && (
        <View style={styles.dropdown}>
          {showSuggested && <Text style={styles.dropdownLabel}>{suggestedLabel}</Text>}
          {(showSuggested ? suggested! : results).map((c, i) => (
            <Pressable
              key={c.id}
              onPress={() => pick(c)}
              style={({ pressed }) => [
                styles.sugRow,
                i > 0 && styles.sugDivider,
                pressed && { backgroundColor: colors.surface },
              ]}
              accessibilityRole="button"
              accessibilityLabel={`${c.name}, ${cityLine(c)}`}
            >
              <View style={{ flex: 1 }}>
                <Highlight name={c.name} query={q} />
                <Text style={styles.sugLine} numberOfLines={1}>
                  {cityLine(c)}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
      )}

      {q.length >= 2 && results.length === 0 && <Text style={styles.hint}>{notFoundText}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 56,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.cardSolid,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
  },
  fieldFocused: { borderColor: colors.accent, borderWidth: 1.5 },
  fieldChosen: { borderColor: colors.border },
  fieldWarn: { borderColor: colors.danger },
  input: { flex: 1, fontSize: 16, color: colors.text, paddingVertical: 8 },
  placeholder: { fontSize: 16, color: colors.textMuted },
  valueName: { fontSize: 16, fontWeight: '700', color: colors.text },
  valueLine: { fontSize: 13, color: colors.textMuted, marginTop: 1 },
  change: { fontSize: 14, fontWeight: '700', color: colors.accent },
  hint: { fontSize: 13, color: colors.textMuted, marginTop: 6, marginHorizontal: 4 },
  dropdown: {
    marginTop: 6,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.cardSolid,
    overflow: 'hidden',
  },
  dropdownLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    paddingHorizontal: spacing.md,
    paddingTop: 10,
    paddingBottom: 4,
  },
  sugRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 11,
  },
  sugDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  sugName: { fontSize: 15, fontWeight: '500', color: colors.text },
  sugMatch: { fontWeight: '800', color: colors.text },
  sugLine: { fontSize: 13, color: colors.textMuted, marginTop: 1 },
});
