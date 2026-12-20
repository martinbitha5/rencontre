import { Ionicons } from '@expo/vector-icons';

import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { KeyboardAvoidingView, KEYBOARD_PRESS_RETENTION } from '@/components/keyboard';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { sendDirectMessage } from '@/services/api';
import { COIN_NAME_PLURAL, formatCoins } from '@/config/economy';
import { PAYMENTS_ENABLED } from '@/config/features';
import { haptic } from '@/utils/haptics';
import { useWallet } from '@/providers/wallet';
import { GOAL_OPTIONS, labelFor } from '@/profileOptions';
import type { DirectMessageResult } from '@/types';
import { Photo } from '@/components/Photo';

// Écran d'envoi du premier message (20/12/2026, modèle Tinder) : fond
// sombre, croix en haut à gauche, une phrase d'accroche, puis un carrousel
// horizontal des photos et des infos de la personne, et le champ de message
// en pilule tout en bas. Clavier ouvert, l'accroche s'efface et le prénom
// passe dans l'en-tête.
//
// La logique est inchangée : mêmes règles de contenu, même envoi, même
// contrat (target / onClose / onResult) pour les écrans qui l'utilisent.
//
// Les marges de la fenêtre viennent du provider racine, qui traverse la
// Modal : sur Android à barre d'état translucide, une SafeAreaView native ne
// les recevait pas et le bouton de sortie passait sous la barre d'état.

interface Target {
  user_id: string;
  display_name: string;
  // Présent sur les profils du feed et des favoris : nourrit le carrousel.
  photos?: { path: string }[];
  // Infos facultatives du profil, affichées en cartes après les photos.
  birth_date?: string | null;
  city_name?: string | null;
  gender?: string | null;
  height_cm?: number | null;
  job_title?: string | null;
  education?: string | null;
  languages?: string[] | null;
  relationship_goal?: string | null;
  bio?: string | null;
}

// Couleurs fixes de l'écran, sombre quel que soit le thème.
const DM_BG = '#12151c';
const DM_FIELD = '#1c202a';
const DM_LINE = 'rgba(255,255,255,0.16)';
const DM_TEXT = '#ffffff';
const DM_MUTED = 'rgba(255,255,255,0.6)';
const DM_ACCENT = '#7aa2f7';

const DM_MAX = 150;
// Un « salut » d'une lettre ne lance pas une conversation : deux au minimum.
const DM_MIN = 2;

// Un premier DM ne doit pas permettre de partager des coordonnées : pas de
// chiffres (numéros de téléphone), pas de caractères spéciaux (@, handles,
// liens) et pas de noms de réseaux sociaux ou de messageries.
const FORBIDDEN_SPECIALS = /[@#$%^&*()_+=<>[\]{}/\\|~:;"`€£§°]/;
const FORBIDDEN_KEYWORDS =
  /\b(whatsapp|instagram|insta|facebook|telegram|snapchat|tiktok|gmail|e?-?mail|num[ée]ro|t[ée]l[ée]phone)\b/i;

// Les règles sont techniques, leur affichage ne doit pas l'être : chaque
// refus se dit en une phrase simple.
function dmContentError(text: string): string | null {
  if (!text) return null;
  if (/[0-9]/.test(text)) {
    return 'Évite les chiffres : garde ton numéro pour plus tard.';
  }
  if (FORBIDDEN_SPECIALS.test(text)) {
    return 'Utilise seulement des lettres et une ponctuation simple.';
  }
  if (FORBIDDEN_KEYWORDS.test(text)) {
    return "Les réseaux sociaux attendront : fais d'abord connaissance ici.";
  }
  return null;
}

// Composer le premier message vers un profil sans match.
// La tarification est décidée côté serveur ; ici on ne fait qu'afficher
// le quota gratuit restant ou le coût.
export function DirectMessageModal({
  target,
  onClose,
  onResult,
}: {
  target: Target | null;
  onClose: () => void;
  onResult: (result: DirectMessageResult, target: Target) => void;
}) {
  const { wallet, costs } = useWallet();
  // Marges de la fenêtre, lues dans le contexte du provider racine : elles
  // valent dans une Modal là où la SafeAreaView native ne les voit pas. Si
  // même elles sont nulles sur Android (anciens appareils), la hauteur de la
  // barre d'état sert de plancher, puisque la Modal passe dessous.
  const insets = useSafeAreaInsets();
  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? (StatusBar.currentHeight ?? 24) : 0,
  );
  // Clavier ouvert : le portrait et le sous-titre s'effacent, le champ prend
  // toute la hauteur libre. Ce qu'on écrit reste visible en entier, sans
  // avoir à faire défiler quoi que ce soit.
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const subs = [
      Keyboard.addListener(showEvent, () => setKeyboardOpen(true)),
      Keyboard.addListener(hideEvent, () => setKeyboardOpen(false)),
    ];
    return () => subs.forEach((s) => s.remove());
  }, []);
  const { width: winW } = useWindowDimensions();
  // Carte du carrousel : carrée, un peu moins large que l'écran pour laisser
  // deviner la suivante.
  const cardW = Math.min(Math.round(winW * 0.8), 380);
  const [slide, setSlide] = useState(0);

  const [draft, setDraft] = useState('');
  const [focused, setFocused] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const contentError = dmContentError(draft.trim());

  useEffect(() => {
    setDraft('');
    setError(null);
    setSending(false);
    setSlide(0);
  }, [target?.user_id]);

  const freeLeft = wallet
    ? Math.max(wallet.free_dm_quota - wallet.free_dms_used, 0)
    : null;

  const send = async () => {
    const content = draft.trim();
    if (content.length < DM_MIN || !target || sending || dmContentError(content)) return;
    setSending(true);
    setError(null);
    try {
      const result = await sendDirectMessage(target.user_id, content);
      onResult(result, target);
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      setError(
        msg.includes('dm_filtre')
          ? "Ce profil ne reçoit que les messages des personnes qui correspondent à ses critères."
          : msg.includes('message_contenu_interdit')
            ? 'Ton message semble contenir un numéro ou un réseau social. Reformule-le simplement.'
            : "Le message n'est pas parti. Réessaie.",
      );
      setSending(false);
    }
  };

  // Fermer range d'abord le clavier : sinon, sur Android, il reste parfois
  // affiché une fraction de seconde au-dessus de l'écran de dessous.
  const close = () => {
    if (sending) return;
    Keyboard.dismiss();
    onClose();
  };

  const photos = target?.photos ?? [];
  // Cartes d'infos après les photos : l'essentiel, puis l'intention et la
  // présentation. Une carte sans aucune valeur n'est pas montrée.
  const essentials = [
    { icon: 'location-outline' as const, value: target?.city_name ?? null },
    {
      icon: 'resize-outline' as const,
      value: target?.height_cm ? `${(target.height_cm / 100).toFixed(2).replace('.', ',')} m` : null,
    },
    {
      icon: 'person-outline' as const,
      value: target?.gender ? (target.gender === 'homme' ? 'Homme' : 'Femme') : null,
    },
    { icon: 'briefcase-outline' as const, value: target?.job_title ?? null },
    { icon: 'language-outline' as const, value: (target?.languages ?? []).join(', ') || null },
  ].filter((r) => !!r.value);
  const goal = labelFor(GOAL_OPTIONS, target?.relationship_goal ?? null);
  const slides: ({ kind: 'photo'; path: string } | { kind: 'essentials' } | { kind: 'about' })[] = [
    ...photos.map((p) => ({ kind: 'photo' as const, path: p.path })),
    ...(essentials.length ? [{ kind: 'essentials' as const }] : []),
    ...(goal || target?.bio ? [{ kind: 'about' as const }] : []),
  ];
  const shownError = contentError ?? error;

  const trimmed = draft.trim();
  const tooShort = trimmed.length < DM_MIN;
  const canSend = !tooShort && contentError === null && !sending;
  const left = DM_MAX - draft.length;

  const renderSlide = (item: (typeof slides)[number], index: number) => {
    const active = index === slide;
    if (item.kind === 'photo') {
      return (
        <View
          key={`p${index}`}
          style={[styles.slide, { width: cardW, height: cardW }, active && styles.slideActive]}
        >
          <Photo path={item.path} style={StyleSheet.absoluteFill} contentFit="cover" />
          {photos.length > 1 && (
            <View style={styles.counter}>
              <Text style={styles.counterText}>{`${index + 1}/${photos.length}`}</Text>
            </View>
          )}
        </View>
      );
    }
    return (
      <View
        key={item.kind}
        style={[
          styles.slide,
          styles.infoSlide,
          { width: cardW, height: cardW },
          active && styles.slideActive,
        ]}
      >
        {item.kind === 'essentials' ? (
          <>
            <View style={styles.infoHead}>
              <Ionicons name="person-circle" size={18} color="#5f6470" />
              <Text style={styles.infoTitle}>{"L'essentiel"}</Text>
            </View>
            {essentials.map((r, i) => (
              <View key={r.icon} style={[styles.infoRow, i > 0 && styles.infoDivider]}>
                <Ionicons name={r.icon} size={20} color="#111111" />
                <Text style={styles.infoValue} numberOfLines={2}>
                  {r.value}
                </Text>
              </View>
            ))}
          </>
        ) : (
          <>
            {!!goal && (
              <>
                <View style={styles.infoHead}>
                  <Ionicons name="search" size={18} color="#5f6470" />
                  <Text style={styles.infoTitle}>Je recherche</Text>
                </View>
                <Text style={styles.goalText}>{goal}</Text>
              </>
            )}
            {!!target?.bio && (
              <>
                <View style={[styles.infoHead, !!goal && { marginTop: 18 }]}>
                  <Ionicons name="chatbubble-ellipses" size={18} color="#5f6470" />
                  <Text style={styles.infoTitle}>À propos</Text>
                </View>
                <Text style={styles.bioText} numberOfLines={goal ? 5 : 9}>
                  {target.bio}
                </Text>
              </>
            )}
          </>
        )}
      </View>
    );
  };

  return (
    <Modal
      visible={target !== null}
      animationType="slide"
      onRequestClose={close}
      statusBarTranslucent
    >
      {/* Les marges vivent sur cette vue, pas sur le KeyboardAvoidingView :
          en mode padding, il écrase le paddingBottom qu'on lui donne. */}
      <View
        style={[
          styles.screen,
          {
            paddingTop: topInset,
            paddingBottom: insets.bottom,
            paddingLeft: insets.left,
            paddingRight: insets.right,
          },
        ]}
      >
        <StatusBar barStyle="light-content" />
        <KeyboardAvoidingView style={styles.flex}>
          {/* En-tête : la croix à gauche ; clavier ouvert, le prénom au
              centre. */}
          <View style={styles.header}>
            <Pressable
              onPress={() => {
                haptic.tap();
                close();
              }}
              hitSlop={12}
              disabled={sending}
              accessibilityRole="button"
              accessibilityLabel="Fermer"
              style={({ pressed }) => [styles.closeBtn, pressed && { opacity: 0.6 }]}
            >
              <Ionicons name="close" size={28} color={DM_TEXT} />
            </Pressable>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {keyboardOpen ? target?.display_name : ''}
            </Text>
            <View style={styles.closeSpacer} />
          </View>

          {!keyboardOpen && (
            <View style={styles.intro}>
              <Text style={styles.kicker}>Augmente tes chances de matcher</Text>
              <Text style={styles.lead}>
                {`Écris à ${target?.display_name ?? ''} sans attendre le match. Un message sincère fait toute la différence.`}
              </Text>
            </View>
          )}

          {/* Carrousel : les photos, puis les infos. La carte regardée
              porte un liseré clair. */}
          <View style={styles.carouselWrap}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              snapToInterval={cardW + 12}
              decelerationRate="fast"
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.carousel}
              onScroll={(e) => {
                const i = Math.round(e.nativeEvent.contentOffset.x / (cardW + 12));
                if (i !== slide) setSlide(Math.max(0, Math.min(i, slides.length - 1)));
              }}
              scrollEventThrottle={32}
            >
              {slides.length > 0 ? (
                slides.map(renderSlide)
              ) : (
                <View style={[styles.slide, styles.emptySlide, { width: cardW, height: cardW }]}>
                  <Ionicons name="person" size={56} color={DM_MUTED} />
                </View>
              )}
            </ScrollView>
          </View>

          <View style={styles.footer}>
            {shownError ? (
              <Text style={styles.error}>{shownError}</Text>
            ) : (
              <Text style={styles.rule}>
                {PAYMENTS_ENABLED
                  ? freeLeft !== null && freeLeft > 0
                    ? `Message offert. Encore ${freeLeft} offert${freeLeft > 1 ? 's' : ''}.`
                    : `Ce message coûte ${formatCoins(costs.dm_cost)} ${COIN_NAME_PLURAL}.`
                  : 'Pas de numéro ni de réseaux sociaux, juste des mots.'}
              </Text>
            )}

            {/* Le champ en pilule, le bouton d'envoi rond à droite. */}
            <View style={[styles.field, focused && styles.fieldFocused, shownError ? styles.fieldError : null]}>
              <TextInput
                keyboardAppearance="dark"
                style={styles.input}
                placeholder="Ton message"
                placeholderTextColor={DM_MUTED}
                value={draft}
                onChangeText={setDraft}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                multiline
                maxLength={DM_MAX}
                accessibilityLabel={`Message à ${target?.display_name ?? ''}`}
              />
              {draft.length > DM_MAX - 30 && <Text style={styles.left}>{left}</Text>}
              <Pressable
                onPress={() => {
                  haptic.impact();
                  send();
                }}
                pressRetentionOffset={KEYBOARD_PRESS_RETENTION}
                disabled={!canSend}
                accessibilityRole="button"
                accessibilityLabel="Envoyer le message"
                style={({ pressed }) => [
                  styles.sendBtn,
                  canSend && styles.sendBtnOn,
                  pressed && { transform: [{ scale: 0.94 }] },
                ]}
              >
                {sending ? (
                  <ActivityIndicator color="#111111" />
                ) : (
                  <Ionicons name="arrow-up" size={22} color={canSend ? '#111111' : DM_MUTED} />
                )}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: DM_BG },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  closeBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: DM_LINE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeSpacer: { width: 48 },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 20,
    fontWeight: '800',
    color: DM_TEXT,
  },
  intro: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4, gap: 8 },
  kicker: { fontSize: 16, fontWeight: '700', color: DM_ACCENT },
  lead: { fontSize: 20, lineHeight: 26, fontWeight: '700', color: DM_TEXT },
  carouselWrap: { flex: 1, paddingTop: 20 },
  carousel: { paddingHorizontal: 18, gap: 12, alignItems: 'flex-start' },
  slide: {
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: DM_FIELD,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  slideActive: { borderColor: 'rgba(170,190,255,0.75)' },
  emptySlide: { alignItems: 'center', justifyContent: 'center' },
  counter: {
    position: 'absolute',
    top: 12,
    right: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  counterText: { color: '#ffffff', fontSize: 13, fontWeight: '600' },
  infoSlide: { backgroundColor: '#f3f2f2', padding: 20, justifyContent: 'center' },
  infoHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  infoTitle: { fontSize: 15, fontWeight: '600', color: '#5f6470' },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 11 },
  infoDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#d9d9de' },
  infoValue: { flexShrink: 1, fontSize: 17, color: '#111111' },
  goalText: { fontSize: 21, fontWeight: '600', color: '#111111' },
  bioText: { fontSize: 16, lineHeight: 22, color: '#111111' },
  footer: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12, gap: 8 },
  rule: { fontSize: 13, color: DM_MUTED, paddingHorizontal: 8 },
  error: { fontSize: 13, color: '#ff8a80', paddingHorizontal: 8 },
  field: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    minHeight: 64,
    paddingLeft: 20,
    paddingRight: 8,
    paddingVertical: 8,
    borderRadius: 32,
    backgroundColor: DM_FIELD,
    borderWidth: 1,
    borderColor: DM_LINE,
  },
  fieldFocused: { borderColor: 'rgba(255,255,255,0.35)' },
  fieldError: { borderColor: '#ff8a80' },
  input: {
    flex: 1,
    maxHeight: 120,
    fontSize: 18,
    lineHeight: 24,
    color: DM_TEXT,
    paddingTop: 12,
    paddingBottom: 12,
  },
  left: { color: DM_MUTED, fontSize: 13, marginRight: 8, marginBottom: 16 },
  sendBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnOn: { backgroundColor: '#ffffff' },
});
