// Appel entrant reçu app fermée ou en arrière-plan (Android, migration 114).
//
// Le serveur envoie un message de données silencieux (sans titre ni texte).
// expo-notifications le remet à cette tâche, même app tuée : elle démarre le
// JavaScript en arrière-plan et affiche l'appel avec le module natif
// zola-call (sonnerie du téléphone en boucle, plein écran, Répondre /
// Refuser). call_cancel arrête la sonnerie quand l'appelant raccroche.
//
// Ce fichier est importé tout en haut de index.ts : la tâche doit être
// définie dès le chargement du bundle, avant tout écran. Il reste léger
// exprès (pas de client Supabase) : il tourne aussi dans le JavaScript sans
// interface lancé pour une seule notification.
import * as TaskManager from 'expo-task-manager';
import { AppState, Platform } from 'react-native';
import { ZolaCall } from '../../modules/zola-call';
import { IS_EXPO_GO } from '@/utils/expoGo';

export const CALL_TASK = 'zola-incoming-call';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const SUPABASE_KEY = process.env.EXPO_PUBLIC_SUPABASE_KEY ?? '';

type CallData = {
  type?: string;
  call_id?: string;
  caller_name?: string;
  caller_photo?: string;
  video?: string | boolean;
  decline_token?: string;
};

// Android : les champs du message arrivent soit dans data.dataString (JSON
// posé par le service Expo), soit à plat dans data.
function readData(payload: unknown): CallData | null {
  const data = (payload as { data?: Record<string, unknown> } | undefined)?.data;
  if (!data || typeof data !== 'object') return null;
  const raw = data.dataString ?? data.body;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed as CallData;
    } catch {
      // pas du JSON : on lit les champs à plat
    }
  }
  return data as CallData;
}

// Photo entière plutôt que la miniature : la miniature manque sur certains
// anciens comptes. Le module natif la réduit.
function photoUrl(path: string | undefined): string | null {
  if (!path || !SUPABASE_URL) return null;
  if (path.startsWith('https://')) return path;
  return `${SUPABASE_URL}/storage/v1/object/public/photos/${path
    .split('/')
    .map(encodeURIComponent)
    .join('/')}`;
}

export async function handleCallPush(payload: unknown): Promise<void> {
  const data = readData(payload);
  if (!data?.call_id) return;

  if (data.type === 'call_cancel') {
    ZolaCall.cancelIncomingCall(data.call_id);
    return;
  }
  if (data.type !== 'incoming_call') return;
  // App ouverte : l'écran d'appel s'ouvre déjà de lui-même
  // (IncomingCallListener) et sonne lui-même.
  if (AppState.currentState === 'active') return;

  await ZolaCall.showIncomingCall({
    callId: data.call_id,
    callerName: data.caller_name ?? '',
    video: data.video === true || data.video === 'true',
    avatarUrl: photoUrl(data.caller_photo),
    declineUrl: SUPABASE_URL ? `${SUPABASE_URL}/rest/v1/rpc/decline_call_with_token` : null,
    apiKey: SUPABASE_KEY || null,
    declineToken: data.decline_token ?? null,
    timeoutMs: 45_000,
  });
}

let defined = false;
if (Platform.OS === 'android' && !IS_EXPO_GO && ZolaCall.available) {
  try {
    TaskManager.defineTask(CALL_TASK, async ({ data, error }) => {
      if (error) return;
      try {
        await handleCallPush(data);
      } catch {
        // une notification d'appel ratée ne doit rien casser d'autre
      }
    });
    defined = true;
  } catch {
    defined = false;
  }
}

/**
 * Branche la tâche sur les notifications reçues. Renvoie vrai si ce
 * téléphone sait afficher un appel entrant : l'app le dit alors au serveur
 * (push_tokens.android_calls), qui lui envoie le format silencieux.
 */
export async function registerCallTask(): Promise<boolean> {
  if (!defined) return false;
  try {
    const Notifications = await import('expo-notifications');
    await Notifications.registerTaskAsync(CALL_TASK);
    return true;
  } catch {
    return false;
  }
}
