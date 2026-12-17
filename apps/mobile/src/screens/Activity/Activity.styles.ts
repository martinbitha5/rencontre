import { StyleSheet } from 'react-native';
import { colors, isDark, radius, shadows, spacing } from '@/theme';
import { ALERT_RED } from '@/components/LikesTeaserRow';

// Même grammaire que Discussions et Notifications : fond blanc, grand titre
// à gauche, rangées sans carte ni trait, avatars ronds de 64, pastilles
// rouges des nouveautés.
const AVATAR = 64;

export const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },

  // ---- En-tête et onglets ----
  header: { paddingTop: 8 },
  headerTitle: {
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.5,
    color: colors.primaryDeep,
    paddingHorizontal: 20,
    paddingBottom: 10,
  },
  // Onglets à largeur égale sur toute la largeur ; le trait actif glisse
  // dessous (voir tabIndicatorTrack), un fil gris marque la base.
  tabs: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
  },
  tabText: { fontSize: 16, fontWeight: '600', color: colors.textMuted },
  tabTextActive: { fontSize: 16, fontWeight: '800', color: colors.primaryDeep },
  tabCount: {
    minWidth: 18,
    height: 18,
    paddingHorizontal: 5,
    borderRadius: 9,
    backgroundColor: ALERT_RED,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabCountText: { fontSize: 11, fontWeight: '800', color: '#ffffff' },
  tabIndicatorTrack: {
    position: 'absolute',
    left: 12,
    bottom: -1,
    height: 3,
    alignItems: 'center',
  },
  tabIndicator: { width: 36, height: 3, borderRadius: 2, backgroundColor: colors.accent },

  // ---- Pages ----
  pagerWrap: { flex: 1 },
  pageList: { flex: 1 },
  // ---- Grille des likes reçus ----
  likerGrid: { paddingHorizontal: 16 },
  likerGridRow: { gap: 12, marginBottom: 12 },
  likerCard: {
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  likerCardLetter: { fontSize: 40, fontWeight: '800', color: colors.textMuted },
  likerCardShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '45%' },
  likerCardInfo: { position: 'absolute', left: 12, right: 12, bottom: 12 },
  likerCardNameLine: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  likerCardName: { flexShrink: 1, fontSize: 17, fontWeight: '800', color: '#ffffff' },
  likerCardSub: { marginTop: 2, fontSize: 12, color: 'rgba(255,255,255,0.85)' },
  listContent: { paddingTop: 4, paddingBottom: spacing.xl },
  sentContent: { padding: spacing.md, paddingBottom: spacing.xl, gap: spacing.md },
  pageCaption: {
    fontSize: 14,
    color: colors.textMuted,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 6,
  },

  // Reçus / Envoyés : piste grise, segment actif blanc et en relief, comme
  // un contrôle segmenté natif.
  dmSegmentWrap: { paddingHorizontal: spacing.md, paddingTop: 12, paddingBottom: 4 },
  dmSegment: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 3,
  },
  dmSegmentItem: { flex: 1, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  dmSegmentItemActive: {
    backgroundColor: isDark ? 'rgba(255,255,255,0.14)' : '#ffffff',
    ...(isDark
      ? {}
      : { shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } }),
    elevation: 1,
  },
  dmSegmentText: { fontSize: 15, fontWeight: '600', color: colors.textMuted },
  dmSegmentTextActive: { color: colors.primaryDeep, fontWeight: '700' },

  // ---- Rangées ----
  row: {
    height: 84,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
  },
  rowPressed: { backgroundColor: colors.surface },
  rowAvatar: { width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2 },
  rowAvatarLetter: { fontSize: 24, fontWeight: '700', color: colors.textMuted },
  noPhoto: { backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  rowBadge: { position: 'absolute', bottom: -2, right: -2 },
  rowDot: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: ALERT_RED,
    borderWidth: 2.5,
    borderColor: colors.background,
  },
  rowBody: { flex: 1, minWidth: 0 },
  rowTitleLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowName: { flexShrink: 1, fontSize: 18, fontWeight: '700', color: colors.primaryDeep },
  rowSub: { flexShrink: 1, fontSize: 15, color: colors.textMuted, marginTop: 3 },
  rowTime: { fontSize: 12, color: colors.textMuted },
  onlineRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  onlineDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.success, marginTop: 3 },

  // Actions à droite : pilule « Répondre », rond cœur, étoile.
  accentPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.accent,
    borderRadius: radius.full,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  accentPillText: { fontSize: 14, fontWeight: '800', color: colors.textOnAccent },
  likeBtn: {
    minWidth: 46,
    height: 46,
    paddingHorizontal: 12,
    borderRadius: 23,
    flexDirection: 'row',
    gap: 4,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  starBtn: { padding: 4 },

  // ---- DMs envoyés : cartes ----
  sentCard: {
    backgroundColor: colors.cardSolid,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: spacing.md,
    gap: 12,
    ...shadows.card,
  },
  sentHead: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  // Le message tel qu'il est parti : la même bulle violette que dans la
  // conversation.
  sentBubble: {
    alignSelf: 'flex-end',
    maxWidth: '88%',
    backgroundColor: isDark ? '#4a3c6e' : '#e6dcfa',
    borderRadius: 20,
    borderBottomRightRadius: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  sentBubbleText: { fontSize: 15, lineHeight: 21, color: colors.text },
  sentFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  sentWaiting: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  sentStatusText: { flexShrink: 1, fontSize: 13, fontWeight: '600', color: colors.textMuted },
  withdrawBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 4 },
  withdrawText: { fontSize: 13, fontWeight: '700', color: colors.danger },

  // ---- Vide ----
  emptyMascot: { marginBottom: spacing.lg },
  emptyText: {
    fontSize: 15,
    color: colors.textMuted,
    textAlign: 'center',
    maxWidth: 300,
    lineHeight: 22,
  },
});
