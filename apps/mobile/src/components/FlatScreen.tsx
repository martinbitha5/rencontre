import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { HeaderBackButton } from '@/components/ui';
import { colors } from '@/theme';

// Langue visuelle de Discussions (screens/Matches), reprise par les écrans du
// portefeuille : grand titre à gauche, titres de section, rangées pleine
// largeur à pastille ronde de 64, sans carte ni ombre. Mêmes mesures que
// Matches.styles.ts : titre 30, section 20, nom 18, aperçu 16.
const ICON = 64;

// Barre du haut : retour à gauche, une action facultative à droite.
export function FlatTopBar({ right }: { right?: ReactNode }) {
  return (
    <View style={styles.topBar}>
      <HeaderBackButton />
      {right ?? <View style={styles.headerIcon} />}
    </View>
  );
}

// Icône d'action de la barre du haut (actualiser, aide…).
export function FlatHeaderIcon({
  icon,
  onPress,
  label,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  label: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.headerIcon, pressed && { opacity: 0.5 }]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons name={icon} size={24} color={colors.primaryDeep} />
    </Pressable>
  );
}

export function FlatTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View style={styles.titleBlock}>
      <Text style={styles.title}>{title}</Text>
      {!!subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
    </View>
  );
}

export function FlatSection({ title, first }: { title: string; first?: boolean }) {
  return <Text style={[styles.section, first && styles.sectionFirst]}>{title}</Text>;
}

// Pastille ronde d'une rangée : une icône Ionicons, ou un contenu libre.
export function FlatIcon({
  name,
  children,
  tint,
}: {
  name?: keyof typeof Ionicons.glyphMap;
  children?: ReactNode;
  tint?: string;
}) {
  return (
    <View style={styles.icon}>
      {children ?? (name && <Ionicons name={name} size={26} color={tint ?? colors.primaryDeep} />)}
    </View>
  );
}

export function FlatRow({
  icon,
  title,
  titleExtra,
  subtitle,
  right,
  onPress,
  disabled,
  selected,
  dimmed,
  chevron = !!onPress,
  accessibilityLabel,
}: {
  icon: ReactNode;
  title: string;
  // Pastille ou badge posé juste après le titre.
  titleExtra?: ReactNode;
  subtitle?: ReactNode;
  right?: ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  selected?: boolean;
  dimmed?: boolean;
  chevron?: boolean;
  accessibilityLabel?: string;
}) {
  const body = (
    <>
      {icon}
      <View style={styles.body}>
        <View style={styles.titleLine}>
          <Text style={styles.name} numberOfLines={1}>
            {title}
          </Text>
          {titleExtra}
        </View>
        {typeof subtitle === 'string' ? (
          <Text style={styles.preview} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : (
          subtitle
        )}
      </View>
      {right}
      {chevron && <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />}
    </>
  );
  if (!onPress) {
    return <View style={[styles.row, dimmed && styles.dimmed]}>{body}</View>;
  }
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.row,
        selected && styles.rowSelected,
        pressed && styles.rowPressed,
        dimmed && styles.dimmed,
      ]}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      {body}
    </Pressable>
  );
}

// Petite pastille rose après un titre (« Meilleure offre »…).
export function FlatTag({ label }: { label: string }) {
  return (
    <View style={styles.tag}>
      <Text style={styles.tagText} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

export const flat = StyleSheet.create({
  // Texte gris d'appoint, aligné sur le titre et les sections.
  note: {
    paddingHorizontal: 20,
    marginTop: 14,
    fontSize: 14,
    lineHeight: 20,
    color: colors.textMuted,
  },
  // Valeur à droite d'une rangée (prix, montant).
  value: { fontSize: 16, fontWeight: '800', color: colors.primaryDeep },
});

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingTop: 4,
  },
  headerIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  titleBlock: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 6, gap: 6 },
  title: {
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.5,
    color: colors.primaryDeep,
  },
  subtitle: { fontSize: 16, lineHeight: 22, color: colors.textMuted },
  section: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.primaryDeep,
    paddingHorizontal: 20,
    marginTop: 30,
    marginBottom: 8,
  },
  sectionFirst: { marginTop: 12 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 14,
  },
  rowPressed: { backgroundColor: colors.surface },
  rowSelected: { backgroundColor: colors.selected },
  dimmed: { opacity: 0.55 },
  icon: {
    width: ICON,
    height: ICON,
    borderRadius: ICON / 2,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, minWidth: 0 },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flexShrink: 1, fontSize: 18, fontWeight: '700', color: colors.primaryDeep },
  preview: { marginTop: 3, fontSize: 16, color: colors.textMuted },
  tag: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    backgroundColor: colors.selected,
    flexShrink: 0,
  },
  tagText: { fontSize: 12, fontWeight: '800', color: colors.selectedInk },
});
