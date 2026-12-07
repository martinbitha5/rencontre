import { StyleSheet } from 'react-native';
import { colors, isDark, spacing } from '@/theme';

import { ALERT_RED } from '@/components/LikesTeaserRow';

const AVATAR = 64;
const STRIP = 72;

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },

  // ---- En-tête ----
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 6,
  },
  headerTitle: {
    flex: 1,
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.5,
    color: colors.primaryDeep,
  },
  headerIcons: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  headerIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  headerBadge: {
    position: 'absolute',
    top: 3,
    right: 2,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: ALERT_RED,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.background,
  },
  headerBadgeText: { color: '#ffffff', fontSize: 10, fontWeight: '800' },
  headerDot: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: ALERT_RED,
  },

  listContent: { paddingBottom: spacing.xl },

  // ---- Likes et Matchs ----
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.primaryDeep,
    paddingHorizontal: 20,
    marginTop: 12,
    marginBottom: 12,
  },
  stripContent: { paddingHorizontal: 14, gap: 10 },
  stripItem: { width: STRIP + 8, alignItems: 'center' },
  stripEmptyRow: { flexDirection: 'row', gap: 10, marginLeft: 10 },
  stripAvatar: { width: STRIP, height: STRIP, borderRadius: STRIP / 2 },
  stripPlaceholder: {
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Emplacement libre : un rond à peine dessiné.
  stripEmpty: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: isDark ? 'rgba(255,255,255,0.08)' : '#f1f2f5',
  },
  likesRing: {
    padding: 3,
    borderRadius: STRIP / 2 + 5,
    borderWidth: 2,
    borderColor: colors.border,
  },
  likesRingNew: { borderColor: ALERT_RED },
  matchRing: {
    padding: 3,
    borderRadius: STRIP / 2 + 5,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  likesPill: {
    position: 'absolute',
    right: -6,
    bottom: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    backgroundColor: ALERT_RED,
  },
  likesPillText: { color: '#ffffff', fontSize: 13, fontWeight: '800' },
  stripLabel: {
    marginTop: 6,
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
    textAlign: 'center',
  },

  // ---- Messages ----
  messagesHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginTop: 26,
    marginBottom: 8,
  },
  sectionTitleInline: { fontSize: 20, fontWeight: '700', color: colors.primaryDeep },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 14,
  },
  rowPressed: { backgroundColor: colors.surface },
  avatarWrap: { position: 'relative' },
  avatar: { width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2 },
  avatarFallback: {
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: { fontSize: 24, fontWeight: '700', color: colors.textMuted },
  unreadDot: {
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
  verifiedWrap: { position: 'absolute', bottom: -2, right: -2 },
  rowBody: { flex: 1, minWidth: 0 },
  rowTitleLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowName: { flexShrink: 1, fontSize: 18, fontWeight: '700', color: colors.primaryDeep },
  rowTime: { fontSize: 12, color: colors.textMuted },
  rowPreview: { marginTop: 3, fontSize: 16, color: colors.textMuted },
  rowPreviewUnread: { color: colors.text, fontWeight: '600' },
  star: { padding: 4 },
  
  // ---- Vide ----
  empty: { alignItems: 'center', paddingHorizontal: 32, paddingTop: 40 },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.primaryDeep,
    textAlign: 'center',
  },
  emptyText: {
    marginTop: 8,
    fontSize: 15,
    lineHeight: 21,
    color: colors.textMuted,
    textAlign: 'center',
  },
  emptyActions: { marginTop: 20, alignSelf: 'stretch' },
});
