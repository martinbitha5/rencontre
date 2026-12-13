import { StyleSheet } from 'react-native';
import { colors, spacing } from '@/theme';

// Le reste de l'écran vient de components/FlatScreen.
export const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { paddingBottom: spacing.lg },
  block: { paddingHorizontal: 20 },
  // Champ plat : fond surface, sans bordure ni ombre, comme une rangée.
  codeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 28,
    paddingLeft: 20,
    padding: 6,
    gap: spacing.sm,
  },
  codeText: {
    flex: 1,
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: 3,
    color: colors.primaryDeep,
  },
  copyBtn: {
    backgroundColor: colors.accent,
    borderRadius: 22,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  copyBtnText: { fontSize: 15, fontWeight: '800', color: colors.textOnAccent },
  codeInput: {
    flex: 1,
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 3,
    color: colors.primaryDeep,
    paddingVertical: 8,
  },
  hint: { fontSize: 16, color: colors.textMuted, lineHeight: 22 },
  errorLine: { fontSize: 14, color: colors.danger, fontWeight: '600', marginTop: spacing.sm },
  paidLine: { fontSize: 14, color: colors.success, fontWeight: '600', marginTop: spacing.sm },
  faqLink: { color: colors.primary, fontWeight: '700', textDecorationLine: 'underline' },
  footer: { paddingHorizontal: 20, paddingTop: spacing.sm, paddingBottom: spacing.md },
});
