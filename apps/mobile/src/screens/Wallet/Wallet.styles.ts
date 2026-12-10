import { StyleSheet } from 'react-native';
import { colors, spacing } from '@/theme';

// Le reste de l'écran vient de components/FlatScreen.
export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingBottom: spacing.xl },

  balanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 20,
  },
  balanceValue: {
    fontSize: 44,
    fontWeight: '800',
    letterSpacing: -1,
    color: colors.primaryDeep,
  },
  balanceUnit: {
    paddingHorizontal: 20,
    fontSize: 16,
    fontWeight: '600',
    color: colors.textMuted,
    marginBottom: 6,
  },
  balanceSub: {
    paddingHorizontal: 20,
    marginTop: 2,
    fontSize: 15,
    lineHeight: 20,
    color: colors.textMuted,
  },
});
