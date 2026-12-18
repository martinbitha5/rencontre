import { StyleSheet } from 'react-native';
import { colors, isDark, noPhotoBg, radius, shadows, spacing } from '@/theme';

export const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  container: { flex: 1 },
  headerTitle: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  // Bouton rond « aller aux derniers messages », posé au-dessus de la barre
  // de saisie, à droite.
  jumpBtn: {
    position: 'absolute',
    right: spacing.md,
    bottom: spacing.md,
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.cardSolid,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.floating,
  },
  jumpBadge: {
    position: 'absolute',
    top: -6,
    right: -4,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  jumpBadgeText: { color: colors.textOnAccent, fontSize: 11, fontWeight: '800' },
  // Cible tactile minimale des commandes du bandeau : 44 points, la taille
  // recommandée par les deux plateformes.
  // Appel audio, appel vidéo et menu, serrés à droite de l'en-tête.
  headerActions: { flexDirection: 'row', alignItems: 'center' },
  headerBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerAvatar: { width: 40, height: 40, borderRadius: 20 },
  headerAvatarFallback: {
    backgroundColor: noPhotoBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerAvatarLetter: { color: '#fff', fontSize: 15, fontWeight: '700' },
  // Prénom et badge certifié sur la même ligne.
  headerNameRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  headerName: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.2,
    color: colors.text,
    flexShrink: 1,
    maxWidth: 180,
  },
  headerText: { justifyContent: 'center' },
  // Présence sous le nom : point vert pour « En ligne », sinon texte gris.
  headerPresence: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 1 },
  onlineDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.success },
  headerPresenceText: { fontSize: 12.5, color: colors.textMuted, maxWidth: 200 },
  // « Écrit… » dans l'en-tête, à la couleur de la marque.
  headerTyping: { color: colors.accent, fontWeight: '600' },
  emptyText: {
    textAlign: 'center',
    color: colors.textMuted,
    marginTop: spacing.xl,
    fontSize: 15,
  },
  reactionText: { fontSize: 13 },
  actionOverlay: {
    flex: 1,
    backgroundColor: 'rgba(16, 17, 19,.55)',
    justifyContent: 'flex-end',
    padding: spacing.md,
  },
  actionCard: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.xs,
    marginBottom: spacing.lg,
  },
  emojiRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xs,
    marginBottom: spacing.sm,
  },
  emojiBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiText: { fontSize: 24 },
  // Menu d'appui long posé sur la bulle : voile léger, pas de flou, pour
  // que le message touché reste parfaitement lisible.
  menuVeil: { flex: 1, backgroundColor: 'rgba(16, 17, 19, 0.18)' },
  menuEmojiBar: {
    position: 'absolute',
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 6,
    borderRadius: 26,
    backgroundColor: colors.cardSolid,
    ...shadows.floating,
  },
  menuEmojiBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuAction: {
    position: 'absolute',
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.cardSolid,
    ...shadows.floating,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 12,
    paddingHorizontal: spacing.xs,
  },
  // Liste d'actions de l'appui long : Copier, Modifier, Supprimer.
  menuActions: {
    position: 'absolute',
    minWidth: 190,
    borderRadius: radius.md,
    backgroundColor: colors.cardSolid,
    overflow: 'hidden',
    ...shadows.floating,
  },
  menuActionRow: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  menuActionDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  actionRowText: { fontSize: 16, color: colors.text },
  actionRowTextDanger: { fontSize: 16, color: colors.danger, fontWeight: '600' },
  // Bandeau qui remplace le composeur quand le DM initial attend sa réponse.
  // Même gabarit que le composeur pour que la fin de l'écran ne saute pas.
  lockedNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
  },
  lockedNoticeText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    color: colors.textMuted,
  },
  sendBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.cardSolid,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Bandeau d'enregistrement : la pastille remplace le champ de saisie le
  // temps de la note vocale, la pastille rouge pulse tant que le micro tourne.
  recordingPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    minHeight: 46,
    borderRadius: 23,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  recordingDotWrap: {
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Onde derrière la pastille : même rouge, elle s'évase et s'efface en rythme.
  recordingDotHalo: {
    position: 'absolute',
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.danger,
  },
  recordingDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.danger,
  },
  // Chiffres tabulaires : le minuteur ne tremble pas quand les secondes défilent.
  recordingTimer: {
    fontSize: 15,
    color: colors.text,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  recordingLabel: { flex: 1, fontSize: 14, color: colors.textMuted },
  bubbleMedia: { padding: 3, backgroundColor: 'transparent', borderWidth: 0 },
  mediaBubble: {
    width: 210,
    height: 270,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  videoPoster: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#101113',
  },
  videoPosterPlay: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  videoPosterText: { color: 'rgba(255,255,255,0.85)', fontSize: 13, fontWeight: '600' },
  fullImageOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullImage: { width: '100%', height: '85%' },
  // `top` est posé à l'exécution depuis l'inset haut : voir Chat.tsx.
  fullImageClose: {
    position: 'absolute',
    right: 20,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // ---- Fil de messages, gabarit messagerie ----
  list: { paddingHorizontal: 10, paddingTop: spacing.sm, paddingBottom: spacing.sm, flexGrow: 1 },
  // 2 points entre deux bulles d'une même grappe, 10 entre deux grappes.
  rowGrouped: { marginTop: 2 },
  rowNewGroup: { marginTop: 10 },
  // Repère horaire centré, petites capitales grises : « MAR. 12:08 ».
  stamp: {
    alignSelf: 'center',
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.3,
    color: colors.textMuted,
    marginTop: 8,
    marginBottom: 10,
  },
  msgLine: { flexDirection: 'row', alignItems: 'flex-end' },
  msgLineMine: { justifyContent: 'flex-end' },
  msgLineTheirs: { justifyContent: 'flex-start' },
  msgColMine: { alignItems: 'flex-end', maxWidth: '76%' },
  msgColTheirs: { alignItems: 'flex-start', maxWidth: '76%' },
  bubble: { paddingHorizontal: 14, paddingVertical: 9 },
  // Bulle envoyée : gris plus soutenu que la bulle reçue, texte sombre
  // (noir et blanc, 18/12/2026 ; avant, violet pastel).
  bubbleMine: { backgroundColor: isDark ? 'rgba(255,255,255,0.22)' : '#e2e3e8' },
  // Bulle reçue pleine, sans contour : un gris clair, un voile en sombre.
  bubbleTheirs: { backgroundColor: isDark ? 'rgba(255,255,255,0.10)' : '#f2f2f4' },
  // Bulle « écrit… » : trois points dans une bulle reçue arrondie.
  typingRow: { marginTop: 6, marginBottom: 4 },
  typingBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  typingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.textMuted,
  },
  bubblePending: { opacity: 0.7 },
  bubbleText: { fontSize: 16, lineHeight: 21, color: colors.text },
  bubbleTextMine: { color: colors.text },
  // Trace d'appel (message kind 'call') : pastille d'icône, titre, durée.
  callTrace: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 2, minWidth: 150 },
  callTraceIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.06)',
  },
  callTraceIconMissed: { backgroundColor: isDark ? 'rgba(248,113,113,0.18)' : 'rgba(220,38,38,0.1)' },
  callTraceTitle: { fontSize: 15, fontWeight: '600', color: colors.text },
  callTraceSub: { fontSize: 13, color: colors.textMuted, marginTop: 1 },
  callTraceSubMine: { color: colors.textMuted },
  // Emojis seuls : en grand, sans bulle.
  emojiBubble: { paddingVertical: 2 },
  bigEmoji: { fontSize: 40, lineHeight: 50 },
  reactionsPill: {
    flexDirection: 'row',
    gap: 3,
    backgroundColor: colors.cardSolid,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginTop: -8,
    ...(isDark ? {} : { shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } }),
    elevation: 1,
  },
  reactionsMine: { alignSelf: 'flex-end', marginRight: 8 },
  reactionsTheirs: { alignSelf: 'flex-start', marginLeft: 8 },
  // Trace d'un message supprimé : bulle vide bordée, texte en italique.
  bubbleDeleted: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: colors.border,
  },
  deletedRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  deletedText: { fontSize: 14, fontStyle: 'italic', color: colors.textMuted },
  // « Modifié » sous une bulle dont le texte a été changé.
  editedText: { fontSize: 11, color: colors.textMuted, marginTop: 3, marginHorizontal: 6 },
  editedTextMine: { alignSelf: 'flex-end' },
  tapTime: { fontSize: 11, color: colors.textMuted, marginTop: 3, marginHorizontal: 6 },
  // « ✓✓ Vu » sous mon dernier message lu.
  seenRow: {
    alignSelf: 'flex-end',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
    marginRight: 4,
  },
  seenText: { fontSize: 13, color: colors.text },
  // Lien discret sous un message reçu qui contient des coordonnées.
  reportLink: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 6,
    marginLeft: 4,
  },
  reportLinkText: {
    fontSize: 13,
    color: colors.textMuted,
    textDecorationLine: 'underline',
  },

  statusText: {
    alignSelf: 'flex-end',
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 4,
    marginRight: 4,
  },

  // ---- Note vocale ----
  voiceRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 2 },
  voicePlay: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  voicePlayMine: { backgroundColor: colors.background },
  voicePlayTheirs: { backgroundColor: colors.accent },
  wave: { flexDirection: 'row', alignItems: 'center', gap: 2, height: 26 },
  waveBar: { width: 3, borderRadius: 1.5 },
  voiceText: { fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'], minWidth: 32 },

  // ---- Barre de saisie ----
  // Réponse à un message, à la manière d'Instagram : rien de coloré. Une
  // petite ligne grise « Tu as répondu », le message cité en bulle grise
  // estompée juste au-dessus, puis la réponse.
  swipeReplyIcon: {
    position: 'absolute',
    left: 6,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  swipeReplyCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: isDark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.06)',
  },
  replyLabel: { fontSize: 12, color: colors.textMuted, marginBottom: 3, marginHorizontal: 4 },
  quoteBubble: {
    maxWidth: '100%',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingTop: 7,
    paddingBottom: 12,
    marginBottom: -6,
    backgroundColor: isDark ? 'rgba(255,255,255,0.07)' : '#f4f5f7',
  },
  quoteBubbleText: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  replyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 16,
    paddingRight: 6,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  replyBarName: { fontSize: 13, fontWeight: '600', color: colors.text },
  replyBarText: { fontSize: 13, color: colors.textMuted, marginTop: 1 },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 8,
    paddingVertical: 8,
    gap: 6,
  },
  iconBtn: { width: 40, height: 42, alignItems: 'center', justifyContent: 'center' },
  inputPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-end',
    minHeight: 42,
    borderRadius: 21,
    backgroundColor: isDark ? 'rgba(255, 255, 255, 0.10)' : '#f0f1f4',
    paddingLeft: 16,
    paddingRight: 6,
  },
  // Texte (et « Votre message… ») centré dans la pilule de 42 px : une ligne
  // de 20 px et 11 px de marge en haut comme en bas, sur les deux plateformes.
  // Avant, Android n'avait que 8 px de chaque côté plus le blanc de police
  // natif, et collait le texte en haut d'un champ multiligne : il paraissait
  // décalé vers le bas ou le haut selon l'appareil.
  input: {
    flex: 1,
    minHeight: 42,
    maxHeight: 120,
    paddingTop: 11,
    paddingBottom: 11,
    paddingHorizontal: 0,
    fontSize: 16,
    lineHeight: 20,
    color: colors.text,
    textAlignVertical: 'center',
    includeFontPadding: false,
  },
  inPillBtn: { width: 34, height: 42, alignItems: 'center', justifyContent: 'center' },
  // Palette d'emojis, bande défilante posée juste au-dessus du champ.
  emojiBar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  emojiBarContent: { paddingHorizontal: 8, paddingVertical: 6 },
  emojiKey: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  emojiKeyText: { fontSize: 28 },
});
