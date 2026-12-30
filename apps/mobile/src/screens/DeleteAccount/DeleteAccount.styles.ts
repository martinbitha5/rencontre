import { StyleSheet } from 'react-native';
import { colors, spacing } from '@/theme';

// Partagé avec AccountAway : même mise en page (pictogramme, titre, texte
// centré, actions en bas).
export const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: {
    flexGrow: 1,
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
  },
  centered: { justifyContent: 'center' },
  title: {
    marginTop: spacing.md,
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
    color: colors.primaryDeep,
  },
  text: {
    marginTop: spacing.md,
    fontSize: 16,
    lineHeight: 23,
    textAlign: 'center',
    color: colors.textMuted,
  },
  actions: { paddingHorizontal: spacing.md, paddingBottom: spacing.md, gap: spacing.sm },
});
