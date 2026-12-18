import { Ionicons } from '@expo/vector-icons';
import {
  AudioModule,
  RecordingPresets,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
} from 'expo-audio';
import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useHeaderHeight } from '@react-navigation/elements';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useRouter } from '@/hooks/useRouter';
import { useVideoPlayer, VideoView } from 'expo-video';
import React, { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  FlatList,
  Keyboard,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Reanimated, {
  FadeInDown,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { KeyboardAvoidingView, KEYBOARD_PRESS_RETENTION } from '@/components/keyboard';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  blockUser,
  chatMediaUrl,
  deleteMessage,
  editMessage,
  getMatchState,
  getMatchPeerId,
  getMessages,
  MESSAGES_PAGE,
  getPresence,
  getProfileView,
  getReactions,
  markMessagesRead,
  reactToMessage,
  removeReaction,
  reportUser,
  sendAudioMessage,
  sendMediaMessage,
  sendMessage,
  unmatch,
  voiceDurationOf,
} from '@/services/api';
import { formatCallDuration, parseCallTrace, startCall } from '@/services/calls';
import { IS_EXPO_GO } from '@/utils/expoGo';
import { PhotoViewer } from '@/components/PhotoViewer';
import { showToast } from '@/components/TopToast';
import { ProfileDetailModal } from '@/components/ProfileDetailModal';
import { ReportModal } from '@/components/ReportModal';
import { Centered, VerifiedBadge } from '@/components/ui';
import { useAuth } from '@/providers/auth';
import { claimAudioFocus, releaseAudioFocus } from '@/utils/audioSession';
import { cacheGet, cacheSet } from '@/utils/cache';
import { setActiveChatMatchId } from '@/services/notifications';
import { haptic } from '@/utils/haptics';
import { prefetchVoice, voicePlayUri } from '@/utils/voiceCache';
import { realtimeChannel, supabase } from '@/services/supabase';
import { colors, isDark, keyboardAppearance, spacing } from '@/theme';
import {
  activeLabel,
  timeAgo,
  type MatchSummary,
  type Message,
  type Reaction,
  type ViewableProfile,
} from '@/types';
import { afterInteractions } from '@/utils/afterInteractions';
import { styles } from './Chat.styles';
import { safeBack } from '@/utils/safeBack';
import { Photo } from '@/components/Photo';
import { ActionSheet, type SheetAction } from '@/components/ActionSheet';
import { toggleFavorite, useFavoriteIds } from '@/utils/favoritesStore';

const REACTION_EMOJIS = ['❤️', '😂', '😍', '😮', '😢', '👍'];
// Palette du bouton emoji du champ de saisie.
const COMPOSER_EMOJIS = [
  '😀', '😂', '🤣', '😊', '😍', '🥰', '😘', '😉', '😎', '🤩', '😜', '🤗',
  '🙈', '😇', '🥺', '😢', '😭', '😅', '😏', '😳', '🤔', '😴', '😡', '🤭',
  '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '💕', '💖', '💯', '🔥', '✨',
  '🎉', '🌹', '💐', '👍', '👌', '👏', '🙏', '💪', '🤝', '👋', '😋', '🍾',
];

function formatSeconds(s: number): string {
  if (!Number.isFinite(s) || s < 0) return '0:00';
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${m}:${String(r).padStart(2, '0')}`;
}

// Heure courte « 14:05 » affichée dans la bulle.
function formatTime(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

const DAYS = ['Dim.', 'Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.'];
function sameDay(a: string, b: string): boolean {
  return new Date(a).toDateString() === new Date(b).toDateString();
}

// ---------------------------------------------------------------------------
// Une seule lecture à la fois
//
// Notes vocales et vidéos s'inscrivent ici quand elles démarrent. Lancer une
// lecture arrête celle qui jouait : deux voix ne se superposent jamais.
// Démarrer un enregistrement coupe aussi tout ce qui joue.
// ---------------------------------------------------------------------------
type PlaybackOwner = object;
let nowPlaying: { owner: PlaybackOwner; stop: () => void } | null = null;

function claimPlayback(owner: PlaybackOwner, stop: () => void) {
  if (nowPlaying && nowPlaying.owner !== owner) {
    try {
      nowPlaying.stop();
    } catch {
      // lecteur déjà libéré : rien à arrêter
    }
  }
  nowPlaying = { owner, stop };
}

function releasePlayback(owner: PlaybackOwner) {
  if (nowPlaying?.owner === owner) nowPlaying = null;
}

function stopAllPlayback() {
  const current = nowPlaying;
  nowPlaying = null;
  try {
    current?.stop();
  } catch {
    // déjà arrêté
  }
}

// Onde de la note vocale : des barres de hauteur fixe tirées du chemin du
// fichier, pour que chaque note ait sa silhouette et la garde d'un rendu à
// l'autre. La partie écoutée se remplit au fil de la lecture.
const WAVE_BARS = 24;
function waveFor(path: string): number[] {
  let h = 2166136261;
  for (let i = 0; i < path.length; i++) {
    h ^= path.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const bars: number[] = [];
  for (let i = 0; i < WAVE_BARS; i++) {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    bars.push(0.25 + ((h >>> 0) % 1000) / 1333);
  }
  return bars;
}

// Bulle de note vocale : lecture/pause, onde qui se remplit, durée.
// Notes vocales légères : mono, 22 kHz, 32 kbit/s en AAC. La voix reste
// claire, et une minute pèse environ 240 Ko, contre 1 Mo avec le préréglage
// « haute qualité » (stéréo 44 kHz, 128 kbit/s) utilisé avant. Même format
// .m4a qu'avant : les anciennes notes se lisent comme les nouvelles.
// Bord le plus long d'une photo envoyée dans une conversation.
const CHAT_IMAGE_EDGE = 1280;

// Durée maximale d'une note vocale, comme sur Instagram.
const MAX_VOICE_SECS = 60;

const VOICE_PRESET = {
  ...RecordingPresets.HIGH_QUALITY,
  sampleRate: 22050,
  numberOfChannels: 1,
  bitRate: 32000,
};

function VoiceBubble({
  path,
  mine,
  onLongPress,
}: {
  path: string;
  mine: boolean;
  onLongPress?: () => void;
}) {
  // Lecteur vide au départ (pas un décodeur par bulle), mais le FICHIER se
  // télécharge en tâche de fond dès l'affichage (utils/voiceCache) : l'appui
  // sur « lire » joue alors le fichier local, sans attendre le réseau.
  const player = useAudioPlayer(null);
  const status = useAudioPlayerStatus(player);
  const loaded = useRef(false);
  const knownSecs = voiceDurationOf(path);
  const [owner] = useState<PlaybackOwner>(() => ({}));
  const [bars] = useState(() => waveFor(path));
  useEffect(() => {
    prefetchVoice(path);
  }, [path]);
  // Bulle envoyée gris soutenu, bulle reçue gris clair : le texte est
  // sombre sur les deux, l'onde aussi.
  const fg = colors.text;
  const dim = mine ? (isDark ? 'rgba(255,255,255,0.35)' : 'rgba(36,38,42,0.28)') : 'rgba(101,106,120,0.45)';

  // La note vocale met la musique de la personne en pause le temps de
  // jouer, puis la lui rend : focus pris avant play(), rendu dès que la
  // lecture s'arrête (fin, pause, interruption système, démontage).
  const holdsFocus = useRef(false);
  useEffect(() => {
    if (!status.playing) {
      releasePlayback(owner);
      if (holdsFocus.current) {
        holdsFocus.current = false;
        releaseAudioFocus();
      }
    }
  }, [status.playing, owner]);
  useEffect(
    () => () => {
      releasePlayback(owner);
      if (holdsFocus.current) {
        holdsFocus.current = false;
        releaseAudioFocus();
      }
    },
    [owner],
  );

  // Charge la note dans le lecteur : le fichier local s'il est déjà
  // téléchargé, sinon le serveur. Appelé dès que le doigt touche la bulle,
  // pour gagner le temps de l'appui.
  const load = () => {
    if (loaded.current) return;
    loaded.current = true;
    player.replace({ uri: voicePlayUri(path) });
  };

  const toggle = async () => {
    haptic.tap();
    if (status.playing) {
      player.pause();
      return;
    }
    // Arrête la note ou la vidéo qui jouait avant de lancer celle-ci.
    claimPlayback(owner, () => player.pause());
    load();
    // didJustFinish ne dure qu'un instant : on se fie à la position réelle.
    // Une note lue jusqu'au bout reste calée à la fin, play() n'y jouerait
    // rien, il faut revenir au début pour pouvoir la réécouter.
    const dur = player.duration || status.duration;
    const atEnd = status.didJustFinish || (dur > 0 && player.currentTime >= dur - 0.25);
    if (atEnd) await player.seekTo(0);
    if (!holdsFocus.current) {
      holdsFocus.current = true;
      await claimAudioFocus();
    }
    player.play();
  };

  const progress =
    status.duration > 0 ? Math.min(1, Math.max(0, status.currentTime / status.duration)) : 0;
  const shownSecs =
    status.playing || status.currentTime > 0
      ? status.currentTime
      : status.duration > 0
        ? status.duration
        : (knownSecs ?? 0);

  return (
    <Pressable
      style={styles.voiceRow}
      onPressIn={() => {
        if (!status.playing) load();
      }}
      onPress={toggle}
      onLongPress={onLongPress}
      delayLongPress={280}
      accessibilityRole="button"
      accessibilityLabel={
        status.playing ? 'Mettre la note vocale en pause' : 'Écouter la note vocale'
      }
    >
      <View style={[styles.voicePlay, mine ? styles.voicePlayMine : styles.voicePlayTheirs]}>
        <Ionicons
          name={status.playing ? 'pause' : 'play'}
          size={16}
          color={mine ? colors.text : colors.textOnAccent}
          style={!status.playing && { marginLeft: 2 }}
        />
      </View>
      <View style={styles.wave}>
        {bars.map((h, i) => (
          <View
            key={i}
            style={[
              styles.waveBar,
              {
                height: 4 + h * 20,
                backgroundColor: i / WAVE_BARS < progress ? fg : dim,
              },
            ]}
          />
        ))}
      </View>
      <Text style={[styles.voiceText, { color: fg }]}>{formatSeconds(shownSecs)}</Text>
    </Pressable>
  );
}

// Menu de l'appui long, positionné sur la bulle (voir MessageRow). Sans
// mesure disponible, il se replie au centre de l'écran.
const MENU_GAP = 8;
const EMOJI_BAR_H = 52;
const ACTION_H = 48;

function MessageActionMenu({
  visible,
  rect,
  mine,
  canReact,
  canCopy,
  canEdit,
  canDelete,
  onReact,
  onCopy,
  onEdit,
  onDelete,
  onClose,
}: {
  visible: boolean;
  rect: BubbleRect | null;
  mine: boolean;
  canReact: boolean;
  canCopy: boolean;
  canEdit: boolean;
  canDelete: boolean;
  onReact: (emoji: string) => void;
  onCopy: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const { width: screenW, height: screenH } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const top0 = insets.top + MENU_GAP;
  const bottom0 = screenH - insets.bottom - MENU_GAP;

  const r = rect ?? {
    x: screenW / 2 - 100,
    y: screenH / 2 - 20,
    width: 200,
    height: 40,
  };
  // Actions sous la bulle, une par ligne : Copier, Modifier, Supprimer.
  const actions: {
    key: string;
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
    danger?: boolean;
    onPress: () => void;
  }[] = [];
  if (canCopy) actions.push({ key: 'copy', label: 'Copier', icon: 'copy-outline', onPress: onCopy });
  if (canEdit) {
    actions.push({ key: 'edit', label: 'Modifier', icon: 'create-outline', onPress: onEdit });
  }
  if (canDelete) {
    actions.push({
      key: 'delete',
      label: 'Supprimer',
      icon: 'trash-outline',
      danger: true,
      onPress: onDelete,
    });
  }
  const actionH = actions.length * ACTION_H;
  const emojiH = canReact ? EMOJI_BAR_H : 0;
  // Réactions au-dessus de la bulle s'il y a la place, sinon en dessous.
  const emojiAbove = r.y - MENU_GAP - emojiH >= top0;
  let emojiTop = emojiAbove ? r.y - MENU_GAP - emojiH : r.y + r.height + MENU_GAP;
  let actionTop =
    emojiAbove || !canReact ? r.y + r.height + MENU_GAP : emojiTop + emojiH + MENU_GAP;
  // Bulle collée en bas : les actions passent au-dessus.
  if (actionH && actionTop + actionH > bottom0) {
    const above = canReact && emojiAbove ? emojiTop : r.y;
    actionTop = Math.max(top0, above - MENU_GAP - actionH);
  }
  // Bulle très haute qui déborde : la barre reste dans l'écran.
  emojiTop = Math.min(Math.max(emojiTop, top0), bottom0 - emojiH);

  // Aligné sur le côté du message : à droite pour les miens, à gauche sinon.
  const side = mine
    ? { right: Math.max(spacing.md, screenW - (r.x + r.width)) }
    : { left: Math.max(spacing.md, r.x) };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <Pressable style={styles.menuVeil} onPress={onClose} accessibilityLabel="Fermer le menu">
        {canReact && (
          <View style={[styles.menuEmojiBar, { top: emojiTop }, side]}>
            {REACTION_EMOJIS.map((emoji) => (
              <Pressable
                key={emoji}
                style={({ pressed }) => [
                  styles.menuEmojiBtn,
                  pressed && { transform: [{ scale: 1.2 }] },
                ]}
                onPress={() => onReact(emoji)}
                accessibilityLabel={'Réagir avec ' + emoji}
              >
                <Text style={styles.emojiText}>{emoji}</Text>
              </Pressable>
            ))}
          </View>
        )}
        {actions.length > 0 && (
          <View style={[styles.menuActions, { top: actionTop }, side]}>
            {actions.map((a, i) => (
              <Pressable
                key={a.key}
                style={({ pressed }) => [
                  styles.menuActionRow,
                  i > 0 && styles.menuActionDivider,
                  pressed && { backgroundColor: colors.surface },
                ]}
                onPress={a.onPress}
                accessibilityRole="button"
              >
                <Ionicons
                  name={a.icon}
                  size={18}
                  color={a.danger ? colors.danger : colors.text}
                />
                <Text style={a.danger ? styles.actionRowTextDanger : styles.actionRowText}>
                  {a.label}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
      </Pressable>
    </Modal>
  );
}

// Bulle vidéo, en deux temps pour économiser les données : d'abord une
// vignette avec un bouton lecture, rien n'est téléchargé. Le lecteur n'est
// créé qu'au toucher, et la vidéo démarre aussitôt. Avant, chaque vidéo
// d'une conversation commençait à se charger dès qu'elle apparaissait.
// Bulle « écrit… » façon iMessage : trois points qui montent et s'éclairent
// l'un après l'autre, dans une bulle reçue. Animation native (useNativeDriver),
// elle tourne même si le JS est occupé.
function TypingDot({ delay }: { delay: number }) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(v, {
          toValue: 1,
          duration: 300,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(v, {
          toValue: 0,
          duration: 300,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.delay(600 - delay),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v, delay]);
  return (
    <Animated.View
      style={[
        styles.typingDot,
        {
          opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }),
          transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) }],
        },
      ]}
    />
  );
}

function TypingBubble() {
  const [fade] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.spring(fade, { toValue: 1, useNativeDriver: true, friction: 7, tension: 90 }).start();
  }, [fade]);
  return (
    <Animated.View
      style={[
        styles.msgLine,
        styles.msgLineTheirs,
        styles.typingRow,
        {
          opacity: fade,
          transform: [{ scale: fade.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }],
        },
      ]}
      accessibilityLabel="En train d'écrire"
      accessibilityLiveRegion="polite"
    >
      <View style={[styles.bubble, styles.bubbleTheirs, styles.typingBubble]}>
        <TypingDot delay={0} />
        <TypingDot delay={150} />
        <TypingDot delay={300} />
      </View>
    </Animated.View>
  );
}

function LazyVideoBubble({ path }: { path: string }) {
  const [started, setStarted] = useState(false);
  if (started) return <VideoBubble path={path} />;
  return (
    <Pressable
      style={[styles.mediaBubble, styles.videoPoster]}
      onPress={() => {
        haptic.tap();
        setStarted(true);
      }}
      accessibilityRole="button"
      accessibilityLabel="Lire la vidéo"
    >
      <View style={styles.videoPosterPlay}>
        <Ionicons name="play" size={26} color="#ffffff" style={{ marginLeft: 3 }} />
      </View>
      <Text style={styles.videoPosterText}>Vidéo</Text>
    </Pressable>
  );
}

// Lecteur inline avec contrôles natifs, monté au toucher (LazyVideoBubble).
function VideoBubble({ path }: { path: string }) {
  const player = useVideoPlayer(chatMediaUrl(path), (p) => {
    // Ne coupe la musique que pendant qu'elle joue avec le son (le défaut
    // natif iOS, doNotMix, la couperait même à l'arrêt).
    p.audioMixingMode = 'auto';
    p.play();
  });
  const [owner] = useState<PlaybackOwner>(() => ({}));
  // expo-video prend le focus quand la vidéo joue mais ne le rend jamais :
  // on le rend nous-mêmes à l'arrêt pour que la musique reprenne.
  const holdsFocus = useRef(false);
  useEffect(() => {
    const sub = player.addListener('playingChange', ({ isPlaying }) => {
      if (isPlaying) {
        // Une vidéo qui démarre coupe la note vocale en cours, et inversement.
        claimPlayback(owner, () => player.pause());
        if (!holdsFocus.current) {
          holdsFocus.current = true;
          claimAudioFocus();
        }
      } else {
        releasePlayback(owner);
        if (holdsFocus.current) {
          holdsFocus.current = false;
          releaseAudioFocus();
        }
      }
    });
    return () => {
      sub.remove();
      releasePlayback(owner);
      if (holdsFocus.current) {
        holdsFocus.current = false;
        releaseAudioFocus();
      }
    };
  }, [player, owner]);
  return <VideoView player={player} style={styles.mediaBubble} nativeControls contentFit="cover" />;
}

// Rectangle d'une bulle à l'écran (coordonnées de la fenêtre).
type BubbleRect = { x: number; y: number; width: number; height: number };

// Repli stable pour la mémoïsation : une nouvelle [] à chaque rendu
// casserait React.memo sur toutes les bulles sans réaction.
const EMPTY_REACTIONS: Reaction[] = [];

// Un message fait d'emojis seuls (jusqu'à 6) s'affiche en grand, sans bulle.
let EMOJI_ONLY: RegExp | null = null;
try {
  EMOJI_ONLY = new RegExp(
    '^(?:\\p{Extended_Pictographic}|\\p{Emoji_Modifier}|\\u200d|\\ufe0f|\\s)+$',
    'u',
  );
} catch {
  EMOJI_ONLY = null;
}
function isEmojiOnly(text: string | null): boolean {
  if (!text || !EMOJI_ONLY) return false;
  const t = text.trim();
  if (!t || /[0-9#*]/.test(t) || !EMOJI_ONLY.test(t)) return false;
  return Array.from(t.replace(/[\s‍️]/g, '')).length <= 6;
}

// Repère horaire centré : l'heure seule aujourd'hui, le jour et l'heure dans
// la semaine, la date au-delà. Ex. « MAR. 12:08 ».
const MONTHS_SHORT = [
  'JANV.',
  'FÉVR.',
  'MARS',
  'AVR.',
  'MAI',
  'JUIN',
  'JUIL.',
  'AOÛT',
  'SEPT.',
  'OCT.',
  'NOV.',
  'DÉC.',
];
const TIME_GAP_MS = 60 * 60 * 1000;
const GROUP_GAP_MS = 10 * 60 * 1000;
function formatStamp(iso: string): string {
  const d = new Date(iso);
  const time = formatTime(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return time;
  const days = (now.getTime() - d.getTime()) / 86400000;
  if (days < 7) return `${DAYS[d.getDay()].toUpperCase()} ${time}`;
  const date = `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
  return d.getFullYear() === now.getFullYear()
    ? `${date} ${time}`
    : `${date} ${d.getFullYear()} ${time}`;
}

// Position d'un message dans sa grappe : les coins intérieurs se resserrent
// pour que les bulles d'une même personne se lisent comme un seul bloc.
type GroupPos = 'single' | 'first' | 'middle' | 'last';

function cornerStyle(mine: boolean, pos: GroupPos) {
  const big = 20;
  const small = 5;
  const topInner = pos === 'middle' || pos === 'last' ? small : big;
  const bottomInner = pos === 'first' || pos === 'middle' ? small : big;
  return mine
    ? {
        borderTopLeftRadius: big,
        borderBottomLeftRadius: big,
        borderTopRightRadius: topInner,
        borderBottomRightRadius: bottomInner,
      }
    : {
        borderTopRightRadius: big,
        borderBottomRightRadius: big,
        borderTopLeftRadius: topInner,
        borderBottomLeftRadius: bottomInner,
      };
}

// Texte court d'un message cité : son texte, ou la nature du média.
function quotePreview(m: Message): string {
  if (m.deleted_at) return 'Message supprimé';
  if (m.kind === 'audio') return 'Note vocale';
  if (m.kind === 'image') return 'Photo';
  if (m.kind === 'video') return 'Vidéo';
  return m.content.replace(/\s+/g, ' ').trim();
}

// Distance de balayage qui déclenche la réponse, comme WhatsApp ou Instagram.
const REPLY_TRIGGER = 56;
const REPLY_MAX = 80;

// Balayer une bulle vers la droite pour y répondre. Le geste ne s'active
// qu'à l'horizontale (un défilement vertical de la liste n'est jamais pris
// pour une réponse), la bulle suit le doigt avec une petite flèche, et au-
// delà du seuil la réponse est armée avec une vibration, au relâcher.
function SwipeToReply({ onReply, children }: { onReply: () => void; children: React.ReactNode }) {
  const tx = useSharedValue(0);
  const armed = useSharedValue(false);
  const buzz = () => haptic.impact();
  const pan = Gesture.Pan()
    .activeOffsetX(14)
    .failOffsetX(-14)
    .failOffsetY([-12, 12])
    .onUpdate((e) => {
      const x = Math.max(0, Math.min(REPLY_MAX, e.translationX * 0.6));
      tx.set(x);
      if (!armed.value && x >= REPLY_TRIGGER) {
        armed.set(true);
        runOnJS(buzz)();
      } else if (armed.value && x < REPLY_TRIGGER) {
        armed.set(false);
      }
    })
    .onEnd(() => {
      if (armed.value) runOnJS(onReply)();
    })
    .onFinalize(() => {
      armed.set(false);
      tx.set(withSpring(0, { damping: 20, stiffness: 260 }));
    });

  const rowStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }],
  }));
  const iconStyle = useAnimatedStyle(() => ({
    opacity: interpolate(tx.value, [12, REPLY_TRIGGER], [0, 1], 'clamp'),
    transform: [{ scale: interpolate(tx.value, [12, REPLY_TRIGGER], [0.6, 1], 'clamp') }],
  }));

  return (
    <GestureDetector gesture={pan}>
      <Reanimated.View>
        <Reanimated.View style={[styles.swipeReplyIcon, iconStyle]} pointerEvents="none">
          <View style={styles.swipeReplyCircle}>
            <Ionicons name="arrow-undo" size={16} color={colors.textMuted} />
          </View>
        </Reanimated.View>
        <Reanimated.View style={rowStyle}>{children}</Reanimated.View>
      </Reanimated.View>
    </GestureDetector>
  );
}

// Trace d'un appel dans le fil (message kind 'call', posé par le serveur à la
// fin de l'appel). Lue du point de vue de chacun : l'appelant voit « Pas de
// réponse », l'appelé « Appel manqué », en rouge.
function CallTraceBody({ trace, mine }: { trace: NonNullable<ReturnType<typeof parseCallTrace>>; mine: boolean }) {
  const title = trace.video ? 'Appel vidéo' : 'Appel audio';
  const missedForMe = !mine && trace.status === 'missed';
  const subtitle =
    trace.status === 'ended'
      ? formatCallDuration(trace.seconds)
      : trace.status === 'declined'
        ? mine
          ? 'Refusé'
          : 'Tu as refusé'
        : mine
          ? 'Pas de réponse'
          : 'Touche pour rappeler';
  const icon = trace.video ? 'videocam' : 'call';
  return (
    <View style={styles.callTrace}>
      <View style={[styles.callTraceIcon, missedForMe && styles.callTraceIconMissed]}>
        <Ionicons
          name={icon}
          size={18}
          color={missedForMe ? colors.danger : colors.text}
        />
      </View>
      <View>
        <Text style={[styles.callTraceTitle, mine && styles.bubbleTextMine, missedForMe && { color: colors.danger }]}>
          {missedForMe ? `${title} manqué` : title}
        </Text>
        <Text style={[styles.callTraceSub, mine && styles.callTraceSubMine]}>{subtitle}</Text>
      </View>
    </View>
  );
}

// Un message et ses satellites : repère horaire, avatar, réactions, état.
// Mémoïsée : la frappe dans le composeur ou l'arrivée d'un message ne
// re-rend plus tout l'historique, seulement les lignes qui changent.
const MessageRow = React.memo(function MessageRow({
  item,
  mine,
  stamp,
  pos,
  msgReactions,
  status,
  otherName,
  onLongPress,
  onOpenImage,
  replied,
  repliedMine,
  onReply,
  onOpenQuote,
  onReport,
  onCallBack,
}: {
  item: Message;
  // Message reçu qui contient un numéro, un lien ou un réseau social : le
  // lien discret « Signaler » s'affiche dessous (arnaques, sollicitations).
  onReport?: () => void;
  mine: boolean;
  // Message cité par celui-ci (déjà chargé), et s'il est de moi.
  replied: Message | null;
  repliedMine: boolean;
  onReply: (m: Message) => void;
  onOpenQuote: (id: number) => void;
  // Repère horaire à afficher au-dessus, ou null.
  stamp: string | null;
  pos: GroupPos;
  msgReactions: Reaction[];
  // État sous mon dernier message : envoi, envoyé, ou vu.
  status: 'pending' | 'sent' | 'seen' | null;
  otherName?: string;
  onLongPress: (m: Message, rect: BubbleRect | null) => void;
  onOpenImage: (url: string) => void;
  // Trace d'appel touchée : rappeler (audio ou vidéo), si l'appel est possible.
  onCallBack?: (video: boolean) => void;
}) {
  // Toucher une bulle montre son heure exacte, comme dans les messageries.
  const [showTime, setShowTime] = useState(false);
  // Position de la bulle à l'écran, mesurée à l'appui long : le menu de
  // réactions s'ouvre collé à elle, pas en bas de l'écran.
  const bubbleRef = useRef<ComponentRef<typeof View>>(null);
  const deleted = !!item.deleted_at;
  const callTrace = !deleted && item.kind === 'call' ? parseCallTrace(item.media_path) : null;
  const longPress = () => {
    // Un message supprimé n'a plus rien à copier, modifier ni réagir. Une
    // trace d'appel non plus : elle n'est pas un message qu'on a écrit.
    if (deleted || callTrace) return;
    const node = bubbleRef.current;
    if (!node) {
      onLongPress(item, null);
      return;
    }
    node.measureInWindow((x, y, width, height) => {
      onLongPress(item, width > 0 ? { x, y, width, height } : null);
    });
  };
  const isMedia =
    !deleted && item.media_path && (item.kind === 'image' || item.kind === 'video');
  const bigEmoji = !deleted && item.kind === 'text' && isEmojiOnly(item.content);
  const grouped = pos === 'middle' || pos === 'last';

  const who = otherName ?? 'Ton match';
  const quote = item.reply_to_id ? (
    <>
      <Text style={[styles.replyLabel, { alignSelf: mine ? 'flex-end' : 'flex-start' }]}>
        {mine
          ? repliedMine
            ? 'Tu as répondu à ton message'
            : `Tu as répondu à ${who}`
          : repliedMine
            ? `${who} t’a répondu`
            : `${who} a répondu à son message`}
      </Text>
      <Pressable
        onPress={() => replied && onOpenQuote(replied.id)}
        style={[styles.quoteBubble, { alignSelf: mine ? 'flex-end' : 'flex-start' }]}
        accessibilityRole="button"
        accessibilityLabel="Voir le message cité"
      >
        <Text style={styles.quoteBubbleText} numberOfLines={2}>
          {replied ? quotePreview(replied) : 'Message indisponible'}
        </Text>
      </Pressable>
    </>
  ) : null;

  const body = deleted ? (
    // Trace d'un message retiré par son auteur : on sait qu'il y a eu un
    // message, sans en voir le contenu.
    <View style={styles.deletedRow}>
      <Ionicons name="ban-outline" size={15} color={colors.textMuted} />
      <Text style={styles.deletedText}>
        {mine ? 'Tu as supprimé ce message' : 'Message supprimé'}
      </Text>
    </View>
  ) : item.kind === 'audio' && item.media_path ? (
      <VoiceBubble path={item.media_path} mine={mine} onLongPress={longPress} />
    ) : item.kind === 'image' && item.media_path ? (
      <Pressable
        onPress={() => onOpenImage(chatMediaUrl(item.media_path!))}
        onLongPress={longPress}
        delayLongPress={280}
      >
        <Image
          source={{ uri: chatMediaUrl(item.media_path) }}
          style={styles.mediaBubble}
          contentFit="cover"
          transition={150}
        />
      </Pressable>
    ) : item.kind === 'video' && item.media_path ? (
      <LazyVideoBubble path={item.media_path} />
    ) : callTrace ? (
      <CallTraceBody trace={callTrace} mine={mine} />
    ) : bigEmoji ? (
      <Text style={styles.bigEmoji}>{item.content}</Text>
    ) : (
      <Text style={[styles.bubbleText, mine && styles.bubbleTextMine]}>{item.content}</Text>
    );

  return (
    <View style={grouped ? styles.rowGrouped : styles.rowNewGroup}>
      {!!stamp && <Text style={styles.stamp}>{stamp}</Text>}
      <SwipeToReply onReply={() => !deleted && !callTrace && onReply(item)}>
        <View style={[styles.msgLine, mine ? styles.msgLineMine : styles.msgLineTheirs]}>
          <View style={mine ? styles.msgColMine : styles.msgColTheirs}>
            {quote}
            <Pressable
              ref={bubbleRef}
              // Un balayage pour répondre ne doit pas faire clignoter la
              // bulle : l'effet d'appui n'arrive qu'après un court instant.
              unstable_pressDelay={120}
              onPress={() =>
                callTrace && onCallBack ? onCallBack(callTrace.video) : setShowTime((v) => !v)
              }
              accessibilityHint={callTrace && onCallBack ? 'Touche pour rappeler' : undefined}
              onLongPress={longPress}
              delayLongPress={280}
              style={({ pressed }) => [
                bigEmoji
                  ? styles.emojiBubble
                  : [
                      styles.bubble,
                      mine ? styles.bubbleMine : styles.bubbleTheirs,
                      cornerStyle(mine, pos),
                      isMedia && styles.bubbleMedia,
                      item.pending && styles.bubblePending,
                      deleted && styles.bubbleDeleted,
                    ],
                pressed && { opacity: 0.85 },
              ]}
            >
              {body}
            </Pressable>
            {msgReactions.length > 0 && (
              <View
                style={[styles.reactionsPill, mine ? styles.reactionsMine : styles.reactionsTheirs]}
              >
                {[...new Set(msgReactions.map((r) => r.emoji))].map((emoji) => {
                  const count = msgReactions.filter((r) => r.emoji === emoji).length;
                  return (
                    <Text key={emoji} style={styles.reactionText}>
                      {emoji}
                      {count > 1 ? ` ${count}` : ''}
                    </Text>
                  );
                })}
              </View>
            )}
            {!!item.edited_at && !deleted && (
              <Text style={[styles.editedText, mine && styles.editedTextMine]}>Modifié</Text>
            )}
            {showTime && <Text style={styles.tapTime}>{formatStamp(item.created_at)}</Text>}
          </View>
        </View>
      </SwipeToReply>
      {/* Sous mon dernier message : la photo de l'autre quand c'est lu,
          sinon depuis quand c'est parti. */}
      {onReport && (
        <Pressable
          onPress={onReport}
          hitSlop={8}
          style={styles.reportLink}
          accessibilityRole="button"
          accessibilityLabel="Signaler ce message"
        >
          <Ionicons name="flag" size={14} color={colors.textMuted} />
          <Text style={styles.reportLinkText}>Signaler</Text>
        </Pressable>
      )}
      {status === 'seen' ? (
        <View style={styles.seenRow}>
          <Ionicons name="checkmark-done" size={16} color={colors.text} />
          <Text style={styles.seenText}>Vu</Text>
        </View>
      ) : status ? (
        <Text style={styles.statusText}>
          {status === 'pending' ? 'Envoi…' : `Envoyé ${timeAgo(item.created_at)}`}
        </Text>
      ) : null}
    </View>
  );
});

// Pastille rouge qui pulse pendant l'enregistrement, doublée d'une onde qui
// s'évase : le rythme dit « micro ouvert » sans chiffre ni spinner.
function RecordingDot() {
  const [pulse] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 700,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 700,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <View style={styles.recordingDotWrap}>
      <Animated.View
        style={[
          styles.recordingDotHalo,
          {
            opacity: pulse.interpolate({
              inputRange: [0, 1],
              outputRange: [0.35, 0],
            }),
            transform: [
              {
                scale: pulse.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.8, 1.8],
                }),
              },
            ],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.recordingDot,
          {
            opacity: pulse.interpolate({
              inputRange: [0, 1],
              outputRange: [1, 0.55],
            }),
          },
        ]}
      />
    </View>
  );
}

// Barre de saisie isolée avec son propre état de brouillon : taper une
// lettre ne re-rend que cette barre, jamais la liste des bulles.
//
// Gabarit des messageries : « + » pour joindre une photo ou une vidéo, champ
// arrondi avec le micro à l'intérieur, et à droite l'envoi quand il y a du
// texte, sinon un coeur envoyé d'un seul geste.
const ChatComposer = React.memo(function ChatComposer({
  sendingMedia,
  onSendText,
  onPickMedia,
  onStartRecording,
  replyTo,
  replyName,
  onCancelReply,
  editing,
  onSubmitEdit,
  onCancelEdit,
  onTyping,
}: {
  // Prévient l'autre que je tape (true) ou que j'ai arrêté (false).
  onTyping: (typing: boolean) => void;
  // Message en cours de modification : son texte remplit le champ, l'envoi
  // remplace le message au lieu d'en créer un nouveau.
  editing: Message | null;
  onSubmitEdit: (content: string) => Promise<boolean>;
  onCancelEdit: () => void;
  // Message auquel on répond (balayage), affiché au-dessus du champ.
  replyTo: Message | null;
  replyName: string;
  onCancelReply: () => void;
  sendingMedia: boolean;
  onSendText: (content: string) => Promise<boolean>;
  onPickMedia: () => void;
  onStartRecording: () => void;
}) {
  const [draft, setDraft] = useState('');
  // Palette d'emojis ouverte par le bouton sourire du champ de saisie.
  const [emojiOpen, setEmojiOpen] = useState(false);
  const hasText = !!draft.trim();
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);

  // « Je tape » : un signal toutes les 2,5 s au plus pendant la frappe,
  // « j'arrête » après 3,5 s sans frappe, champ vidé ou message envoyé.
  // Corriger un message déjà envoyé ne compte pas comme écrire.
  const typingSentAt = useRef(0);
  const typingStop = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopTyping = useCallback(() => {
    if (typingStop.current) clearTimeout(typingStop.current);
    typingStop.current = null;
    if (typingSentAt.current) {
      typingSentAt.current = 0;
      onTyping(false);
    }
  }, [onTyping]);
  const noteTyping = useCallback(
    (text: string) => {
      if (editing) return;
      if (!text.trim()) {
        stopTyping();
        return;
      }
      const now = Date.now();
      if (now - typingSentAt.current > 2500) {
        typingSentAt.current = now;
        onTyping(true);
      }
      if (typingStop.current) clearTimeout(typingStop.current);
      typingStop.current = setTimeout(stopTyping, 3500);
    },
    [editing, onTyping, stopTyping],
  );
  // Quitter la conversation en pleine frappe : l'autre ne reste pas sur
  // « écrit… ».
  useEffect(() => stopTyping, [stopTyping]);
  const onChangeDraft = (text: string) => {
    setDraft(text);
    noteTyping(text);
  };
  const insertEmoji = (e: string) => {
    haptic.select();
    if (draft.length + e.length > 2000) return;
    onChangeDraft(draft + e);
  };
  // Balayer une bulle ouvre le clavier, prêt à répondre.
  useEffect(() => {
    if (replyTo) inputRef.current?.focus();
  }, [replyTo]);
  // Modifier : le texte d'origine arrive dans le champ, prêt à corriger.
  // Fin de la modification (validée ou annulée) : le champ se vide.
  const editingId = editing?.id ?? null;
  const editingText = editing?.content ?? '';
  const [editSeen, setEditSeen] = useState<number | null>(null);
  if (editingId !== editSeen) {
    setEditSeen(editingId);
    setDraft(editingId === null ? '' : editingText);
  }
  useEffect(() => {
    if (editingId !== null) inputRef.current?.focus();
  }, [editingId]);
  // Verrou anti double envoi : deux appuis rapprochés (ou un appui qui
  // rebondit) n'envoient jamais deux fois le même message. Il ne bloque PAS
  // le message suivant : comme sur Instagram, on peut écrire et envoyer
  // pendant que le précédent part encore (envoi optimiste).
  const lastSend = useRef({ text: '', at: 0 });
  const tooSoon = (text: string) => {
    const now = Date.now();
    // Même texte renvoyé dans les 3 secondes : c'est un double appui, pas un
    // deuxième message. Le coeur garde un délai court pour pouvoir en
    // envoyer plusieurs à la suite.
    const window = text === '❤️' ? 600 : 3000;
    if (lastSend.current.text === text && now - lastSend.current.at < window) return true;
    lastSend.current = { text, at: now };
    return false;
  };

  const submit = async () => {
    const content = draft.trim();
    if (editing) {
      if (!content) return;
      haptic.impact();
      inputRef.current?.clear();
      await onSubmitEdit(content);
      return;
    }
    if (!content || tooSoon(content)) return;
    haptic.impact();
    // Vider le champ côté natif ET côté état. Sur iPhone, quand le clavier a
    // une suggestion en cours (texte prédictif, correction), remettre la
    // valeur à '' par l'état seul est ignoré : le texte restait affiché après
    // l'envoi, on croyait que rien n'était parti, on rappuyait et le message
    // partait deux fois (constaté en base le 02/12/2026).
    inputRef.current?.clear();
    setDraft('');
    stopTyping();
    const ok = await onSendText(content);
    // Échec d'envoi : le texte revient dans le champ, sauf si on a déjà
    // recommencé à écrire autre chose.
    if (!ok) setDraft((d) => (d ? d : content));
  };

  const sendHeart = () => {
    if (tooSoon('❤️')) return;
    haptic.impact();
    onSendText('❤️');
  };

  const lastPressIn = useRef(0);
  const fireSend = () => {
    lastPressIn.current = Date.now();
    if (editing || hasText) submit();
    else sendHeart();
  };

  return (
    <View>
      {editing && (
        <View style={styles.replyBar}>
          <Ionicons name="create-outline" size={18} color={colors.accent} />
          <View style={{ flex: 1 }}>
            <Text style={styles.replyBarName} numberOfLines={1}>
              Modifier le message
            </Text>
            <Text style={styles.replyBarText} numberOfLines={1}>
              {quotePreview(editing)}
            </Text>
          </View>
          <Pressable
            onPress={onCancelEdit}
            hitSlop={8}
            pressRetentionOffset={KEYBOARD_PRESS_RETENTION}
            style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.5 }]}
            accessibilityLabel="Annuler la modification"
          >
            <Ionicons name="close" size={20} color={colors.textMuted} />
          </Pressable>
        </View>
      )}
      {replyTo && !editing && (
        <View style={styles.replyBar}>
          <View style={{ flex: 1 }}>
            <Text style={styles.replyBarName} numberOfLines={1}>
              Réponse à {replyName}
            </Text>
            <Text style={styles.replyBarText} numberOfLines={1}>
              {quotePreview(replyTo)}
            </Text>
          </View>
          <Pressable
            onPress={onCancelReply}
            hitSlop={8}
            pressRetentionOffset={KEYBOARD_PRESS_RETENTION}
            style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.5 }]}
            accessibilityLabel="Annuler la réponse"
          >
            <Ionicons name="close" size={20} color={colors.textMuted} />
          </Pressable>
        </View>
      )}
      {emojiOpen && (
        <Reanimated.View entering={FadeInDown.duration(180)} style={styles.emojiBar}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="always"
            contentContainerStyle={styles.emojiBarContent}
          >
            {COMPOSER_EMOJIS.map((e) => (
              <Pressable
                key={e}
                onPress={() => insertEmoji(e)}
                pressRetentionOffset={KEYBOARD_PRESS_RETENTION}
                style={({ pressed }) => [styles.emojiKey, pressed && { transform: [{ scale: 1.25 }] }]}
                accessibilityLabel={`Ajouter ${e}`}
              >
                <Text style={styles.emojiKeyText}>{e}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </Reanimated.View>
      )}
      <View style={styles.composer}>
        <Pressable
          style={({ pressed }) => [styles.iconBtn, (pressed || sendingMedia) && { opacity: 0.5 }]}
          onPress={onPickMedia}
          disabled={sendingMedia}
          pressRetentionOffset={KEYBOARD_PRESS_RETENTION}
          hitSlop={6}
          accessibilityLabel="Envoyer une photo ou une vidéo"
        >
          {sendingMedia ? (
            <ActivityIndicator size="small" color={colors.accent} />
          ) : (
            <Ionicons name="add-circle" size={30} color={colors.accent} />
          )}
        </Pressable>
        <View style={styles.inputPill}>
          <TextInput
            ref={inputRef}
            keyboardAppearance={keyboardAppearance}
            style={styles.input}
            placeholder="Votre message…"
            placeholderTextColor={colors.textMuted}
            value={draft}
            onChangeText={onChangeDraft}
            multiline
            maxLength={2000}
          />
          {/* Emoji : ouvre (ou referme) la palette d'emojis au-dessus du
              champ. Toucher un emoji l'ajoute au message. */}
          <Pressable
            onPress={() => {
              haptic.tap();
              setEmojiOpen((o) => !o);
            }}
            pressRetentionOffset={KEYBOARD_PRESS_RETENTION}
            hitSlop={8}
            style={({ pressed }) => [styles.inPillBtn, pressed && { opacity: 0.5 }]}
            accessibilityLabel={emojiOpen ? 'Fermer les emojis' : 'Ajouter un emoji'}
          >
            <Ionicons
              name={emojiOpen ? 'happy' : 'happy-outline'}
              size={24}
              color={emojiOpen ? colors.accent : colors.text}
            />
          </Pressable>
          {!hasText && !editing && (
            <Pressable
              onPress={onStartRecording}
              pressRetentionOffset={KEYBOARD_PRESS_RETENTION}
              hitSlop={8}
              style={({ pressed }) => [styles.inPillBtn, pressed && { opacity: 0.5 }]}
              accessibilityLabel="Enregistrer une note vocale"
            >
              <Ionicons name="mic" size={22} color={colors.accent} />
            </Pressable>
          )}
        </View>
        <Pressable
          style={({ pressed }) => [
            styles.iconBtn,
            pressed && { opacity: 0.5, transform: [{ scale: 0.9 }] },
          ]}
          // Envoi dès que le doigt touche le bouton (onPressIn), pas au
          // relâchement : avec le clavier ouvert, Android annulait parfois
          // l'appui au moment où le doigt se relevait, et il fallait appuyer
          // deux fois. onPress ne sert plus qu'aux lecteurs d'écran.
          onPressIn={fireSend}
          onPress={() => {
            if (Date.now() - lastPressIn.current > 800) fireSend();
          }}
          pressRetentionOffset={KEYBOARD_PRESS_RETENTION}
          hitSlop={6}
          accessibilityLabel={
            editing ? 'Enregistrer la modification' : hasText ? 'Envoyer' : 'Envoyer un coeur'
          }
        >
          <Ionicons
            name={editing ? 'checkmark-circle' : hasText ? 'send' : 'heart'}
            size={hasText ? 24 : 28}
            color={colors.accent}
          />
        </Pressable>
      </View>
    </View>
  );
});

// Coordonnées qui font sortir de l'app : numéro de téléphone (8 chiffres ou
// plus, espaces et tirets permis), lien, ou pseudo @ de réseau social. Le
// simple nom d'un réseau (« mon WhatsApp ») ne suffit pas : seule la
// coordonnée elle-même porte le lien, comme sur la maquette. Un message
// reçu qui en contient porte un lien « Signaler » discret : c'est le
// terrain des arnaques et des sollicitations.
const CONTACT_RE = /(\+?\d[\d\s.-]{7,}\d)|(https?:\/\/|www\.)|(^|\s)@[a-z0-9._]{3,}/i;

export default function Chat() {
  const params = useLocalSearchParams<{
    matchId: string;
    name?: string;
    otherUserId?: string;
    photoPath?: string;
  }>();
  const matchId = params.matchId;
  const router = useRouter();
  const { session } = useAuth();
  const myId = session?.user.id;

  // L'autre personne : nom, photo, identifiant. Les paramètres de route
  // servent d'affichage immédiat, mais ils manquent quand la conversation
  // s'ouvre depuis une notification, un lien ou un état restauré. L'en-tête
  // montrait alors « Discussion » et un « ? ». On complète donc ce qui manque
  // (cache local des conversations, puis serveur), sans jamais écraser une
  // valeur déjà connue par une valeur vide.
  type Peer = { id?: string; name?: string; photo?: string };
  const peerFromParams = (): Peer => ({
    id: params.otherUserId || undefined,
    name: params.name || undefined,
    photo: params.photoPath || undefined,
  });
  const [peer, setPeer] = useState<Peer>(peerFromParams);
  const [peerMatchId, setPeerMatchId] = useState(matchId);
  if (peerMatchId !== matchId) {
    // Même écran réutilisé pour une autre conversation.
    setPeerMatchId(matchId);
    setPeer(peerFromParams());
  }
  useEffect(() => {
    if (!matchId) return;
    let alive = true;
    const fill = (patch: Peer) => {
      if (!alive) return;
      setPeer((prev) => ({
        id: prev.id ?? patch.id,
        name: prev.name ?? (patch.name || undefined),
        photo: prev.photo ?? (patch.photo || undefined),
      }));
    };
    (async () => {
      const list = await cacheGet<MatchSummary[]>('matches');
      const hit = list?.find((m) => m.match_id === matchId);
      if (hit) {
        fill({
          id: hit.other_user_id,
          name: hit.display_name ?? undefined,
          photo: hit.photo_path ?? undefined,
        });
      }
      let id = params.otherUserId || hit?.other_user_id;
      if (!id && myId) id = (await getMatchPeerId(matchId, myId)) ?? undefined;
      if (!id || !alive) return;
      fill({ id });
      const p = await getProfileView(id);
      if (p) fill({ name: p.display_name ?? undefined, photo: p.photos?.[0]?.path });
    })().catch(() => {});
    return () => {
      alive = false;
    };
    // Une seule résolution par conversation ; les params sont relus via matchId.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchId, myId]);
  const name = peer.name;
  const photoPath = peer.photo;
  const otherUserId = peer.id;

  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  // Pagination de l'historique (50 messages par page).
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const loadingOlderRef = useRef(false);
  const [reporting, setReporting] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSecs, setRecordSecs] = useState(0);
  const [sendingMedia, setSendingMedia] = useState(false);
  const [fullImage, setFullImage] = useState<string | null>(null);
  const [reactions, setReactions] = useState<Record<number, Reaction[]>>({});
  const [msgAction, setMsgAction] = useState<Message | null>(null);
  // Confirmation en feuille (supprimer un message, supprimer le match) :
  // remplace l'Alert native, sèche et sans animation.
  const [confirm, setConfirm] = useState<{
    title: string;
    message?: string;
    actions: SheetAction[];
  } | null>(null);
  // Message auquel on répond : posé par un balayage, vidé à l'envoi.
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const replyToRef = useRef<Message | null>(null);
  useEffect(() => {
    replyToRef.current = replyTo;
  }, [replyTo]);
  const [msgRect, setMsgRect] = useState<BubbleRect | null>(null);
  const [profileView, setProfileView] = useState<ViewableProfile | null>(null);
  const listRef = useRef<FlatList<Message>>(null);
  // Bouton « aller en bas » : visible dès qu'on est remonté de plus d'environ
  // deux écrans dans l'historique (la liste est inversée, le bas vaut 0).
  const JUMP_AFTER_PX = 600;
  const [showJump, setShowJump] = useState(false);
  const [newBelow, setNewBelow] = useState(0);
  const scrolledUp = useRef(false);
  const onListScroll = useCallback((e: { nativeEvent: { contentOffset: { y: number } } }) => {
    const up = e.nativeEvent.contentOffset.y > JUMP_AFTER_PX;
    if (up === scrolledUp.current) return;
    scrolledUp.current = up;
    setShowJump(up);
    if (!up) setNewBelow(0);
  }, []);
  // Nouveaux messages de l'autre personne arrivés pendant qu'on est remonté.
  const lastSeenId = useRef<number | null>(null);
  useEffect(() => {
    const last = messages[messages.length - 1];
    if (!last || last.id <= 0) return;
    const prevId = lastSeenId.current;
    lastSeenId.current = last.id;
    if (prevId === null || last.id === prevId) return;
    if (scrolledUp.current && last.sender_id !== myId) {
      setNewBelow((n) => n + messages.filter((m) => m.id > prevId && m.sender_id !== myId).length);
    }
  }, [messages, myId]);
  const jumpToLatest = useCallback(() => {
    haptic.tap();
    listRef.current?.scrollToOffset({ offset: 0, animated: true });
    setNewBelow(0);
  }, []);
  // Plusieurs envois peuvent partir à la suite (pas de verrou global).
  const tempSeq = useRef(0);
  const voiceSending = useRef(false);
  const recorder = useAudioRecorder(VOICE_PRESET);
  const headerHeight = useHeaderHeight();
  // Android edge-to-edge : hauteur à ajouter sous le composeur pour qu'il
  // reste collé au clavier (voir src/lib/keyboard.ts).

  // Un DM initial parti et resté sans réponse n'est PAS une conversation :
  // l'expéditeur a payé pour un message, pas pour un fil. Tant que la personne
  // n'a pas répondu, l'écran se lit mais ne s'écrit pas.
  //
  // L'état vient du serveur et non des paramètres de navigation, parce que
  // tous les chemins d'arrivée ne passent pas par un écran de l'app : lien
  // profond, appui sur une notification, navigation restaurée au redémarrage.
  // Un paramètre de route se falsifie ; `matches` non, RLS ne laisse lire que
  // les miens. `null` = on ne sait pas encore, on n'affiche rien plutôt que de
  // faire clignoter un composeur qui va disparaître.
  const [locked, setLocked] = useState<boolean | null>(null);
  useEffect(() => {
    if (!matchId || !myId) return;
    let cancelled = false;
    getMatchState(matchId)
      .then((state) => {
        if (cancelled) return;
        setLocked(state?.status === 'pending' && state.initiated_by === myId);
      })
      // Serveur injoignable : on verrouille. Entre laisser passer un message
      // gratuit et refuser un envoi légitime, c'est le refus qui se rattrape.
      .catch(() => {
        if (!cancelled) setLocked(true);
      });
    return () => {
      cancelled = true;
    };
  }, [matchId, myId]);

  // Signale la conversation ouverte : les push de ce match n'affichent pas
  // de bannière tant qu'on est dessus (voir le handler dans lib/notifications).
  useEffect(() => {
    if (!matchId) return;
    setActiveChatMatchId(matchId);
    return () => setActiveChatMatchId(null);
  }, [matchId]);

  // Quand le clavier sort, on garde la fin de la conversation visible
  // (après que le padding du composeur s'est posé).
  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidShow', () => {
      requestAnimationFrame(() => listRef.current?.scrollToOffset({ offset: 0, animated: true }));
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!recording) return;
    const timer = setInterval(() => setRecordSecs((s) => Math.min(s + 1, MAX_VOICE_SECS)), 1000);
    return () => clearInterval(timer);
  }, [recording]);

  // otherUserId vient des params de route ; repli sur les messages reçus
  // pour les anciennes navigations sans ce paramètre.
  const resolveOtherId = useCallback(
    () => otherUserId ?? messages.find((m) => m.sender_id !== myId)?.sender_id,
    [otherUserId, messages, myId],
  );

  // Badge bleu de l'en-tête : le statut vérifié n'arrive pas par les params
  // de route, on le lit une seule fois depuis le profil de l'autre personne.
  const [otherVerified, setOtherVerified] = useState(false);
  const verifiedFetched = useRef(false);
  useEffect(() => {
    if (verifiedFetched.current) return;
    const otherId = resolveOtherId();
    if (!otherId) return;
    // Ce fetch attend que le premier rendu soit posé. Le drapeau n'est levé
    // qu'au départ réel de la requête : l'arrivée des messages relance cet
    // effet, et son nettoyage annulait la tâche AVANT qu'elle ne parte, sans
    // jamais la reprogrammer (badge absent).
    const task = afterInteractions(() => {
      verifiedFetched.current = true;
      getProfileView(otherId)
        .then((p) => setOtherVerified(!!p?.is_verified))
        .catch(() => {});
    });
    return () => task.cancel();
  }, [resolveOtherId]);

  // Présence sous le nom, comme sur Instagram : « En ligne », sinon « En
  // ligne il y a 5 min ». Relue chaque minute tant que la conversation est
  // ouverte. Rien ne s'affiche pour qui cache son statut.
  const [otherSeenAt, setOtherSeenAt] = useState<string | null>(null);
  const presenceVisible = useRef(false);
  const [, setPresenceTick] = useState(0);
  useEffect(() => {
    const otherId = resolveOtherId();
    if (!otherId) return;
    let alive = true;
    const read = () =>
      getPresence(otherId)
        .then((at) => {
          if (!alive) return;
          presenceVisible.current = at !== null;
          setOtherSeenAt(at);
        })
        .catch(() => {});
    read();
    const timer = setInterval(() => {
      read();
      // Fait aussi vieillir le libellé (« il y a 2 min » puis 3).
      setPresenceTick((t) => t + 1);
    }, 60000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [resolveOtherId]);
  // Un message reçu, ou un « vu » posé sur le mien, prouve que la personne
  // est là : on passe « En ligne » tout de suite, sans attendre la relecture.
  // Seulement si elle montre son statut.
  const markOtherActive = useCallback(() => {
    if (presenceVisible.current) setOtherSeenAt(new Date().toISOString());
  }, []);
  const presence = activeLabel(otherSeenAt);

  const applyReaction = useCallback((r: Reaction) => {
    setReactions((prev) => {
      const list = (prev[r.message_id] ?? []).filter((x) => x.user_id !== r.user_id);
      return { ...prev, [r.message_id]: [...list, r] };
    });
  }, []);

  // Ce que les écoutes temps réel consultent au moment où un événement tombe.
  // Passer par des refs garde l'abonnement stable : sans ça, l'arrivée de
  // `myId` (null au premier rendu) relançait l'effet et redemandait un canal
  // du même nom pendant que le précédent se fermait encore.
  const myIdRef = useRef(myId);
  const applyReactionRef = useRef(applyReaction);
  useEffect(() => {
    myIdRef.current = myId;
    applyReactionRef.current = applyReaction;
  }, [myId, applyReaction]);

  // « En train d'écrire », comme iMessage : pendant que l'autre tape, une
  // bulle aux trois points s'anime en bas du fil et l'en-tête l'annonce.
  //
  // Diffusion Realtime (broadcast), rien n'est écrit en base. Le canal porte
  // un nom FIXE, commun aux deux téléphones : `realtimeChannel` ajoute un
  // suffixe propre à chaque appareil, il ne sert donc pas ici.
  //
  // Celui qui tape renvoie « je tape » toutes les 2,5 s, puis « j'arrête »
  // après 3,5 s sans frappe ou à l'envoi. Sans nouvelle pendant 6 s, la bulle
  // s'efface d'elle-même (réseau coupé, app fermée en pleine frappe).
  const [otherTyping, setOtherTyping] = useState(false);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  useEffect(() => {
    if (!matchId) return;
    const ch = supabase
      .channel(`typing:${matchId}`, { config: { broadcast: { self: false } } })
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        const p = payload as { user_id?: string; typing?: boolean };
        if (!p.user_id || p.user_id === myIdRef.current) return;
        if (typingTimer.current) clearTimeout(typingTimer.current);
        if (p.typing) {
          setOtherTyping(true);
          markOtherActive();
          typingTimer.current = setTimeout(() => setOtherTyping(false), 6000);
        } else {
          setOtherTyping(false);
        }
      })
      .subscribe();
    typingChannelRef.current = ch;
    return () => {
      typingChannelRef.current = null;
      if (typingTimer.current) clearTimeout(typingTimer.current);
      setOtherTyping(false);
      supabase.removeChannel(ch);
    };
  }, [matchId, markOtherActive]);
  const sendTyping = useCallback((typing: boolean) => {
    const ch = typingChannelRef.current;
    const me = myIdRef.current;
    if (!ch || !me) return;
    ch.send({ type: 'broadcast', event: 'typing', payload: { user_id: me, typing } }).catch(
      () => {},
    );
  }, []);

  useEffect(() => {
    if (!matchId) return;
    // Historique connu affiché immédiatement, le réseau corrige ensuite.
    cacheGet<Message[]>(`messages:${matchId}`).then((cached) => {
      if (cached && cached.length) {
        setMessages((prev) => (prev.length ? prev : cached));
        setLoading(false);
      }
    });
    getMessages(matchId)
      .then((fresh) => {
        setMessages(fresh);
        setHasOlder(fresh.length >= MESSAGES_PAGE);
        // On ne garde en local que la fin de la conversation.
        cacheSet(`messages:${matchId}`, fresh.slice(-50));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
    // Rien de tout ça ne conditionne le premier affichage : les réactions et
    // le marquage lu partent une fois l'écran posé, sans gêner l'ouverture.
    const deferred = afterInteractions(() => {
      getReactions(matchId)
        .then((list) => {
          const grouped: Record<number, Reaction[]> = {};
          for (const r of list) (grouped[r.message_id] ??= []).push(r);
          setReactions(grouped);
        })
        .catch(() => {});
      markMessagesRead(matchId);
    });

    const channel = realtimeChannel(`chat-${matchId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `match_id=eq.${matchId}`,
        },
        (payload) => {
          const msg = payload.new as Message;
          setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
          if (msg.sender_id !== myIdRef.current) {
            markOtherActive();
            // Son message est arrivé : il ne tape plus.
            setOtherTyping(false);
            // Petit retour au creux de la main quand un message tombe.
            haptic.message();
            markMessagesRead(matchId);
          }
        },
      )
      // Accusés de lecture : quand l'autre ouvre la conversation, ses
      // read_at se posent en base et reviennent ici en UPDATE — la coche
      // « Lu » s'allume en direct sous mes messages.
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'messages',
          filter: `match_id=eq.${matchId}`,
        },
        (payload) => {
          const updated = payload.new as Message;
          if (updated.read_at && updated.sender_id === myIdRef.current) markOtherActive();
          setMessages((prev) => prev.map((m) => (m.id === updated.id ? { ...m, ...updated } : m)));
        },
      )
      // Les DELETE realtime ne portent que la clé primaire : filtre côté client.
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'messages' },
        (payload) => {
          const oldId = (payload.old as { id?: number }).id;
          if (oldId) setMessages((prev) => prev.filter((m) => m.id !== oldId));
        },
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'message_reactions',
          filter: `match_id=eq.${matchId}`,
        },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const old = payload.old as {
              message_id?: number;
              user_id?: string;
            };
            if (old.message_id && old.user_id) {
              setReactions((prev) => ({
                ...prev,
                [old.message_id!]: (prev[old.message_id!] ?? []).filter(
                  (x) => x.user_id !== old.user_id,
                ),
              }));
            }
            return;
          }
          applyReactionRef.current(payload.new as Reaction);
        },
      )
      .subscribe();

    return () => {
      deferred.cancel();
      supabase.removeChannel(channel);
    };
  }, [matchId, markOtherActive]);

  // La fin de conversation reste en cache locale à mesure qu'elle évolue :
  // rouvrir le chat montre l'historique dans le même état qu'en le quittant,
  // sans attendre le réseau. Les bulles provisoires n'y entrent pas.
  useEffect(() => {
    if (!matchId || !messages.length) return;
    cacheSet(`messages:${matchId}`, messages.filter((m) => !m.pending).slice(-50));
  }, [messages, matchId]);

  // Envoi optimiste : la bulle apparaît sous le doigt, marquée d'une petite
  // horloge, avant la réponse du serveur. La ligne serveur la remplace dès
  // qu'elle existe ; en cas d'échec la bulle disparaît et le composeur
  // remet le texte dans le champ (retour `false`).
  const sendText = useCallback(
    async (content: string): Promise<boolean> => {
      if (!matchId || !myId) return false;
      // Identifiant provisoire unique, même pour deux envois dans la même
      // milliseconde.
      const tempId = -(Date.now() * 100 + (tempSeq.current++ % 100));
      // La réponse vise le message balayé ; on la consomme tout de suite pour
      // que le message suivant ne la reprenne pas.
      const replyId =
        replyToRef.current && replyToRef.current.id > 0 ? replyToRef.current.id : null;
      replyToRef.current = null;
      setReplyTo(null);
      const temp: Message = {
        id: tempId,
        match_id: matchId,
        sender_id: myId,
        content,
        reply_to_id: replyId,
        kind: 'text',
        media_path: null,
        created_at: new Date().toISOString(),
        read_at: null,
        pending: true,
      };
      setMessages((prev) => [...prev, temp]);
      listRef.current?.scrollToOffset({ offset: 0, animated: true });
      try {
        const msg = await sendMessage(matchId, content, replyId);
        setMessages((prev) => {
          // Le realtime a pu livrer la ligne serveur avant la réponse du RPC :
          // on retire la bulle provisoire et on dédoublonne.
          const withoutTemp = prev.filter((m) => m.id !== tempId);
          return withoutTemp.some((m) => m.id === msg.id) ? withoutTemp : [...withoutTemp, msg];
        });
        return true;
      } catch {
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        showToast({ tone: 'error', text: "Le message n'a pas pu être envoyé." });
        return false;
      }
    },
    [matchId, myId],
  );

  // Photo ou vidéo depuis la galerie.
  const pickAndSendMedia = useCallback(async () => {
    if (!matchId || sendingMedia) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'],
      quality: 0.7,
      videoMaxDuration: 60,
      // iPhone : la vidéo est réencodée en qualité moyenne avant l'envoi,
      // plusieurs fois plus légère pour qui la reçoit. Android l'envoie
      // telle quelle (pas de réencodage dans le sélecteur).
      videoQuality: ImagePicker.UIImagePickerControllerQualityType.Medium,
    });
    const asset = result.assets?.[0];
    if (result.canceled || !asset) return;
    const kind = asset.type === 'video' ? 'video' : 'image';
    setSendingMedia(true);
    try {
      // Photo : bornée à 1280 pixels et recompressée. Une photo de galerie
      // pèse souvent 3 à 5 Mo, elle part à 150 à 250 Ko.
      let uri = asset.uri;
      let mime = asset.mimeType ?? undefined;
      if (kind === 'image') {
        try {
          const ctx = ImageManipulator.manipulate(asset.uri);
          const longest = Math.max(asset.width ?? 0, asset.height ?? 0);
          if (longest > CHAT_IMAGE_EDGE) {
            const portrait = (asset.height ?? 0) >= (asset.width ?? 0);
            ctx.resize(portrait ? { height: CHAT_IMAGE_EDGE } : { width: CHAT_IMAGE_EDGE });
          }
          const out = await (
            await ctx.renderAsync()
          ).saveAsync({
            format: SaveFormat.JPEG,
            compress: 0.72,
          });
          uri = out.uri;
          mime = 'image/jpeg';
        } catch {
          // Préparation impossible : on envoie l'original plutôt que rien.
        }
      }
      const msg = await sendMediaMessage(matchId, uri, kind, mime);
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    } catch {
      showToast({
        tone: 'error',
        text:
          kind === 'video'
            ? "La vidéo n'a pas pu être envoyée (60 s et 25 Mo maximum)."
            : "La photo n'a pas pu être envoyée.",
      });
    } finally {
      setSendingMedia(false);
    }
  }, [matchId, sendingMedia]);

  const startRecording = useCallback(async () => {
    // Retour haptique dès l'appui sur le micro : la main sait que
    // l'enregistrement démarre avant même que l'interface bascule.
    haptic.impact();
    // Plus rien ne joue pendant qu'on parle.
    stopAllPlayback();
    const perm = await AudioModule.requestRecordingPermissionsAsync();
    if (!perm.granted) {
      showToast({ tone: 'error', text: 'Micro non autorisé : autorise le micro pour envoyer des notes vocales.' });
      return;
    }
    try {
      // Le micro prend le focus : la musique se tait le temps de parler,
      // sinon elle serait captée par l'enregistrement.
      await claimAudioFocus({ recording: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setRecordSecs(0);
      setRecording(true);
    } catch {
      await releaseAudioFocus();
      showToast({ tone: 'error', text: "Impossible de démarrer l'enregistrement." });
    }
  }, [recorder]);

  const cancelRecording = useCallback(async () => {
    haptic.tap();
    setRecording(false);
    try {
      await recorder.stop();
    } catch {
      // rien à annuler si l'enregistreur n'a pas démarré
    }
    await releaseAudioFocus();
  }, [recorder]);

  // Note vocale instantanée : la bulle apparaît sous le doigt dès l'appui sur
  // « envoyer », lisible tout de suite depuis le fichier du téléphone, avec
  // la petite horloge. L'envoi se fait derrière ; la ligne du serveur
  // remplace la bulle provisoire. Avant, rien ne s'affichait pendant les
  // quelques secondes de l'envoi.
  const sendRecording = useCallback(async () => {
    if (!matchId || !myId || voiceSending.current) return;
    voiceSending.current = true;
    // Même sensation que l'envoi d'un texte : l'appui sur « envoyer » compte.
    haptic.impact();
    setRecording(false);
    const secs = recordSecs;
    let uri: string | null = null;
    try {
      await recorder.stop();
      uri = recorder.uri;
    } catch {
      uri = null;
    }
    await releaseAudioFocus();
    voiceSending.current = false;
    if (!uri) {
      showToast({ tone: 'error', text: "La note vocale n'a pas pu être envoyée." });
      return;
    }
    const tempId = -(Date.now() * 100 + (tempSeq.current++ % 100));
    const temp: Message = {
      id: tempId,
      match_id: matchId,
      sender_id: myId,
      content: 'Note vocale',
      kind: 'audio',
      media_path: `${uri}#d${Math.max(1, Math.round(secs))}`,
      created_at: new Date().toISOString(),
      read_at: null,
      pending: true,
    };
    setMessages((prev) => [...prev, temp]);
    try {
      const msg = await sendAudioMessage(matchId, uri, secs);
      setMessages((prev) => {
        const withoutTemp = prev.filter((m) => m.id !== tempId);
        return withoutTemp.some((m) => m.id === msg.id) ? withoutTemp : [...withoutTemp, msg];
      });
    } catch {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      showToast({ tone: 'error', text: "La note vocale n'a pas pu être envoyée." });
    }
  }, [matchId, myId, recorder, recordSecs]);

  // Comme Instagram : une note vocale dure une minute au plus. À 1:00,
  // l'enregistrement s'arrête et part tout seul.
  useEffect(() => {
    if (recording && recordSecs >= MAX_VOICE_SECS) sendRecording();
  }, [recording, recordSecs, sendRecording]);

  // Voir le profil complet de la personne, match ou pas.
  const openProfile = useCallback(async () => {
    const otherId = resolveOtherId();
    if (!otherId) return;
    const profile = await getProfileView(otherId).catch(() => null);
    if (profile) setProfileView(profile);
    else showToast({ tone: 'info', text: "Ce profil ne peut pas être affiché pour l'instant." });
  }, [resolveOtherId]);

  // Poignées stables passées aux bulles mémoïsées : leur identité ne doit
  // pas changer à chaque rendu, sinon React.memo ne sert à rien.
  const openMsgAction = useCallback((m: Message, rect: BubbleRect | null) => {
    haptic.impact();
    setMsgRect(rect);
    setMsgAction(m);
  }, []);
  const openImage = useCallback((url: string) => setFullImage(url), []);
  const askReport = useCallback(() => setReporting(true), []);
  const startReply = useCallback((m: Message) => {
    // Une bulle encore en cours d'envoi n'a pas d'identifiant serveur.
    if (m.pending || m.id <= 0) return;
    setReplyTo(m);
  }, []);
  const cancelReply = useCallback(() => setReplyTo(null), []);

  // ---- Copier, modifier ----
  const [editing, setEditing] = useState<Message | null>(null);
  const copyMessage = () => {
    const msg = msgAction;
    setMsgAction(null);
    if (!msg) return;
    Clipboard.setStringAsync(msg.content)
      .then(() => {
        haptic.select();
        showToast({ tone: 'success', text: 'Message copié' });
      })
      .catch(() => {});
  };
  const startEdit = () => {
    const msg = msgAction;
    setMsgAction(null);
    if (!msg) return;
    setReplyTo(null);
    setEditing(msg);
  };
  const cancelEdit = useCallback(() => setEditing(null), []);
  // Modification optimiste : la bulle change tout de suite, marquée
  // « Modifié » ; en cas d'échec elle reprend son texte d'origine.
  const submitEdit = useCallback(
    async (content: string): Promise<boolean> => {
      const msg = editing;
      if (!msg) return false;
      setEditing(null);
      if (content === msg.content) return true;
      const editedAt = new Date().toISOString();
      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, content, edited_at: editedAt } : m)),
      );
      try {
        const row = await editMessage(msg.id, content);
        setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, ...row } : m)));
        return true;
      } catch {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msg.id ? { ...m, content: msg.content, edited_at: msg.edited_at } : m,
          ),
        );
        showToast({ tone: 'error', text: "Le message n'a pas pu être modifié." });
        return false;
      }
    },
    [editing],
  );
  // La liste est inversée (le plus récent en premier) : comme toutes les
  // messageries, elle s'ouvre sur la fin de la conversation, sans défiler.
  // Avant, elle s'ouvrait en haut puis sautait en bas une fois mesurée, et
  // sur une longue conversation il fallait parfois descendre à la main.
  // Remonter l'historique : la liste est inversée, son « bout » est le haut
  // de la conversation. On charge la page d'avant le plus ancien message
  // réel (les bulles provisoires ont un id négatif).
  const loadOlder = useCallback(async () => {
    if (!matchId || !hasOlder || loadingOlderRef.current) return;
    const oldest = messages.find((m) => m.id > 0);
    if (!oldest) return;
    loadingOlderRef.current = true;
    setLoadingOlder(true);
    try {
      const older = await getMessages(matchId, MESSAGES_PAGE, oldest.id);
      setHasOlder(older.length >= MESSAGES_PAGE);
      if (older.length) {
        setMessages((prev) => {
          const known = new Set(prev.map((m) => m.id));
          return [...older.filter((m) => !known.has(m.id)), ...prev];
        });
      }
    } catch {
      // Réseau indisponible : on réessaiera au prochain passage en haut.
    } finally {
      loadingOlderRef.current = false;
      setLoadingOlder(false);
    }
  }, [matchId, hasOlder, messages]);

  const listData = useMemo(() => [...messages].reverse(), [messages]);
  // Index des messages par identifiant : retrouve le message cité.
  const byId = useMemo(() => {
    const map = new Map<number, number>();
    messages.forEach((m, i) => map.set(m.id, i));
    return map;
  }, [messages]);
  // Toucher une citation fait défiler jusqu'au message d'origine.
  const openQuote = useCallback(
    (id: number) => {
      const at = byId.get(id);
      if (at === undefined) return;
      // Position dans la liste inversée.
      const index = messages.length - 1 - at;
      haptic.tap();
      listRef.current?.scrollToIndex({
        index,
        viewPosition: 0.4,
        animated: true,
      });
    },
    [byId, messages.length],
  );

  const pickReaction = async (emoji: string) => {
    const msg = msgAction;
    setMsgAction(null);
    if (!msg || !myId) return;
    const existing = (reactions[msg.id] ?? []).find((r) => r.user_id === myId);
    try {
      if (existing?.emoji === emoji) {
        // re-choisir le même emoji retire la réaction
        setReactions((prev) => ({
          ...prev,
          [msg.id]: (prev[msg.id] ?? []).filter((r) => r.user_id !== myId),
        }));
        await removeReaction(msg.id);
      } else {
        applyReaction({
          message_id: msg.id,
          match_id: msg.match_id,
          user_id: myId,
          emoji,
          created_at: new Date().toISOString(),
        });
        await reactToMessage(msg, emoji);
      }
    } catch {
      // la vérité reviendra par le realtime
    }
  };

  const confirmDeleteMessage = () => {
    const msg = msgAction;
    setMsgAction(null);
    if (!msg) return;
    // Laisse le menu du message se refermer avant d'ouvrir la confirmation.
    setTimeout(() => setConfirm({
      title: 'Supprimer ce message ?',
      message: 'Il sera remplacé par « Message supprimé » pour vous deux.',
      actions: [
      {
        label: 'Supprimer',
        destructive: true,
        onPress: async () => {
          if (editing?.id === msg.id) setEditing(null);
          setMessages((prev) =>
            prev.map((m) =>
              m.id === msg.id
                ? {
                    ...m,
                    content: 'Message supprimé',
                    kind: 'text',
                    media_path: null,
                    edited_at: null,
                    deleted_at: new Date().toISOString(),
                  }
                : m,
            ),
          );
          setReactions((prev) => ({ ...prev, [msg.id]: [] }));
          try {
            await deleteMessage(msg.id);
          } catch {
            setMessages((prev) => prev.map((m) => (m.id === msg.id ? msg : m)));
            showToast({ tone: 'error', text: "Le message n'a pas pu être supprimé." });
          }
        },
      },
    ],
    }), 250);
  };

  // Menu « ••• » de l'en-tête : favori, fiche, rupture du match, signalement.
  const [menuOpen, setMenuOpen] = useState(false);
  const favoriteIds = useFavoriteIds();
  const menuOtherId = resolveOtherId();
  const isFavorite = !!menuOtherId && favoriteIds.has(menuOtherId);
  // Appel audio ou vidéo (migration 110). Seulement dans une conversation
  // ouverte (pas un DM resté sans réponse) et dans une vraie build : Expo Go
  // n'a pas le module Agora.
  const canCall = locked === false && !IS_EXPO_GO;
  const startingCall = useRef(false);
  const callPeer = useCallback(
    async (video: boolean) => {
      if (!matchId || startingCall.current) return;
      startingCall.current = true;
      haptic.tap();
      try {
        const res = await startCall(matchId, video);
        if (res.status === 'ok') {
          router.push(`/call/${res.callId}`);
          return;
        }
        showToast({
          tone: 'error',
          text:
            res.status === 'busy'
              ? `${name ?? 'Cette personne'} est déjà en appel. Réessaie dans un moment.`
              : res.status === 'rate_limited'
                ? 'Tu as passé beaucoup d’appels. Réessaie plus tard.'
                : res.status === 'not_allowed'
                  ? 'Tu ne peux pas appeler cette personne.'
                  : 'Impossible de lancer l’appel. Vérifie ta connexion.',
        });
      } finally {
        startingCall.current = false;
      }
    },
    [matchId, name, router],
  );

  const openMenu = () => {
    haptic.tap();
    setMenuOpen(true);
  };
  // Supprimer le match ET bloquer ferme la conversation pour de bon : on
  // demande confirmation, un toucher de travers dans ce menu avait fait
  // disparaître des conversations entières (07/12/2026).
  const confirmUnmatchAndBlock = () => {
    setConfirm({
      title: `Supprimer le match avec ${name ?? 'cette personne'} ?`,
      message:
        'Le match est supprimé et la personne bloquée : vous ne verrez plus vos profils respectifs et cette conversation sera fermée. Vous pourrez débloquer depuis « Gérer ta confidentialité ».',
      actions: [
        {
          label: 'Supprimer et bloquer',
          destructive: true,
          onPress: async () => {
            const otherId = resolveOtherId();
            if (matchId) await unmatch(matchId).catch(() => {});
            if (otherId) await blockUser(otherId).catch(() => {});
            safeBack(router);
          },
        },
      ],
    });
  };
  const menuActions: SheetAction[] = [
    {
      label: isFavorite ? 'Retirer des Favoris' : 'Ajouter aux Favoris',
      onPress: () => {
        const otherId = resolveOtherId();
        if (otherId) toggleFavorite(otherId);
      },
    },
    { label: 'Voir profil', onPress: openProfile },
    { label: 'Supprimer le Match et bloquer', onPress: confirmUnmatchAndBlock },
    // Le signalement bloque aussi la personne (voir submitReport).
    {
      label: 'Bloquer et signaler',
      onPress: () => setReporting(true),
      destructive: true,
    },
  ];

  const submitReport = async (reason: string, details: string) => {
    setReporting(false);
    const otherId = resolveOtherId();
    if (!otherId) return;
    try {
      // La conversation est jointe au dossier : l'équipe peut vérifier ce qui
      // s'est dit sans avoir à demander une capture d'écran.
      await reportUser(otherId, reason, details, matchId ?? null);
      await blockUser(otherId);
      showToast({
        tone: 'success',
        text: 'Signalement envoyé. Notre équipe examine le dossier. Le profil est bloqué : vous ne vous verrez plus.',
        duration: 5000,
      });
      safeBack(router);
    } catch {
      showToast({ tone: 'error', text: 'Impossible de signaler ce profil.' });
    }
  };

  // L'état détaillé (Distribué / Lu) ne s'écrit que sous mon dernier message :
  // les coches suffisent sur les précédents, l'écran reste léger.
  const lastMineId = [...messages].reverse().find((m) => m.sender_id === myId)?.id;

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <Stack.Screen
        options={{
          headerBackVisible: false,
          // Pas de trait entre l'en-tête et la conversation : les deux se
          // lisent comme une seule surface.
          headerShadowVisible: false,
          gestureEnabled: true,
          // Chevron de retour, comme la maquette. La cible tactile est une
          // vraie boîte de 44 points et non un `hitSlop` : le débordement d'un
          // hitSlop se fait rogner par le conteneur du header sur Android, ce
          // qui laissait une zone utile de la taille de l'icône, contre le
          // bord de l'écran.
          headerLeft: () => (
            <Pressable
              onPress={() => safeBack(router)}
              style={styles.headerBtn}
              accessibilityRole="button"
              accessibilityLabel="Fermer la conversation"
            >
              <Ionicons name="chevron-back" size={26} color={colors.text} />
            </Pressable>
          ),
          headerTitle: () => (
            <Pressable style={styles.headerTitle} onPress={openProfile} hitSlop={6}>
              <View>
                {/* Photo seule, ronde, cadrée sur le haut (le visage) et en
                    pleine définition pour rester nette. */}
                {photoPath ? (
                  <Photo
                    path={photoPath}
                    variant="full"
                    style={styles.headerAvatar}
                    contentFit="cover"
                    contentPosition="top"
                    cachePolicy="memory-disk"
                    transition={150}
                  />
                ) : (
                  <View style={[styles.headerAvatar, styles.headerAvatarFallback]}>
                    <Text style={styles.headerAvatarLetter}>{name?.[0]?.toUpperCase() ?? '?'}</Text>
                  </View>
                )}
              </View>
              <View style={styles.headerText}>
                {/* Badge certifié juste après le prénom, comme sur la carte
                    du deck et la fiche : posé sur l'avatar, il était trop
                    petit et rogné par le bord de l'en-tête. */}
                <View style={styles.headerNameRow}>
                  <Text style={styles.headerName} numberOfLines={1}>
                    {name ?? 'Discussion'}
                  </Text>
                  {otherVerified && <VerifiedBadge size={17} />}
                </View>
                {otherTyping ? (
                  <View style={styles.headerPresence}>
                    <Text style={[styles.headerPresenceText, styles.headerTyping]} numberOfLines={1}>
                      Écrit…
                    </Text>
                  </View>
                ) : presence ? (
                  <View style={styles.headerPresence}>
                    {presence === 'En ligne' && <View style={styles.onlineDot} />}
                    <Text style={styles.headerPresenceText} numberOfLines={1}>
                      {presence}
                    </Text>
                  </View>
                ) : null}
              </View>
            </Pressable>
          ),
          headerRight: () => (
            <View style={styles.headerActions}>
              {canCall && (
                <>
                  <Pressable
                    onPress={() => callPeer(false)}
                    style={styles.headerBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Appel audio"
                  >
                    <Ionicons name="call" size={23} color={colors.text} />
                  </Pressable>
                  <Pressable
                    onPress={() => callPeer(true)}
                    style={styles.headerBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Appel vidéo"
                  >
                    <Ionicons name="videocam" size={26} color={colors.text} />
                  </Pressable>
                </>
              )}
              <Pressable
                onPress={openMenu}
                style={styles.headerBtn}
                accessibilityRole="button"
                accessibilityLabel="Options de la conversation"
              >
                <Ionicons name="ellipsis-horizontal" size={24} color={colors.text} />
              </Pressable>
            </View>
          ),
        }}
      />
      <KeyboardAvoidingView
        style={styles.container}
        // Composant clavier commun (components/keyboard) : il suit le vrai
        // mouvement du clavier sur iOS comme sur Android edge-to-edge.
        // Hauteur réelle de l'en-tête (varie selon encoche / Dynamic Island) :
        // un décalage faussé, même de quelques pixels, cache la barre de saisie.
        keyboardVerticalOffset={headerHeight}
      >
        {loading ? (
          <Centered>
            <ActivityIndicator size="large" color={colors.primary} />
          </Centered>
        ) : (
          <View style={{ flex: 1 }}>
          <FlatList
            onScroll={onListScroll}
            scrollEventThrottle={64}
            ref={listRef}
            data={listData}
            inverted
            keyExtractor={(m) => String(m.id)}
            contentContainerStyle={styles.list}
            // Clavier ouvert : un appui sur une bulle (lire un vocal, ouvrir
            // une photo) agit tout de suite, sans d'abord fermer le clavier.
            keyboardShouldPersistTaps="handled"
            // Message cité hors de la zone déjà mesurée : on s'en approche,
            // puis on réessaie une fois la liste posée.
            onScrollToIndexFailed={(info) => {
              listRef.current?.scrollToOffset({
                offset: info.averageItemLength * info.index,
                animated: true,
              });
              setTimeout(() => {
                listRef.current?.scrollToIndex({
                  index: info.index,
                  viewPosition: 0.4,
                  animated: true,
                });
              }, 250);
            }}
            // Arrivé en haut de la conversation : page précédente.
            onEndReached={loadOlder}
            onEndReachedThreshold={0.3}
            // Liste inversée : l'en-tête est tout en BAS du fil, sous le
            // dernier message. La bulle « écrit… » s'y pose.
            ListHeaderComponent={otherTyping ? <TypingBubble /> : undefined}
            ListFooterComponent={
              loadingOlder ? (
                <View style={{ paddingVertical: 16 }}>
                  <ActivityIndicator color={colors.primary} />
                </View>
              ) : undefined
            }
            // Historique chargé par pages de 50 : des fenêtres de rendu
            // modérées suffisent et allègent le premier affichage.
            initialNumToRender={25}
            maxToRenderPerBatch={25}
            windowSize={11}
            ListEmptyComponent={
              // Liste inversée : VirtualizedList remet lui-même ce bloc à
              // l'endroit (il lui applique le style d'inversion de la liste,
              // scale -1 sur Android, scaleY -1 sur iOS). Ne pas ajouter de
              // transform ici : il remplace celui de la liste et, sur Android,
              // le texte s'affichait en miroir.
              <View style={{ flex: 1, justifyContent: 'center' }}>
                <Text style={styles.emptyText}>{'C’est un match ! Envoie le premier message.'}</Text>
              </View>
            }
            renderItem={({ item, index: shown }) => {
              // Indice dans l'ordre chronologique (la liste est inversée).
              const index = messages.length - 1 - shown;
              const prev = index > 0 ? messages[index - 1] : null;
              const next = index < messages.length - 1 ? messages[index + 1] : null;
              const at = (m: Message) => new Date(m.created_at).getTime();
              // Repère horaire : nouveau jour, ou plus d'une heure de silence.
              const breaks = (a: Message, b: Message) =>
                !sameDay(a.created_at, b.created_at) || at(b) - at(a) > TIME_GAP_MS;
              const stamp = !prev || breaks(prev, item) ? formatStamp(item.created_at) : null;
              // Grappe : même personne, sans repère entre deux, à moins de 10 min.
              const joinsPrev =
                !!prev &&
                !stamp &&
                prev.sender_id === item.sender_id &&
                at(item) - at(prev) < GROUP_GAP_MS;
              const joinsNext =
                !!next &&
                !breaks(item, next) &&
                next.sender_id === item.sender_id &&
                at(next) - at(item) < GROUP_GAP_MS;
              const pos: GroupPos = joinsPrev
                ? joinsNext
                  ? 'middle'
                  : 'last'
                : joinsNext
                  ? 'first'
                  : 'single';
              const mine = item.sender_id === myId;
              const repliedIndex = item.reply_to_id ? byId.get(item.reply_to_id) : undefined;
              const replied = repliedIndex !== undefined ? messages[repliedIndex] : null;
              // L'état ne s'écrit que sous mon dernier message, s'il clôt le fil.
              const status =
                mine && item.id === lastMineId
                  ? item.pending
                    ? 'pending'
                    : item.read_at
                      ? 'seen'
                      : 'sent'
                  : null;
              return (
                <MessageRow
                  item={item}
                  mine={mine}
                  stamp={stamp}
                  pos={pos}
                  msgReactions={reactions[item.id] ?? EMPTY_REACTIONS}
                  status={status}
                  otherName={name}
                  onLongPress={openMsgAction}
                  onOpenImage={openImage}
                  replied={replied}
                  repliedMine={!!replied && replied.sender_id === myId}
                  onReply={startReply}
                  onOpenQuote={openQuote}
                  onCallBack={canCall ? callPeer : undefined}
                  onReport={
                    !mine && item.kind === 'text' && !item.deleted_at && CONTACT_RE.test(item.content)
                      ? askReport
                      : undefined
                  }
                />
              );
            }}
          />
          {/* Remonté loin dans l'historique : un bouton rond ramène aux
              derniers messages, avec le nombre de nouveaux arrivés entre-temps. */}
          {showJump && (
            <Pressable
              onPress={jumpToLatest}
              style={({ pressed }) => [styles.jumpBtn, pressed && { transform: [{ scale: 0.94 }] }]}
              accessibilityRole="button"
              accessibilityLabel={
                newBelow > 0 ? `${newBelow} nouveaux messages, aller en bas` : 'Aller aux derniers messages'
              }
            >
              <Ionicons name="chevron-down" size={22} color={colors.text} />
              {newBelow > 0 && (
                <View style={styles.jumpBadge}>
                  <Text style={styles.jumpBadgeText}>{newBelow > 99 ? '99+' : newBelow}</Text>
                </View>
              )}
            </Pressable>
          )}
          </View>
        )}

        <View>
          {locked === null ? null : locked ? (
            // Aucun composeur, aucun bouton média, aucun micro : il n'y a rien
            // à rouvrir tant que la personne n'a pas répondu.
            <View style={styles.lockedNotice}>
              <Ionicons name="paper-plane-outline" size={18} color={colors.textMuted} />
              <Text style={styles.lockedNoticeText}>
                Ton message est parti. Tu pourras écrire à nouveau dès que{' '}
                {name ?? 'cette personne'} aura répondu.
              </Text>
            </View>
          ) : recording ? (
            <View style={styles.composer}>
              <View style={styles.recordingPill}>
                <RecordingDot />
                <Text style={styles.recordingTimer}>{formatSeconds(recordSecs)}</Text>
                <Text style={styles.recordingLabel} numberOfLines={1}>
                  {MAX_VOICE_SECS - recordSecs <= 10
                    ? `Envoi automatique dans ${MAX_VOICE_SECS - recordSecs} s`
                    : 'Note vocale, 1 min max'}
                </Text>
              </View>
              <Pressable
                style={styles.cancelBtn}
                onPress={cancelRecording}
                pressRetentionOffset={KEYBOARD_PRESS_RETENTION}
                hitSlop={6}
              >
                <Ionicons name="trash-outline" size={20} color={colors.danger} />
              </Pressable>
              <Pressable
                style={styles.sendBtn}
                onPress={sendRecording}
                pressRetentionOffset={KEYBOARD_PRESS_RETENTION}
                hitSlop={6}
              >
                <Ionicons name="paper-plane" size={20} color={colors.textOnAccent} />
              </Pressable>
            </View>
          ) : (
            <ChatComposer
              sendingMedia={sendingMedia}
              onSendText={sendText}
              onPickMedia={pickAndSendMedia}
              onStartRecording={startRecording}
              replyTo={replyTo}
              replyName={
                replyTo ? (replyTo.sender_id === myId ? 'toi' : (name ?? 'ce message')) : ''
              }
              onCancelReply={cancelReply}
              editing={editing}
              onSubmitEdit={submitEdit}
              onCancelEdit={cancelEdit}
              onTyping={sendTyping}
            />
          )}
        </View>
      </KeyboardAvoidingView>

      <ActionSheet visible={menuOpen} actions={menuActions} onClose={() => setMenuOpen(false)} />
      <ActionSheet
        visible={confirm !== null}
        title={confirm?.title}
        message={confirm?.message}
        actions={confirm?.actions ?? []}
        cancelLabel="Annuler"
        onClose={() => setConfirm(null)}
      />

      <ReportModal
        visible={reporting}
        name={name ?? null}
        onSubmit={submitReport}
        onCancel={() => setReporting(false)}
      />

      {/* Profil de l'autre personne, accessible depuis l'en-tête */}
      <ProfileDetailModal
        profile={profileView}
        onClose={() => setProfileView(null)}
        inConversation
      />

      {/* Appui long sur un message : réagir ou supprimer. Le menu s'ouvre
          collé à la bulle touchée, sur un voile léger qui laisse le message
          bien lisible : les réactions juste au-dessus, la suppression juste
          en dessous (ou l'inverse si la bulle touche le haut ou le bas de
          l'écran). Toucher à côté referme. */}
      <MessageActionMenu
        visible={msgAction !== null}
        rect={msgRect}
        mine={msgAction?.sender_id === myId}
        canReact={!!msgAction && !msgAction.deleted_at && !msgAction.pending}
        canCopy={!!msgAction && !msgAction.deleted_at && msgAction.kind === 'text'}
        canEdit={
          !!msgAction &&
          msgAction.sender_id === myId &&
          msgAction.kind === 'text' &&
          !msgAction.deleted_at &&
          !msgAction.pending &&
          msgAction.id > 0
        }
        canDelete={
          !!msgAction && msgAction.sender_id === myId && !msgAction.deleted_at && msgAction.id > 0
        }
        onReact={pickReaction}
        onCopy={copyMessage}
        onEdit={startEdit}
        onDelete={confirmDeleteMessage}
        onClose={() => setMsgAction(null)}
      />

      {/* Photo en plein écran : la même galerie que sur les profils. */}
      <PhotoViewer uris={fullImage ? [fullImage] : null} onClose={() => setFullImage(null)} />
    </SafeAreaView>
  );
}
