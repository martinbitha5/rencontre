import { Ionicons } from '@expo/vector-icons';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, isDark } from '@/theme';
import { haptic } from '@/utils/haptics';

// Feuille « Trier par » : bouton d'en-tête de section (Discussions,
// Notifications) qui ouvre une courte liste de choix posée en bas de
// l'écran. Animation native du Modal (glissement), aucun calcul en JS.

export interface SortOption<K extends string> {
  key: K;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}

export function SortButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      hitSlop={10}
      style={({ pressed }) => [styles.btn, pressed && { opacity: 0.5 }]}
      accessibilityRole="button"
      accessibilityLabel="Trier par"
    >
      <Ionicons name="filter" size={18} color={colors.primaryDeep} />
      <Text style={styles.btnText}>Trier par</Text>
    </Pressable>
  );
}

export function SortSheet<K extends string>({
  visible,
  options,
  value,
  onChange,
  onClose,
}: {
  visible: boolean;
  options: SortOption<K>[];
  value: K;
  onChange: (k: K) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Fermer" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
        <View style={styles.grabber} />
        <Text style={styles.title}>Trier par</Text>
        {options.map((o) => {
          const active = o.key === value;
          return (
            <Pressable
              key={o.key}
              onPress={() => {
                haptic.select();
                onChange(o.key);
                onClose();
              }}
              style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <Ionicons name={o.icon} size={20} color={colors.text} />
              <Text style={[styles.rowText, active && styles.rowTextActive]}>{o.label}</Text>
              {active && <Ionicons name="checkmark" size={20} color={colors.accent} />}
            </Pressable>
          );
        })}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  btn: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  btnText: { fontSize: 16, fontWeight: '700', color: colors.primaryDeep },
  backdrop: { flex: 1, backgroundColor: isDark ? 'rgba(0,0,0,0.55)' : 'rgba(0,0,0,0.3)' },
  sheet: {
    backgroundColor: colors.cardSolid,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  grabber: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.border,
    marginBottom: 12,
  },
  title: { fontSize: 18, fontWeight: '800', color: colors.primaryDeep, marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  rowText: { flex: 1, fontSize: 16, color: colors.text },
  rowTextActive: { fontWeight: '700' },
});
