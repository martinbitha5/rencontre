import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { haptic } from '@/utils/haptics';
import { colors, flame, motion, spacing } from '@/theme';

// Pièces de l'inscription (rendu du 01/01/2027, validé sur maquette) : pas de
// grosse icône en tête, réponses en cartes blanches à liseré fin, rose pâle
// une fois choisies, bouton et progression au dégradé de la marque. Ce que
// « Modifier le profil » partage reste dans OnboardingKit, inchangé.
//
// Partout un Pressable simple, sans échelle animée : sur Android, rétrécir un
// élément pendant l'appui faisait parfois perdre cet appui.

const SELECTED_BG = 'rgba(253, 38, 122, 0.08)';

// ---------------------------------------------------------------------------
// En-tête : retour, progression, et « Ignorer » à droite si l'étape le permet.
// ---------------------------------------------------------------------------
export function OnboardingHeader({
  step,
  total,
  onBack,
  onSkip,
}: {
  step: number;
  total: number;
  onBack: () => void;
  onSkip?: () => void;
}) {
  // La barre glisse jusqu'à sa nouvelle longueur au lieu de sauter.
  const progress = useSharedValue(step / total);
  useEffect(() => {
    progress.set(
      withTiming(step / total, {
        duration: motion.duration.slow,
        easing: Easing.bezier(0.16, 1, 0.3, 1),
      }),
    );
  }, [step, total, progress]);
  const fillStyle = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));

  return (
    <View style={sh.header}>
      <Pressable
        onPress={onBack}
        hitSlop={14}
        style={({ pressed }) => [sh.back, pressed && { opacity: 0.6 }]}
        accessibilityRole="button"
        accessibilityLabel="Retour"
      >
        <Ionicons name="chevron-back" size={24} color={colors.text} />
      </Pressable>
      <View style={sh.track}>
        <Animated.View style={[sh.fill, fillStyle]}>
          <LinearGradient
            colors={flame}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      </View>
      {onSkip ? (
        <Pressable
          onPress={onSkip}
          hitSlop={14}
          style={({ pressed }) => [sh.skip, pressed && { opacity: 0.6 }]}
          accessibilityRole="button"
        >
          <Text style={sh.skipText}>Ignorer</Text>
        </Pressable>
      ) : (
        <View style={sh.end} />
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Bouton du bas. `dimmed` : gris à l'œil mais toujours touchable, l'écran
// explique alors ce qui manque. À préférer à un vrai blocage : un Pressable
// qui passe de désactivé à actif peut ignorer l'appui qui suit juste.
// ---------------------------------------------------------------------------
export function FlameButton({
  title,
  onPress,
  dimmed,
  loading,
  icon,
}: {
  title: string;
  onPress: () => void;
  dimmed?: boolean;
  loading?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  const ink = dimmed ? colors.textMuted : '#ffffff';
  return (
    <Pressable
      disabled={loading}
      onPress={() => {
        haptic.impact();
        onPress();
      }}
      hitSlop={6}
      pressRetentionOffset={40}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!dimmed, busy: !!loading }}
      style={({ pressed }) => [sb.btn, pressed && { opacity: 0.85 }]}
    >
      {!dimmed && (
        <LinearGradient
          colors={flame}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={StyleSheet.absoluteFill}
        />
      )}
      {loading ? (
        <ActivityIndicator color={ink} />
      ) : (
        <>
          {!!icon && <Ionicons name={icon} size={19} color={ink} />}
          <Text style={[sb.text, { color: ink }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Réponse pleine largeur : icône ou drapeau, libellé, explication
// facultative, et une coche quand elle est choisie.
// ---------------------------------------------------------------------------
export function ChoiceRow({
  icon,
  emoji,
  label,
  hint,
  selected,
  onPress,
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  emoji?: string;
  label: string;
  hint?: string;
  // Absent : la ligne est une action (ouvrir les réglages), pas une réponse.
  selected?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={() => {
        haptic.select();
        onPress();
      }}
      accessibilityRole={selected === undefined ? 'button' : 'radio'}
      accessibilityState={selected === undefined ? undefined : { checked: selected }}
      style={({ pressed }) => [sr.row, selected && sc.on, pressed && { opacity: 0.7 }]}
    >
      {emoji ? (
        <Text style={sr.emoji}>{emoji}</Text>
      ) : (
        !!icon && (
          <Ionicons name={icon} size={21} color={selected ? colors.primary : colors.textMuted} />
        )
      )}
      <View style={sr.body}>
        <Text style={[sr.label, selected && { fontWeight: '700' }]}>{label}</Text>
        {!!hint && <Text style={sr.hint}>{hint}</Text>}
      </View>
      {selected && (
        <View style={sr.check}>
          <Ionicons name="checkmark" size={15} color="#ffffff" />
        </View>
      )}
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Réponses courtes côte à côte, deux ou trois par ligne.
// ---------------------------------------------------------------------------
export function ChoiceGrid({
  options,
  columns,
  isOn,
  multi,
  onPress,
}: {
  options: { value: string; label: string }[];
  columns: number;
  isOn: (value: string) => boolean;
  multi?: boolean;
  onPress: (value: string) => void;
}) {
  const rows: { value: string; label: string }[][] = [];
  for (let i = 0; i < options.length; i += columns) rows.push(options.slice(i, i + columns));
  return (
    <View style={sc.grid}>
      {rows.map((row) => (
        <View key={row[0].value} style={sc.line}>
          {row.map((o) => {
            const on = isOn(o.value);
            return (
              <Pressable
                key={o.value}
                onPress={() => {
                  haptic.select();
                  onPress(o.value);
                }}
                accessibilityRole={multi ? 'checkbox' : 'radio'}
                accessibilityState={{ checked: on }}
                style={({ pressed }) => [sc.cell, on && sc.on, pressed && { opacity: 0.7 }]}
              >
                <Text style={[sc.label, on && sc.labelOn]}>{o.label}</Text>
              </Pressable>
            );
          })}
          {/* Ligne incomplète : la dernière réponse garde la largeur des autres. */}
          {Array.from({ length: columns - row.length }).map((_, i) => (
            <View key={`vide-${i}`} style={sc.gap} />
          ))}
        </View>
      ))}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Puce de centre d'intérêt : liseré fin, rose plein une fois choisie.
// ---------------------------------------------------------------------------
export function InterestPill({
  label,
  icon,
  active,
  onPress,
}: {
  label: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={() => {
        haptic.select();
        onPress();
      }}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: active }}
      style={({ pressed }) => [sp.pill, active && sp.pillOn, pressed && { opacity: 0.7 }]}
    >
      <MaterialCommunityIcons
        name={icon}
        size={17}
        color={active ? colors.textOnPrimary : colors.textMuted}
      />
      <Text style={[sp.text, active && { color: colors.textOnPrimary }]}>{label}</Text>
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Grande carte de choix avec une icône (genre, profils à voir), par deux.
// ---------------------------------------------------------------------------
export function PersonTile({
  icon,
  label,
  selected,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={() => {
        haptic.select();
        onPress();
      }}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      style={({ pressed }) => [st.card, selected && sc.on, pressed && { opacity: 0.7 }]}
    >
      <View style={[st.iconWrap, selected && { backgroundColor: colors.primary }]}>
        <Ionicons
          name={icon}
          size={38}
          color={selected ? colors.textOnPrimary : colors.textMuted}
        />
      </View>
      <Text style={[st.label, selected && sc.labelOn]}>{label}</Text>
      {selected && (
        <View style={[sr.check, st.check]}>
          <Ionicons name="checkmark" size={15} color="#ffffff" />
        </View>
      )}
    </Pressable>
  );
}

// Trait sous un champ nu : fin et gris, rose quand la saisie est valide.
export function FocusLine({ active }: { active: boolean }) {
  return <View style={[sf.line, active && sf.lineOn]} />;
}

// ---------------------------------------------------------------------------

const sh = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingLeft: spacing.sm,
    paddingRight: spacing.lg,
    height: 48,
  },
  back: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  track: {
    flex: 1,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.border,
    overflow: 'hidden',
  },
  fill: { height: '100%', borderRadius: 3, overflow: 'hidden' },
  skip: { paddingLeft: spacing.xs, paddingVertical: 8 },
  skipText: { fontSize: 14, fontWeight: '600', color: colors.textMuted },
  end: { width: 24 },
});

const sb = StyleSheet.create({
  btn: {
    height: 54,
    borderRadius: 27,
    overflow: 'hidden',
    backgroundColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  text: { fontSize: 16, fontWeight: '700' },
});

const sr = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 54,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  emoji: { width: 32, fontSize: 26, lineHeight: 32, textAlign: 'center' },
  body: { flex: 1, gap: 2 },
  label: { fontSize: 16, fontWeight: '500', color: colors.text },
  hint: { fontSize: 13, lineHeight: 18, color: colors.textMuted },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
});

const sc = StyleSheet.create({
  grid: { gap: 9 },
  line: { flexDirection: 'row', gap: 9 },
  cell: {
    flex: 1,
    minHeight: 54,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    paddingVertical: 8,
  },
  gap: { flex: 1 },
  label: {
    fontSize: 15,
    lineHeight: 19,
    fontWeight: '500',
    color: colors.text,
    textAlign: 'center',
  },
  on: { borderColor: colors.primary, backgroundColor: SELECTED_BG },
  labelOn: { color: colors.primaryDark, fontWeight: '700' },
});

const sp = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 38,
    borderRadius: 19,
    borderWidth: 1.5,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  pillOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  // Même graisse choisie ou non : la puce ne change pas de largeur et ne
  // renvoie pas ses voisines à la ligne.
  text: { fontSize: 14, fontWeight: '600', color: colors.text },
});

const st = StyleSheet.create({
  card: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    minHeight: 168,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: colors.border,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.sm,
  },
  iconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  label: { fontSize: 16, fontWeight: '600', color: colors.text, textAlign: 'center' },
  check: { position: 'absolute', top: 10, right: 10 },
});

const sf = StyleSheet.create({
  line: { height: 1.5, backgroundColor: colors.border },
  lineOn: { backgroundColor: colors.primary },
});
