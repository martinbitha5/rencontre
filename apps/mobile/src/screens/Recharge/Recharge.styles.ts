import { StyleSheet } from 'react-native';
import { colors, spacing } from '@/theme';

// Le reste de l'écran vient de components/FlatScreen.
export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingBottom: spacing.xl },
  flag: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  coins: { marginTop: 3, fontSize: 16, color: colors.textMuted },
  price: { marginTop: 2, fontSize: 16, fontWeight: '800', color: colors.primaryDeep },
  priceAlt: { fontSize: 13, fontWeight: '600', color: colors.textMuted },
  buyBtn: {
    marginHorizontal: 20,
    marginTop: 24,
    height: 54,
    borderRadius: 27,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buyText: { fontSize: 16, fontWeight: '700', color: colors.textOnAccent },
  soon: {
    fontSize: 13,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.sm,
    paddingHorizontal: 20,
  },
});
