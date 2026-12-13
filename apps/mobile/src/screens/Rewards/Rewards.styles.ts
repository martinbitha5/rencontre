import { StyleSheet } from 'react-native';
import { colors, spacing } from '@/theme';

// Le reste de l'écran vient de components/FlatScreen.
export const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { paddingBottom: spacing.xl },
  balanceLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 20,
    marginTop: 4,
  },
  balanceText: { fontSize: 16, fontWeight: '700', color: colors.primaryDeep },
  rowText: { marginTop: 3, fontSize: 16, lineHeight: 21, color: colors.textMuted },
  codeLine: { fontSize: 14, color: colors.textMuted, marginTop: 4 },
  code: { fontWeight: '800', color: colors.primary, letterSpacing: 1 },
  amount: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  sponsor: { paddingHorizontal: 20, gap: spacing.sm },
});
