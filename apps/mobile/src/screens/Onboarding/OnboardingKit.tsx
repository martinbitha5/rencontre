import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  interpolateColor,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { PressableScale, useSelectedBackground, useToggleProgress } from '@/components/motion';
import { haptic } from '@/utils/haptics';
import { colors, spacing } from '@/theme';


// Pièces d'édition du profil, utilisées par « Modifier le profil ».
// L'inscription a les siennes depuis le 01/01/2027 (OnboardingParts) et ne
// reprend d'ici que le curseur de taille.

// ---------------------------------------------------------------------------
// Bouton principal : pilule pleine prune. L'unique bouton plein de l'écran.
// ---------------------------------------------------------------------------
export function GradientButton({
  title,
  onPress,
  disabled,
  dimmed,
  loading,
  icon = null,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  // Grisé à l'œil mais toujours touchable : l'appui reste reçu et l'écran
  // explique ce qui manque. À préférer à `disabled` quand l'état bascule
  // pendant la saisie : un Pressable qui passe de désactivé à actif peut
  // ignorer l'appui qui suit juste, d'où le « il faut appuyer deux fois ».
  dimmed?: boolean;
  loading?: boolean;
  icon?: keyof typeof Ionicons.glyphMap | null;
}) {
  // Pressable simple, sans l'échelle animée de PressableScale : sur Android
  // (nouvelle architecture), rétrécir le bouton pendant l'appui pouvait faire
  // croire que le doigt s'était relevé hors du bouton, et l'appui était
  // perdu. Le retour visuel passe par l'opacité, qui ne bouge rien.
  return (
    <Pressable
      disabled={disabled || loading}
      onPress={() => {
        haptic.impact();
        onPress();
      }}
      // Zone de tolérance large : un doigt qui glisse un peu reste un appui.
      hitSlop={6}
      pressRetentionOffset={40}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled || !!dimmed, busy: !!loading }}
      style={({ pressed }) => [
        kg.btn,
        (disabled || dimmed) && kg.btnOff,
        pressed && !disabled && { opacity: dimmed ? 0.3 : 0.85 },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={colors.textOnPrimary} />
      ) : (
        <>
          {icon !== null && <Ionicons name={icon} size={18} color={colors.textOnPrimary} />}
          <Text style={kg.text}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Rond de sélection : vide, ou prune avec un point blanc. En mode multiple,
// une case arrondie cochée.
// ---------------------------------------------------------------------------
function Mark({ on, multi }: { on: boolean; multi?: boolean }) {
  // Le contour fond vers le prune et le contenu éclot au ressort : la réponse
  // se pose sous le doigt au lieu d'apparaître d'un coup.
  const p = useToggleProgress(on);
  const shell = useAnimatedStyle(() => {
    const t = Math.min(Math.max(p.value, 0), 1);
    return {
      borderColor: colors.primary,
      backgroundColor: interpolateColor(t, [0, 1], ['transparent', colors.primary]),
    };
  });
  const inner = useAnimatedStyle(() => ({
    opacity: Math.min(Math.max(p.value, 0), 1),
    transform: [{ scale: p.value }],
  }));
  return (
    <Animated.View style={[multi ? km.box : km.ring, shell]}>
      <Animated.View style={inner}>
        {multi ? (
          <Ionicons name="checkmark" size={15} color={colors.textOnPrimary} />
        ) : (
          <View style={km.dot} />
        )}
      </Animated.View>
    </Animated.View>
  );
}

// ---------------------------------------------------------------------------
// Ligne de réponse : libellé, explication facultative, rond à droite. La
// ligne choisie passe en rose pâle. `icon` ajoute un pictogramme à gauche.
// ---------------------------------------------------------------------------
export function OptionCard({
  icon,
  emoji,
  label,
  hint,
  selected,
  multi,
  onPress,
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  // Emoji posé à la place de l'icône, par exemple le drapeau d'un pays.
  emoji?: string;
  label: string;
  hint?: string;
  selected?: boolean;
  multi?: boolean;
  onPress: () => void;
}) {
  return (
    <PressableScale
      onPress={() => {
        haptic.select();
        onPress();
      }}
      accessibilityRole={multi ? 'checkbox' : 'radio'}
      accessibilityState={{ checked: !!selected }}
      scaleTo={0.98}
    >
      <Animated.View style={[ko.row, !!hint && ko.rowTall, selected && ko.rowOn]}>
        {emoji ? (
          <Text style={[ko.icon, ko.emoji]}>{emoji}</Text>
        ) : (
          !!icon && <Ionicons name={icon} size={22} color={colors.text} style={ko.icon} />
        )}
        <View style={ko.body}>
          <Text style={[ko.label, !!hint && ko.labelStrong]}>{label}</Text>
          {!!hint && <Text style={ko.hint}>{hint}</Text>}
        </View>
        <Mark on={!!selected} multi={multi} />
      </Animated.View>
    </PressableScale>
  );
}

// ---------------------------------------------------------------------------
// Puce de centre d'intérêt : grise avec un « + », rose pâle et cochée une
// fois choisie.
// ---------------------------------------------------------------------------
export function BounceChip({
  label,
  icon,
  active,
  onPress,
}: {
  label: string;
  // Pictogramme au trait posé avant le libellé (centres d'intérêt).
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  active?: boolean;
  onPress: () => void;
}) {
  const bg = useSelectedBackground(!!active, colors.surface, colors.primary);
  return (
    <PressableScale
      onPress={() => {
        haptic.select();
        onPress();
      }}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: !!active }}
      scaleTo={0.94}
    >
      <Animated.View style={[kc.chip, bg]}>
        {!!icon && (
          <MaterialCommunityIcons
            name={icon}
            size={17}
            color={active ? colors.textOnPrimary : colors.primary}
          />
        )}
        <Text style={[kc.text, active && kc.textOn]}>{label}</Text>
        <Ionicons
          name={active ? 'checkmark' : 'add'}
          size={16}
          color={active ? colors.textOnPrimary : colors.primary}
        />
      </Animated.View>
    </PressableScale>
  );
}

// ---------------------------------------------------------------------------
// Curseur de taille : rail fin, poignée blanche ronde. On touche n'importe où
// et elle s'y place. `value` null = pas encore choisi, poignée au centre.
// ---------------------------------------------------------------------------
const THUMB = 30;
const TRACK_H = 3;

export function HeightSlider({
  min,
  max,
  value,
  onChange,
  tint = colors.text,
}: {
  min: number;
  max: number;
  value: number | null;
  onChange: (v: number) => void;
  tint?: string;
}) {
  const [usable, setUsable] = useState(0);
  const x = useSharedValue(0);
  const last = useSharedValue(value ?? -1);
  const span = Math.max(max - min, 1);

  const onLayout = (width: number) => {
    const u = Math.max(width - THUMB, 1);
    setUsable(u);
    const v = value ?? Math.round((min + max) / 2);
    x.set(((v - min) / span) * u);
  };

  useEffect(() => {
    if (value === null && usable > 0) {
      last.set(-1);
      x.set(((Math.round((min + max) / 2) - min) / span) * usable);
    }
  }, [value, usable, min, max, span, x, last]);

  const report = (v: number) => {
    haptic.select();
    onChange(v);
  };

  const moveTo = (ex: number) => {
    'worklet';
    const nx = Math.min(Math.max(ex - THUMB / 2, 0), usable);
    x.set(nx);
    const val = Math.round(min + (nx / Math.max(usable, 1)) * span);
    if (val !== last.value) {
      last.set(val);
      runOnJS(report)(val);
    }
  };

  const pan = Gesture.Pan()
    .onBegin((e) => {
      moveTo(e.x);
    })
    .onUpdate((e) => {
      moveTo(e.x);
    });

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }],
  }));
  const fillStyle = useAnimatedStyle(() => ({ width: x.value + THUMB / 2 }));

  return (
    <GestureDetector gesture={pan}>
      <View
        style={[kd.wrap, value === null && { opacity: 0.6 }]}
        onLayout={(e) => onLayout(e.nativeEvent.layout.width)}
      >
        <View style={kd.track} />
        <Animated.View style={[kd.fill, { backgroundColor: tint }, fillStyle]} />
        <Animated.View style={[kd.thumb, thumbStyle]} />
      </View>
    </GestureDetector>
  );
}

// ---------------------------------------------------------------------------

const kg = StyleSheet.create({
  btn: {
    height: 54,
    borderRadius: 27,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  btnOff: { opacity: 0.4 },
  text: { fontSize: 16, fontWeight: '700', color: colors.textOnPrimary },
});

const km = StyleSheet.create({
  ring: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.textOnPrimary,
  },
  box: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

const ko = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: 'transparent',
    paddingHorizontal: spacing.md,
    minHeight: 52,
    paddingVertical: 12,
  },
  rowTall: { paddingVertical: 16 },
  rowOn: { borderColor: colors.primary },
  icon: { width: 24 },
  // Drapeau : un peu plus grand qu'une icône, centré sur la même colonne.
  emoji: { width: 32, fontSize: 26, lineHeight: 32, textAlign: 'center' },
  body: { flex: 1, gap: 3 },
  label: { fontSize: 15, fontWeight: '600', color: colors.text },
  labelStrong: { fontSize: 16, fontWeight: '700' },
  hint: { fontSize: 13, lineHeight: 18, color: colors.textMuted },
});

const kc = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 20,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  emoji: { fontSize: 15 },
  text: { fontSize: 14, fontWeight: '600', color: colors.text },
  textOn: { color: colors.textOnPrimary, fontWeight: '700' },
});

const kd = StyleSheet.create({
  wrap: { height: THUMB + 12, justifyContent: 'center' },
  track: {
    height: TRACK_H,
    borderRadius: TRACK_H / 2,
    backgroundColor: colors.border,
    marginHorizontal: THUMB / 2,
  },
  fill: {
    position: 'absolute',
    left: 0,
    height: TRACK_H,
    borderRadius: TRACK_H / 2,
    backgroundColor: colors.text,
    top: '50%',
    marginTop: -TRACK_H / 2,
  },
  thumb: {
    position: 'absolute',
    left: 0,
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
});
