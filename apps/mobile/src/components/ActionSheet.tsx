import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Reanimated, { SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, isDark } from '@/theme';
import { haptic } from '@/utils/haptics';

// Feuille d'actions posée en bas de l'écran : une carte arrondie, une ligne
// par action, séparées d'un trait fin. Toucher le voile referme. Même rendu
// sur iOS et Android (l'ActionSheet natif n'existe que sur iOS).
//
// Elle sert aussi de confirmation (« Supprimer ce message ? ») à la place de
// l'Alert native, sèche et différente d'une plateforme à l'autre : un titre,
// un texte, les actions, puis une carte « Annuler » à part.
//
// Animation : le voile en fondu (Modal natif), la carte qui monte depuis le
// bas avec un léger ressort (Reanimated, sur le thread UI) : 60 images/s même
// si le JS est occupé.

export interface SheetAction {
  label: string;
  onPress: () => void;
  destructive?: boolean;
}

const ENTER = SlideInDown.springify().damping(22).stiffness(260).mass(0.8);

export function ActionSheet({
  visible,
  actions,
  onClose,
  title,
  message,
  cancelLabel,
}: {
  visible: boolean;
  actions: SheetAction[];
  onClose: () => void;
  title?: string;
  message?: string;
  // Affiche une carte « Annuler » séparée sous les actions.
  cancelLabel?: string;
}) {
  const insets = useSafeAreaInsets();
  const hasHeader = !!title || !!message;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Fermer le menu" />
      <View style={[styles.wrap, { paddingBottom: insets.bottom + 8 }]} pointerEvents="box-none">
        <Reanimated.View entering={ENTER} style={styles.stack}>
          <View style={styles.card}>
            {hasHeader && (
              <View style={styles.header}>
                {!!title && <Text style={styles.title}>{title}</Text>}
                {!!message && <Text style={styles.message}>{message}</Text>}
              </View>
            )}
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
                  (i > 0 || hasHeader) && styles.rowBorder,
                  pressed && { backgroundColor: colors.surface },
                ]}
                accessibilityRole="button"
                accessibilityLabel={a.label}
              >
                <Text style={[styles.label, a.destructive && styles.labelDanger]}>{a.label}</Text>
              </Pressable>
            ))}
          </View>
          {!!cancelLabel && (
            <Pressable
              onPress={() => {
                haptic.tap();
                onClose();
              }}
              style={({ pressed }) => [
                styles.card,
                styles.row,
                pressed && { backgroundColor: colors.surface },
              ]}
              accessibilityRole="button"
            >
              <Text style={[styles.label, styles.labelCancel]}>{cancelLabel}</Text>
            </Pressable>
          )}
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
  stack: { gap: 8 },
  card: {
    backgroundColor: colors.cardSolid,
    borderRadius: 22,
    overflow: 'hidden',
  },
  header: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 16, gap: 6 },
  title: { fontSize: 16, fontWeight: '700', color: colors.text, textAlign: 'center' },
  message: { fontSize: 14, lineHeight: 19, color: colors.textMuted, textAlign: 'center' },
  row: { minHeight: 58, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  rowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  label: { fontSize: 18, color: colors.text, textAlign: 'center' },
  labelDanger: { color: '#d32f2f' },
  labelCancel: { fontWeight: '700' },
});
