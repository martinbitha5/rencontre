import { StyleSheet } from 'react-native';
import { colors, radius, spacing } from '@/theme';

// Le reste de l'écran vient de components/FlatScreen ; les cartes de
// forfaits gardent leur dessin d'origine.
export const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { paddingBottom: spacing.lg },
  titleRow: { flexDirection: 'row', alignItems: 'center', paddingRight: 16 },
  plansRow: { flexDirection: 'row', gap: spacing.sm, paddingHorizontal: 20 },
  // La répartition dans la rangée vit sur l'enveloppe animée, l'habillage sur
  // la zone tactile.
  planOuter: { flex: 1 },
  plan: {
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.card,
    overflow: 'hidden',
  },
  planActive: { borderColor: colors.primary, borderWidth: 2 },
  planBadge: {
    backgroundColor: colors.primary,
    paddingVertical: 4,
    alignItems: 'center',
  },
  planBadgeEmpty: { backgroundColor: colors.surface },
  planBadgeText: { fontSize: 11, fontWeight: '800', color: colors.textOnPrimary },
  planBody: { alignItems: 'center', paddingVertical: spacing.md, gap: 2 },
  planMonths: { fontSize: 26, fontWeight: '800', color: colors.text },
  planMonthsUnit: { fontSize: 13, fontWeight: '700', color: colors.textMuted },
  planPrice: { fontSize: 13, fontWeight: '800', color: colors.primary, textAlign: 'center' },
  planPriceUsd: { fontSize: 11, fontWeight: '600', color: colors.textMuted },
  footer: { borderRadius: 0 },
  footerInner: { padding: spacing.md },
});
