import { StyleSheet } from 'react-native';
import { colors, isDark, spacing } from '@/theme';
import { ALERT_RED } from '@/components/LikesTeaserRow';

// Même grammaire que Discussions : fond blanc, lignes sans carte, grands
// avatars ronds, point rouge des nouveautés.
const AVATAR = 64;

export const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    height: 52,
  },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 19,
    fontWeight: '700',
    color: colors.primaryDeep,
  },
  sortRow: { alignItems: 'flex-end', paddingHorizontal: 20, paddingTop: 6, paddingBottom: 10 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { paddingBottom: spacing.xl * 2 },
  emptyWrap: { flexGrow: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 10 },
  rowPressed: { backgroundColor: colors.surface },
  avatar: { width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2 },
  avatarFallback: { backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  avatarLetter: { fontSize: 24, fontWeight: '700', color: colors.textMuted },
  icon: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  redDot: {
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
  tone_rose: { backgroundColor: colors.selected },
  tone_green: { backgroundColor: isDark ? 'rgba(22,163,74,0.18)' : '#dcfce7' },
  tone_orange: { backgroundColor: isDark ? 'rgba(245,158,11,0.18)' : '#fef3c7' },
  tone_grey: { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#ececf0' },
  ink_rose: { color: colors.primary },
  ink_green: { color: '#16a34a' },
  ink_orange: { color: '#d97706' },
  ink_grey: { color: colors.textMuted },
  body: { flex: 1, minWidth: 0, gap: 3 },
  name: { fontSize: 18, fontWeight: '700', color: colors.primaryDeep },
  sub: { fontSize: 16, color: colors.textMuted },
  text: { fontSize: 15, lineHeight: 20, color: colors.textMuted },
  time: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  star: { padding: 4 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40, gap: 10 },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.selected,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: colors.text },
  emptyText: { fontSize: 14, lineHeight: 20, color: colors.textMuted, textAlign: 'center' },
});
