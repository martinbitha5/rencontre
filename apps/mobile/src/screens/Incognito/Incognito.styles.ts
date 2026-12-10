import { StyleSheet } from 'react-native';
import { colors, spacing } from '@/theme';

// Le reste de l'écran vient de components/FlatScreen.
export const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { paddingBottom: spacing.lg },
  titleRow: { flexDirection: 'row', alignItems: 'center', paddingRight: 16 },
  months: { fontSize: 22, fontWeight: '800', color: colors.primaryDeep, lineHeight: 24 },
  monthsUnit: { fontSize: 11, fontWeight: '700', color: colors.textMuted },
  price: { marginTop: 3, fontSize: 16, fontWeight: '800', color: colors.primaryDeep },
  priceAlt: { marginTop: 1, fontSize: 14, color: colors.textMuted },
  footer: { borderRadius: 0 },
  footerInner: { padding: spacing.md },
});
