import { StyleSheet } from 'react-native';
import { colors, spacing } from '@/theme';

// Le reste de l'écran vient de components/FlatScreen.
export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingBottom: spacing.xl },
  emptyWrap: { alignItems: 'center', gap: spacing.sm, paddingTop: spacing.xl },
  emptyText: { fontSize: 16, color: colors.textMuted },
  txDetail: { marginTop: 3, fontSize: 15, lineHeight: 20, color: colors.textMuted },
  txAmountWrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  txAmountPos: { color: colors.success },
  txAmountNeg: { color: colors.danger },
  secureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginTop: spacing.md,
  },
  secureText: { fontSize: 12, color: colors.textMuted },
});
