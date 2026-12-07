import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Reanimated, { SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, isDark } from '@/theme';
import { haptic } from '@/utils/haptics';

// Feuille d'actions posée en bas de l'écran : une carte arrondie, une ligne
// par action, séparées d'un trait fin. Toucher le voile referme. Même rendu
// sur iOS et Android (l'ActionSheet natif n'existe que sur iOS).
//
// Animation : le voile en fondu (Modal natif), la carte qui monte depuis le
// bas (Reanimated, sur le thread UI) : 60 images/s même si le JS est occupé.

export interface SheetAction {
  label: string;
  onPress: () => void;
  destructive?: boolean;
}

export function ActionSheet({
  visible,
  actions,
  onClose,
}: {
  visible: boolean;
  actions: SheetAction[];
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Fermer le menu" />
      <View style={[styles.wrap, { paddingBottom: insets.bottom + 8 }]} pointerEvents="box-none">
        <Reanimated.View entering={SlideInDown.duration(240)} style={styles.card}>
          {actions.map((a, i) => (
            <Pressable
              key={a.label}
              onPress={() => {
                haptic.tap();
                onClose();
                // L'action part une fois la feuille fermée : une alerte ou un
                // autre Modal ne doit pas s'ouvrir par-dessus celle-ci.
                setTimeout(a.onPress, 250);
              }}
              style={({ pressed }) => [
                styles.row,
                i > 0 && styles.rowBorder,
                pressed && { backgroundColor: colors.surface },
              ]}
              accessibilityRole="button"
            >
              <Text style={[styles.label, a.destructive && styles.labelDanger]}>{a.label}</Text>
            </Pressable>
          ))}
        </Reanimated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: isDark ? 'rgba(0,0,0,0.55)' : 'rgba(0,0,0,0.38)',
  },
  wrap: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 12 },
  card: {
    backgroundColor: colors.cardSolid,
    borderRadius: 22,
    overflow: 'hidden',
  },
  row: { minHeight: 58, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  rowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  label: { fontSize: 18, color: colors.text, textAlign: 'center' },
  labelDanger: { color: '#d32f2f' },
});
