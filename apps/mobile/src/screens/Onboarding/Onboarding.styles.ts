import { StyleSheet } from 'react-native';
import { colors, spacing } from '@/theme';

// Espace entre les cases photo, repris dans le calcul de leur taille.
export const PHOTO_GAP = 9;

// Onboarding : une question par écran sur fond clair. Titre gras aligné à
// gauche, explication grise dessous, réponses en cartes à liseré fin, et le
// bouton collé en bas.
export const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  container: { flex: 1 },
  content: { paddingBottom: spacing.xl },

  titleBlock: {
    paddingHorizontal: spacing.lg,
    marginTop: 12,
    gap: 6,
  },
  title: {
    fontSize: 27,
    fontWeight: '800',
    color: colors.text,
    lineHeight: 32,
    letterSpacing: -0.4,
  },
  subtitle: { fontSize: 14, color: colors.textMuted, lineHeight: 20 },
  // Étiquette « À PROPOS DE TOI » / « TES RENCONTRES » au-dessus du titre.
  eyebrow: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: colors.textMuted,
  },

  // Genre et profils à voir : deux grandes cartes côte à côte.
  tileRow: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.sm },
  body: { paddingHorizontal: spacing.lg, marginTop: spacing.lg, gap: spacing.sm },
  cardStack: { gap: 9 },

  // Deux petites questions sur un même écran (tabac, alcool).
  questionStack: { gap: 30, marginTop: spacing.sm },
  question: { gap: 12 },
  questionHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  questionTitle: { fontSize: 16, fontWeight: '700', color: colors.text },

  // Champ nu souligné : prénom, métier, présentation.
  nameBlock: { marginTop: spacing.sm, gap: spacing.xs },
  nameField: {
    fontSize: 24,
    fontWeight: '700',
    color: colors.text,
    paddingVertical: spacing.sm,
  },
  lineField: {
    fontSize: 17,
    fontWeight: '600',
    color: colors.text,
    paddingVertical: spacing.sm,
  },
  bioField: {
    fontSize: 16,
    color: colors.text,
    minHeight: 110,
    paddingVertical: spacing.sm,
    lineHeight: 22,
  },
  bioCount: { fontSize: 12, color: colors.textMuted, textAlign: 'right' },

  // Date de naissance : trois cases.
  dateRow: { flexDirection: 'row', gap: spacing.sm },
  dateCol: { flex: 1, gap: 6 },
  dateColWide: { flex: 1.3 },
  dateLabel: { fontSize: 13, fontWeight: '700', color: colors.text, marginLeft: 4 },
  dateBox: {
    height: 54,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.cardSolid,
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
  },
  dateBoxOn: { borderColor: colors.primary },
  ageHint: { fontSize: 14, fontWeight: '600', color: colors.text, marginTop: spacing.sm },

  // Sélecteur de pays : même carte que les réponses, drapeau à gauche.
  countryField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  countryValue: {
    flex: 1,
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '600',
    color: colors.text,
    textAlignVertical: 'center',
    includeFontPadding: false,
  },
  countryFlag: {
    fontSize: 20,
    lineHeight: 24,
    textAlignVertical: 'center',
    includeFontPadding: false,
  },
  note: { fontSize: 13, color: colors.textMuted, lineHeight: 18, marginTop: spacing.xs },

  // Photos : la principale en grand, deux à sa droite, trois dessous. Les
  // tailles sont calculées dans l'écran (voir photoCell).
  photoGrid: { gap: PHOTO_GAP },
  photoRow: { flexDirection: 'row', gap: PHOTO_GAP },
  photoCol: { gap: PHOTO_GAP },
  photoCell: { borderRadius: 18, overflow: 'hidden' },
  photoImg: { width: '100%', height: '100%' },
  photoEmpty: {
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  photoEmptyNext: {
    borderColor: colors.primary,
    backgroundColor: 'rgba(253, 38, 122, 0.06)',
  },
  photoPlus: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoPlusNext: { backgroundColor: colors.primary },
  photoPlusMain: { width: 54, height: 54, borderRadius: 27, backgroundColor: colors.primary },
  photoMainLabel: { fontSize: 15, fontWeight: '700', color: colors.primaryDark },
  photoTip: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: spacing.sm },
  photoTipText: { flex: 1, fontSize: 13.5, lineHeight: 18, color: colors.textMuted },
  mainTag: {
    position: 'absolute',
    left: 10,
    top: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primary,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  mainTagText: { fontSize: 12, fontWeight: '800', color: colors.textOnPrimary },
  photoRemove: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Taille.
  heightBlock: { gap: spacing.md, marginTop: spacing.sm },
  heightReadout: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  heightValue: { fontSize: 40, fontWeight: '800', letterSpacing: -0.5, color: colors.text },
  heightEmpty: { fontSize: 17, lineHeight: 50, fontWeight: '600', color: colors.textMuted },
  heightClearText: { fontSize: 14, fontWeight: '600', color: colors.textMuted },

  // Centres d'intérêt.
  interestGroup: { gap: spacing.sm, marginBottom: spacing.sm },
  interestTitle: { fontSize: 13, fontWeight: '700', color: colors.textMuted },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },

  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    backgroundColor: colors.background,
  },
  error: {
    fontSize: 13,
    color: colors.danger,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
});
