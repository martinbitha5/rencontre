// Écran d'appel audio ou vidéo (Agora, migration 110).
//
// Une seule page pour les deux côtés :
// - appelant : « Appel en cours… » (sa caméra en fond pour un appel vidéo),
//   il est déjà connecté au canal Agora pendant la sonnerie, si bien que
//   l'image arrive dès que l'autre décroche ;
// - appelé : photo de l'appelant, boutons Refuser / Accepter, vibration ;
// - en ligne : image de l'autre en plein écran, la sienne en vignette,
//   chronomètre, micro, caméra, haut-parleur, retourner la caméra, raccrocher.
//
// L'état fait foi côté serveur (table calls, temps réel) : l'écran suit
// les changements (décroché, refusé, manqué, terminé) et se ferme de lui-même
// à la fin. Le jeton Agora vient de la fonction agora-token.
import { Ionicons } from '@expo/vector-icons';
import { requestRecordingPermissionsAsync } from 'expo-audio';
import { Camera } from 'expo-camera';
import { useKeepAwake } from 'expo-keep-awake';
import { useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, Vibration, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { IRtcEngine } from 'react-native-agora';
import { markCallOpened } from '@/components/IncomingCallListener';
import { Photo } from '@/components/Photo';
import { showToast } from '@/components/TopToast';
import { useRouter } from '@/hooks/useRouter';
import { useAuth } from '@/providers/auth';
import { getProfileView } from '@/services/api';
import { track } from '@/services/analytics';
import {
  answerCall,
  CallTokenError,
  endCall,
  fetchCallToken,
  formatCallClock,
  getCall,
  RING_SECONDS,
  type Call,
  type CallStatus,
} from '@/services/calls';
import { realtimeChannel } from '@/services/supabase';
import { restAudioSession } from '@/utils/audioSession';
import { haptic } from '@/utils/haptics';
import { safeBack } from '@/utils/safeBack';
import { loadAgora } from './agora';
import { ZolaCall } from '../../../modules/zola-call';


const FINAL: CallStatus[] = ['declined', 'missed', 'ended'];
// Temps d'affichage du message de fin avant de refermer l'écran.
const CLOSE_AFTER_MS = 1400;
// Appel que le serveur ne laisse pas passer (jeton refusé « unavailable ») :
// l'écran sonne comme d'habitude puis s'arrête comme un appel sans réponse,
// entre 12 et 20 secondes après le lancement. Aucun message particulier.
const SILENT_RING_MIN_MS = 12_000;
const SILENT_RING_SPREAD_MS = 8_000;
// Vidéo plafonnée en HD (640 x 360) : chaque minute vidéo est décomptée au
// tarif HD d'Agora (4 unités par participant), jamais au tarif Full HD. Le
// tarif dépend de la taille de l'image reçue, pas du nombre d'images par
// seconde : 24 i/s (au lieu de 15 jusqu'au 18/12/2026) rend l'image fluide
// pour le même prix. Quand le réseau faiblit, Agora baisse la netteté et
// garde la cadence (degradationPreference posé au démarrage, l'énum vient
// du module natif chargé à la demande).
const VIDEO_ENCODER = { dimensions: { width: 640, height: 360 }, frameRate: 24, bitrate: 0 };
// Réseau jugé faible à partir de la note Agora « Bad » (4 sur 6), deux
// relevés de suite (un relevé toutes les 2 s) pour ne pas clignoter ; il
// redevient correct dès un relevé à « Poor » (3) ou mieux.
const WEAK_QUALITY = 4;
const WEAK_STREAK = 2;
const NETWORK_NAMES: Record<number, string> = {
  [-1]: 'unknown',
  0: 'disconnected',
  1: 'lan',
  2: 'wifi',
  3: '2g',
  4: '3g',
  5: '4g',
  6: '5g',
};

// Relevés de qualité cumulés pendant l'appel, envoyés avec call_finished.
type QualityLog = {
  network: string;
  worst: number;
  weakTicks: number;
  maxLoss: number;
  rttSum: number;
  rttCount: number;
  audioFrozen: number;
  videoFrozen: number;
};
const emptyQuality = (): QualityLog => ({
  network: 'unknown',
  worst: 0,
  weakTicks: 0,
  maxLoss: 0,
  rttSum: 0,
  rttCount: 0,
  audioFrozen: 0,
  videoFrozen: 0,
});
// Vibration de l'appel entrant, répétée tant que ça sonne.
const RING_PATTERN = [0, 900, 1100];

type Phase = 'loading' | 'ringing' | 'connecting' | 'connected' | 'ended';

function endLabel(status: CallStatus, mineIsCaller: boolean): string {
  if (status === 'declined') return 'Appel refusé';
  if (status === 'missed') return mineIsCaller ? 'Pas de réponse' : 'Appel manqué';
  return 'Appel terminé';
}

export default function CallScreen() {
  useKeepAwake();
  const params = useLocalSearchParams<{ callId: string; answer?: string }>();
  const callId = typeof params.callId === 'string' ? params.callId : '';
  // Bouton « Répondre » de la notification d'appel Android : on décroche dès
  // que l'appel est chargé.
  const answerOnOpen = params.answer === '1';
  // Ouvert par la notification : l'écoute des appels entrants ne le rouvre pas.
  // L'écran prend le relais de la notification d'appel Android (sa sonnerie
  // s'arrête, l'écran sonne lui-même) et s'affiche par-dessus l'écran
  // verrouillé le temps de l'appel.
  useEffect(() => {
    if (!callId) return;
    markCallOpened(callId);
    ZolaCall.cancelIncomingCall(callId);
    ZolaCall.setShowOnLockScreen(true);
    return () => {
      ZolaCall.setShowOnLockScreen(false);
      ZolaCall.stopRingtone();
      ZolaCall.stopRingback();
    };
  }, [callId]);
  const router = useRouter();
  const { session } = useAuth();
  const myId = session?.user.id;

  const [call, setCall] = useState<Call | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [endText, setEndText] = useState<string | null>(null);
  const [peer, setPeer] = useState<{ name?: string; photo?: string }>({});
  const [remoteUid, setRemoteUid] = useState<number | null>(null);
  const [remoteVideoOn, setRemoteVideoOn] = useState(true);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [connectedAt, setConnectedAt] = useState<number | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [joined, setJoined] = useState(false);
  // Qui a une connexion faible en ce moment : moi, l'autre, ou personne.
  const [weakNet, setWeakNet] = useState<'me' | 'peer' | null>(null);

  const engineRef = useRef<IRtcEngine | null>(null);
  const finishedRef = useRef(false);
  const closingRef = useRef(false);
  const joiningRef = useRef(false);
  const silentRef = useRef(false);
  const silentTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const callRef = useRef<Call | null>(null);
  const connectedAtRef = useRef<number | null>(null);
  const qualityRef = useRef<QualityLog>(emptyQuality());
  useEffect(() => {
    callRef.current = call;
  }, [call]);
  useEffect(() => {
    connectedAtRef.current = connectedAt;
  }, [connectedAt]);

  const isCaller = !!call && call.caller_id === myId;
  const video = call?.video ?? true;

  const close = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    setTimeout(() => safeBack(router), CLOSE_AFTER_MS);
  }, [router]);

  // Coupe le moteur Agora (canal, caméra, micro) et rend la session audio.
  const teardown = useCallback(() => {
    Vibration.cancel();
    ZolaCall.stopRingtone();
    ZolaCall.stopRingback();
    if (silentTimerRef.current) {
      clearTimeout(silentTimerRef.current);
      silentTimerRef.current = null;
    }
    const engine = engineRef.current;
    engineRef.current = null;
    if (engine) {
      try {
        engine.leaveChannel();
        engine.release();
      } catch {
        // moteur déjà libéré
      }
      restAudioSession();
    }
  }, []);

  // Fin d'appel, une seule fois quelle qu'en soit la cause.
  const finish = useCallback(
    (status: CallStatus) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      teardown();
      const c = callRef.current;
      // Tonalité de fin : « occupé » chez l'appelant refusé ou sans réponse,
      // un bip quand une conversation se termine.
      if (c && c.caller_id === myId && (status === 'declined' || status === 'missed')) {
        ZolaCall.playEndTone(true);
      } else if (status === 'ended' && connectedAtRef.current) {
        ZolaCall.playEndTone(false);
      }
      if (c) {
        const at = connectedAtRef.current;
        const secs = at ? Math.round((Date.now() - at) / 1000) : 0;
        const q = qualityRef.current;
        track('call_finished', {
          video: c.video,
          status,
          seconds: secs,
          ...(secs > 0 && {
            network: q.network,
            worst_quality: q.worst,
            weak_seconds: q.weakTicks * 2,
            max_loss_pct: q.maxLoss,
            avg_rtt_ms: q.rttCount ? Math.round(q.rttSum / q.rttCount) : 0,
            audio_frozen_pct: q.audioFrozen,
            video_frozen_pct: c.video ? q.videoFrozen : 0,
          }),
        });
      }
      setEndText(endLabel(status, !!c && c.caller_id === myId));
      setPhase('ended');
      close();
    },
    [teardown, close, myId],
  );

  const hangUp = useCallback(async () => {
    haptic.impact();
    const status = await endCall(callId);
    finish(status ?? 'ended');
  }, [callId, finish]);

  // Démarre Agora et rejoint le canal de l'appel.
  const join = useCallback(
    async (c: Call) => {
      if (joiningRef.current || engineRef.current || finishedRef.current || silentRef.current) return;
      joiningRef.current = true;
      try {
        const agora = loadAgora();
        if (!agora) {
          showToast({ tone: 'error', text: 'Les appels ne marchent pas dans cette version de l’app.' });
          await endCall(c.id);
          finish('ended');
          return;
        }

        const mic = await requestRecordingPermissionsAsync();
        const cam = c.video ? await Camera.requestCameraPermissionsAsync() : { granted: true };
        if (!mic.granted || !cam.granted) {
          showToast({
            tone: 'error',
            text: c.video
              ? 'Autorise le micro et l’appareil photo pour les appels vidéo.'
              : 'Autorise le micro pour les appels.',
          });
          await endCall(c.id);
          finish('ended');
          return;
        }

        const creds = await fetchCallToken(c.id);
        if (finishedRef.current) return;

        const engine = agora.createAgoraRtcEngine();
        engine.initialize({
          appId: creds.app_id,
          channelProfile: agora.ChannelProfileType.ChannelProfileCommunication,
        });
        qualityRef.current = emptyQuality();
        // Séries de relevés faibles, pour moi (uid 0) et pour l'autre.
        const streak = { me: 0, peer: 0 };
        engine.registerEventHandler({
          onJoinChannelSuccess: () => setJoined(true),
          onNetworkQuality: (_conn, uid, tx, rx) => {
            const isMe = uid === 0;
            if (!isMe && uid !== creds.peer_uid) return;
            const worst = Math.max(tx, rx);
            // 0 = pas encore mesuré, 6 = coupé : géré par l'état de connexion.
            if (worst === agora.QualityType.QualityUnknown || worst >= agora.QualityType.QualityDown) return;
            const q = qualityRef.current;
            if (connectedAtRef.current) {
              q.worst = Math.max(q.worst, worst);
              if (isMe && worst >= WEAK_QUALITY) q.weakTicks += 1;
            }
            const key = isMe ? 'me' : 'peer';
            streak[key] = worst >= WEAK_QUALITY ? streak[key] + 1 : 0;
            const meWeak = streak.me >= WEAK_STREAK;
            const peerWeak = streak.peer >= WEAK_STREAK;
            setWeakNet(meWeak ? 'me' : peerWeak ? 'peer' : null);
          },
          onRtcStats: (_conn, stats) => {
            if (!connectedAtRef.current) return;
            const q = qualityRef.current;
            q.maxLoss = Math.max(q.maxLoss, stats.txPacketLossRate ?? 0, stats.rxPacketLossRate ?? 0);
            if (stats.gatewayRtt) {
              q.rttSum += stats.gatewayRtt;
              q.rttCount += 1;
            }
          },
          // Taux de gel cumulés depuis l'arrivée de l'autre : le dernier
          // relevé vaut pour tout l'appel.
          onRemoteAudioStats: (_conn, stats) => {
            if (stats.uid === creds.peer_uid) qualityRef.current.audioFrozen = stats.frozenRate ?? 0;
          },
          onRemoteVideoStats: (_conn, stats) => {
            if (stats.uid === creds.peer_uid) qualityRef.current.videoFrozen = stats.frozenRate ?? 0;
          },
          onNetworkTypeChanged: (_conn, type) => {
            qualityRef.current.network = NETWORK_NAMES[type] ?? 'unknown';
          },
          onUserJoined: (_conn, uid) => {
            if (uid !== creds.peer_uid) return;
            setRemoteUid(uid);
            setConnectedAt((at) => at ?? Date.now());
            setPhase('connected');
            Vibration.cancel();
            ZolaCall.stopRingback();
          },
          onUserOffline: (_conn, uid) => {
            if (uid !== creds.peer_uid) return;
            // L'autre a raccroché ou perdu le réseau : l'appel s'arrête.
            endCall(c.id).then((s) => finish(s ?? 'ended'));
          },
          onUserMuteVideo: (_conn, uid, muted) => {
            if (uid === creds.peer_uid) setRemoteVideoOn(!muted);
          },
          onRemoteVideoStateChanged: (_conn, uid, state) => {
            if (uid !== creds.peer_uid) return;
            setRemoteVideoOn(state !== agora.RemoteVideoState.RemoteVideoStateStopped);
          },
          onTokenPrivilegeWillExpire: () => {
            // Le serveur prolonge l'appel bloc par bloc. S'il refuse, l'appel
            // s'arrête comme un appel terminé ; une simple coupure réseau
            // laisse Agora fermer la connexion à l'échéance du jeton.
            fetchCallToken(c.id)
              .then((t) => engineRef.current?.renewToken(t.token))
              .catch((err) => {
                const code = err instanceof CallTokenError ? err.code : 'error';
                if (code === 'unavailable' || code === 'not_allowed') {
                  endCall(c.id).then((s) => finish(s ?? 'ended'));
                }
              });
          },
          onConnectionStateChanged: (_conn, state) => {
            if (state === agora.ConnectionStateType.ConnectionStateFailed) {
              endCall(c.id).then((s) => finish(s ?? 'ended'));
            }
          },
        });
        if (c.video) {
          engine.enableVideo();
          // Réglages Agora pour l'appel vidéo à deux : délai réduit, meilleure
          // tenue sur réseau faible et sur téléphones modestes. À poser avant
          // de rejoindre le canal.
          engine.setVideoScenario(agora.VideoApplicationScenarioType.ApplicationScenario1v1);
          engine.setVideoEncoderConfiguration({
            ...VIDEO_ENCODER,
            degradationPreference: agora.DegradationPreference.MaintainFramerate,
          });
          engine.startPreview();
        } else {
          engine.disableVideo();
        }
        // Vidéo : haut-parleur ; audio : écouteur, comme un appel téléphonique.
        engine.setDefaultAudioRouteToSpeakerphone(c.video);
        setSpeakerOn(c.video);
        engineRef.current = engine;
        engine.joinChannel(creds.token, creds.channel, creds.uid, {
          clientRoleType: agora.ClientRoleType.ClientRoleBroadcaster,
          publishMicrophoneTrack: true,
          publishCameraTrack: c.video,
          autoSubscribeAudio: true,
          autoSubscribeVideo: c.video,
        });
      } catch (e) {
        const code = e instanceof CallTokenError ? e.code : 'error';
        if (code === 'unavailable') {
          // Rien n'a été ouvert chez Agora ni chez l'autre personne : on laisse
          // sonner encore un peu, puis fin « Pas de réponse ».
          silentRef.current = true;
          const delay = SILENT_RING_MIN_MS + Math.random() * SILENT_RING_SPREAD_MS;
          const left = new Date(c.created_at).getTime() + delay - Date.now();
          silentTimerRef.current = setTimeout(
            () => {
              silentTimerRef.current = null;
              endCall(c.id).then((s) => finish(s ?? 'missed'));
            },
            Math.max(0, left),
          );
          return;
        }
        if (code !== 'not_allowed') {
          showToast({
            tone: 'error',
            text:
              code === 'not_configured'
                ? 'Les appels ne sont pas encore disponibles.'
                : 'Impossible de lancer l’appel. Vérifie ta connexion.',
          });
        }
        const s = await endCall(c.id);
        finish(s ?? 'ended');
      } finally {
        joiningRef.current = false;
      }
    },
    [finish],
  );

  // Chargement de l'appel, puis suivi de son état en temps réel.
  useEffect(() => {
    if (!callId || !myId) return;
    let alive = true;
    getCall(callId)
      .then((c) => {
        if (!alive) return;
        if (!c || FINAL.includes(c.status)) {
          setEndText(c ? endLabel(c.status, c.caller_id === myId) : 'Appel terminé');
          finishedRef.current = true;
          setPhase('ended');
          close();
          return;
        }
        setCall(c);
        setPhase(c.status === 'accepted' ? 'connecting' : 'ringing');
        const otherId = c.caller_id === myId ? c.callee_id : c.caller_id;
        getProfileView(otherId)
          .then((p) => {
            if (alive && p) setPeer({ name: p.display_name ?? undefined, photo: p.photos?.[0]?.path });
          })
          .catch(() => {});
      })
      .catch(() => {
        if (!alive) return;
        setEndText('Appel introuvable');
        setPhase('ended');
        close();
      });

    const channel = realtimeChannel(`call:${callId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'calls', filter: `id=eq.${callId}` },
        (payload) => {
          const next = payload.new as Call;
          setCall(next);
          if (FINAL.includes(next.status)) finish(next.status);
          else if (next.status === 'accepted') setPhase((p) => (p === 'ringing' ? 'connecting' : p));
        },
      )
      .subscribe();
    return () => {
      alive = false;
      channel.unsubscribe();
    };
  }, [callId, myId, close, finish]);

  // Appelant : on rejoint le canal dès que ça sonne. Appelé : après avoir
  // décroché (le serveur ne signe pas le jeton avant).
  useEffect(() => {
    if (!call || finishedRef.current) return;
    if (call.caller_id === myId && (call.status === 'ringing' || call.status === 'accepted')) {
      join(call);
    } else if (call.callee_id === myId && call.status === 'accepted') {
      join(call);
    }
  }, [call, myId, join]);

  // Sonnerie : sonnerie du téléphone et vibration côté appelé, tonalité de
  // retour (« tuuu… tuuu… ») côté appelant, délai maximal des deux côtés.
  useEffect(() => {
    if (!call || call.status !== 'ringing') return;
    if (call.callee_id === myId) {
      Vibration.vibrate(RING_PATTERN, true);
      ZolaCall.startRingtone();
    } else if (call.caller_id === myId) {
      ZolaCall.startRingback();
    }
    const left = new Date(call.created_at).getTime() + RING_SECONDS * 1000 - Date.now();
    const t = setTimeout(
      () => {
        if (callRef.current?.status !== 'ringing') return;
        endCall(call.id).then((s) => finish(s ?? 'missed'));
      },
      Math.max(0, left),
    );
    return () => {
      clearTimeout(t);
      Vibration.cancel();
      ZolaCall.stopRingtone();
      ZolaCall.stopRingback();
    };
  }, [call, myId, finish]);

  // Chronomètre.
  useEffect(() => {
    if (!connectedAt || phase !== 'connected') return;
    const tick = () => setSeconds(Math.floor((Date.now() - connectedAt) / 1000));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [connectedAt, phase]);

  // Retour Android : on ne quitte pas un appel par erreur, il faut raccrocher.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => phase !== 'ended');
    return () => sub.remove();
  }, [phase]);

  // Écran quitté (navigation, fermeture) avec un appel encore ouvert.
  useEffect(
    () => () => {
      teardown();
      if (!finishedRef.current && callRef.current) endCall(callRef.current.id);
    },
    [teardown],
  );

  const accept = useCallback(async () => {
    if (!call) return;
    haptic.success();
    Vibration.cancel();
    ZolaCall.stopRingtone();
    setPhase('connecting');
    const res = await answerCall(call.id, true);
    track('call_answered', { video: call.video, accepted: true });
    if (res === 'accepted') {
      const next = { ...call, status: 'accepted' as const, answered_at: new Date().toISOString() };
      setCall(next);
    } else {
      finish(res === 'expired' ? 'missed' : 'ended');
    }
  }, [call, finish]);

  const decline = useCallback(async () => {
    if (!call) return;
    haptic.impact();
    ZolaCall.stopRingtone();
    track('call_answered', { video: call.video, accepted: false });
    await answerCall(call.id, false);
    finish('declined');
  }, [call, finish]);

  // Ouvert par « Répondre » : on décroche une seule fois, dès que l'appel
  // qui sonne est chargé.
  const autoAnsweredRef = useRef(false);
  useEffect(() => {
    if (!answerOnOpen || autoAnsweredRef.current) return;
    if (!call || call.callee_id !== myId || call.status !== 'ringing') return;
    // Décroché différé d'un tour : l'écran finit de s'afficher d'abord.
    const t = setTimeout(() => {
      autoAnsweredRef.current = true;
      accept();
    }, 0);
    return () => clearTimeout(t);
  }, [answerOnOpen, call, myId, accept]);

  const toggleMic = () => {
    const next = !micOn;
    engineRef.current?.muteLocalAudioStream(!next);
    setMicOn(next);
    haptic.select();
  };
  const toggleCam = () => {
    const next = !camOn;
    engineRef.current?.enableLocalVideo(next);
    engineRef.current?.muteLocalVideoStream(!next);
    setCamOn(next);
    haptic.select();
  };
  const toggleSpeaker = () => {
    const next = !speakerOn;
    engineRef.current?.setEnableSpeakerphone(next);
    setSpeakerOn(next);
    haptic.select();
  };
  const flipCam = () => {
    engineRef.current?.switchCamera();
    haptic.select();
  };

  const agora = loadAgora();
  const incomingRinging = phase === 'ringing' && !!call && !isCaller;
  const showRemoteVideo = video && phase === 'connected' && remoteUid !== null && remoteVideoOn && !!agora;
  const showLocalFull = video && camOn && !!agora && joined && !showRemoteVideo && phase !== 'ended';
  const showLocalPip = video && camOn && !!agora && joined && showRemoteVideo;

  const status =
    phase === 'ended'
      ? endText
      : phase === 'loading'
        ? ''
        : phase === 'connected'
          ? formatCallClock(seconds)
          : incomingRinging
            ? video
              ? 'Appel vidéo entrant'
              : 'Appel audio entrant'
            : phase === 'connecting'
              ? 'Connexion…'
              : 'Appel en cours…';

  const avatar = peer.photo ? (
    <Photo path={peer.photo} variant="full" style={styles.avatar} contentFit="cover" contentPosition="top" />
  ) : (
    <View style={[styles.avatar, styles.avatarFallback]}>
      <Text style={styles.avatarLetter}>{peer.name?.[0]?.toUpperCase() ?? ''}</Text>
    </View>
  );

  const RtcSurfaceView = agora?.RtcSurfaceView;

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      {/* Fond : image de l'autre, ou ma caméra pendant la sonnerie d'un appel
          vidéo, ou la photo floutée de l'autre. */}
      {showRemoteVideo && RtcSurfaceView ? (
        <RtcSurfaceView style={StyleSheet.absoluteFill} canvas={{ uid: remoteUid! }} />
      ) : showLocalFull && RtcSurfaceView ? (
        <RtcSurfaceView style={StyleSheet.absoluteFill} canvas={{ uid: 0 }} />
      ) : peer.photo ? (
        <>
          <Photo path={peer.photo} variant="full" style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={40} />
          <View style={[StyleSheet.absoluteFill, styles.dim]} />
        </>
      ) : null}

      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.top}>
          {!showRemoteVideo && avatar}
          <Text style={styles.name} numberOfLines={1}>
            {peer.name ?? ''}
          </Text>
          <Text style={styles.status}>{status}</Text>
          {phase === 'connected' && video && !remoteVideoOn && (
            <Text style={styles.hint}>Caméra coupée</Text>
          )}
          {phase === 'connected' && weakNet && (
            <View style={styles.weak} accessibilityLiveRegion="polite">
              <Ionicons name="cellular-outline" size={15} color="#fff" />
              <Text style={styles.weakText}>
                {weakNet === 'me'
                  ? 'Ta connexion est faible'
                  : `La connexion de ${peer.name ?? 'ton correspondant'} est faible`}
              </Text>
              {/* Couper sa caméra libère du débit : le son passe mieux. */}
              {weakNet === 'me' && video && camOn && (
                <Pressable onPress={toggleCam} hitSlop={8} accessibilityRole="button">
                  <Text style={styles.weakAction}>Couper ma caméra</Text>
                </Pressable>
              )}
            </View>
          )}
        </View>

        {showLocalPip && RtcSurfaceView && (
          <View style={styles.pip}>
            <RtcSurfaceView style={StyleSheet.absoluteFill} canvas={{ uid: 0 }} zOrderMediaOverlay />
          </View>
        )}

        <View style={styles.bottom}>
          {incomingRinging ? (
            <View style={styles.answerRow}>
              <RoundButton icon="close" label="Refuser" tone="danger" onPress={decline} big />
              <RoundButton icon={video ? 'videocam' : 'call'} label="Accepter" tone="accept" onPress={accept} big />
            </View>
          ) : phase === 'ended' || phase === 'loading' ? null : (
            <>
              <View style={styles.controlsRow}>
                <RoundButton
                  icon={micOn ? 'mic' : 'mic-off'}
                  label={micOn ? 'Micro' : 'Muet'}
                  active={!micOn}
                  onPress={toggleMic}
                />
                {video && (
                  <RoundButton
                    icon={camOn ? 'videocam' : 'videocam-off'}
                    label="Caméra"
                    active={!camOn}
                    onPress={toggleCam}
                  />
                )}
                {video ? (
                  <RoundButton icon="camera-reverse" label="Retourner" onPress={flipCam} disabled={!camOn} />
                ) : (
                  <RoundButton
                    icon={speakerOn ? 'volume-high' : 'volume-medium'}
                    label="Haut-parleur"
                    active={speakerOn}
                    onPress={toggleSpeaker}
                  />
                )}
              </View>
              <RoundButton icon="call" label="Raccrocher" tone="danger" onPress={hangUp} big rotateIcon />
            </>
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}

function RoundButton({
  icon,
  label,
  onPress,
  tone,
  active,
  big,
  disabled,
  rotateIcon,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  onPress: () => void;
  tone?: 'danger' | 'accept';
  active?: boolean;
  big?: boolean;
  disabled?: boolean;
  rotateIcon?: boolean;
}) {
  const size = big ? 72 : 60;
  return (
    <View style={styles.btnWrap}>
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={({ pressed }) => [
          styles.btn,
          { width: size, height: size, borderRadius: size / 2 },
          tone === 'danger' && styles.btnDanger,
          tone === 'accept' && styles.btnAccept,
          active && styles.btnActive,
          disabled && { opacity: 0.4 },
          pressed && { transform: [{ scale: 0.94 }] },
        ]}
      >
        <Ionicons
          name={icon}
          size={big ? 32 : 26}
          color={active ? '#111' : '#fff'}
          style={rotateIcon ? { transform: [{ rotate: '135deg' }] } : undefined}
        />
      </Pressable>
      <Text style={styles.btnLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0d0b12' },
  dim: { backgroundColor: 'rgba(13,11,18,0.55)' },
  safe: { flex: 1, justifyContent: 'space-between' },
  top: { alignItems: 'center', paddingTop: 48, paddingHorizontal: 24 },
  avatar: { width: 112, height: 112, borderRadius: 56, marginBottom: 18 },
  avatarFallback: { backgroundColor: '#2a2533', alignItems: 'center', justifyContent: 'center' },
  avatarLetter: { color: '#fff', fontSize: 42, fontWeight: '700' },
  name: {
    color: '#fff',
    fontSize: 28,
    fontWeight: '700',
    textShadowColor: 'rgba(0,0,0,0.4)',
    textShadowRadius: 6,
  },
  status: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 16,
    marginTop: 6,
    fontVariant: ['tabular-nums'],
    textShadowColor: 'rgba(0,0,0,0.4)',
    textShadowRadius: 6,
  },
  hint: { color: 'rgba(255,255,255,0.7)', fontSize: 14, marginTop: 8 },
  weak: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
    marginTop: 12,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  weakText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  weakAction: { color: '#fff', fontSize: 14, fontWeight: '800', textDecorationLine: 'underline' },
  pip: {
    position: 'absolute',
    right: 16,
    top: 96,
    width: 108,
    height: 160,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#000',
  },
  bottom: { alignItems: 'center', paddingBottom: 28, gap: 28 },
  controlsRow: { flexDirection: 'row', justifyContent: 'center', gap: 28 },
  answerRow: { flexDirection: 'row', justifyContent: 'space-between', width: '72%' },
  btnWrap: { alignItems: 'center', gap: 8 },
  btn: { backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  btnDanger: { backgroundColor: '#e5484d' },
  btnAccept: { backgroundColor: '#22c55e' },
  btnActive: { backgroundColor: '#fff' },
  btnLabel: { color: 'rgba(255,255,255,0.9)', fontSize: 13 },
});
