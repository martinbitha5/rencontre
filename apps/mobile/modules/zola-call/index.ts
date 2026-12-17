// Module natif Android des appels (modules/zola-call, 17/12/2026) :
// notification d'appel entrant qui sonne, plein écran, Répondre / Refuser,
// tonalité de retour chez l'appelant, sonnerie dans l'écran d'appel.
// Absent sur iOS, sur le web, dans Expo Go et dans les builds d'avant le 20 :
// chaque fonction devient alors sans effet.
import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

export type IncomingCallOptions = {
  callId: string;
  callerName: string;
  video: boolean;
  avatarUrl?: string | null;
  declineUrl?: string | null;
  apiKey?: string | null;
  declineToken?: string | null;
  timeoutMs?: number;
};

type ZolaCallNative = {
  showIncomingCall(options: IncomingCallOptions): Promise<boolean>;
  cancelIncomingCall(callId: string): void;
  startRingback(): void;
  stopRingback(): void;
  playEndTone(busy: boolean): void;
  startRingtone(): void;
  stopRingtone(): void;
  setShowOnLockScreen(show: boolean): void;
  canUseFullScreenIntent(): boolean;
  openFullScreenIntentSettings(): void;
};

const native: ZolaCallNative | null =
  Platform.OS === 'android' ? requireOptionalNativeModule<ZolaCallNative>('ZolaCall') : null;

function safe(fn: () => void): void {
  try {
    fn();
  } catch {
    // jamais bloquant : un son manqué ne doit pas casser l'appel
  }
}

export const ZolaCall = {
  available: !!native,
  showIncomingCall: async (options: IncomingCallOptions): Promise<boolean> => {
    if (!native) return false;
    try {
      return await native.showIncomingCall(options);
    } catch {
      return false;
    }
  },
  cancelIncomingCall: (callId: string) => safe(() => native?.cancelIncomingCall(callId)),
  startRingback: () => safe(() => native?.startRingback()),
  stopRingback: () => safe(() => native?.stopRingback()),
  playEndTone: (busy: boolean) => safe(() => native?.playEndTone(busy)),
  startRingtone: () => safe(() => native?.startRingtone()),
  stopRingtone: () => safe(() => native?.stopRingtone()),
  setShowOnLockScreen: (show: boolean) => safe(() => native?.setShowOnLockScreen(show)),
  canUseFullScreenIntent: (): boolean => {
    if (!native) return true;
    try {
      return native.canUseFullScreenIntent();
    } catch {
      return true;
    }
  },
  openFullScreenIntentSettings: () => safe(() => native?.openFullScreenIntentSettings()),
};
