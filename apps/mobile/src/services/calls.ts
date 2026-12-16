// Appels audio et vidéo de la discussion (Agora, migration 110).
//
// Le client initie, décroche et raccroche ; le serveur garde l'état de
// l'appel (table calls) et signe le jeton Agora (fonction Edge agora-token).
// La voix et l'image passent par Agora, jamais par nos serveurs.
import { supabase } from '@/services/supabase';
import { track } from '@/services/analytics';

export type CallStatus = 'ringing' | 'accepted' | 'declined' | 'missed' | 'ended';

export interface Call {
  id: string;
  match_id: string;
  caller_id: string;
  callee_id: string;
  video: boolean;
  status: CallStatus;
  created_at: string;
  answered_at: string | null;
  ended_at: string | null;
}

export interface CallToken {
  app_id: string;
  token: string;
  channel: string;
  uid: number;
  peer_uid: number;
  expires_in: number;
}

// Même délai que le serveur (call_ring_seconds) : au-delà, l'appel est manqué.
export const RING_SECONDS = 45;

export type StartCallResult =
  | { status: 'ok'; callId: string }
  | { status: 'busy' | 'not_allowed' | 'rate_limited' | 'error' };

export async function startCall(matchId: string, video: boolean): Promise<StartCallResult> {
  const { data, error } = await supabase.rpc('start_call', { p_match_id: matchId, p_video: video });
  if (error) {
    track('call_started', { video, outcome: 'error' });
    return { status: 'error' };
  }
  const res = data as { status: string; call_id?: string };
  if (res.status === 'ok' && res.call_id) {
    track('call_started', { video, outcome: 'ok' });
    return { status: 'ok', callId: res.call_id };
  }
  const status = (['busy', 'not_allowed', 'rate_limited'].includes(res.status)
    ? res.status
    : 'error') as 'busy' | 'not_allowed' | 'rate_limited' | 'error';
  track('call_started', { video, outcome: status });
  return { status };
}

export async function answerCall(
  callId: string,
  accept: boolean,
): Promise<'accepted' | 'declined' | 'expired' | 'not_allowed' | 'error'> {
  const { data, error } = await supabase.rpc('answer_call', { p_call_id: callId, p_accept: accept });
  if (error) return 'error';
  return (data as { status: 'accepted' | 'declined' | 'expired' | 'not_allowed' }).status;
}

// Raccrocher. Sans effet si l'appel est déjà clos ; renvoie son statut final.
export async function endCall(callId: string): Promise<CallStatus | null> {
  const { data, error } = await supabase.rpc('end_call', { p_call_id: callId });
  if (error) return null;
  const status = (data as { status: string }).status;
  return status === 'not_allowed' ? null : (status as CallStatus);
}

export async function getCall(callId: string): Promise<Call | null> {
  const { data, error } = await supabase
    .from('calls')
    .select('id, match_id, caller_id, callee_id, video, status, created_at, answered_at, ended_at')
    .eq('id', callId)
    .maybeSingle();
  if (error) throw error;
  return (data as Call | null) ?? null;
}

// Appel entrant encore en train de sonner (application rouverte pendant la
// sonnerie, notification manquée) : le plus récent, s'il y en a un.
export async function getRingingIncoming(myId: string): Promise<Call | null> {
  const since = new Date(Date.now() - RING_SECONDS * 1000).toISOString();
  const { data } = await supabase
    .from('calls')
    .select('id, match_id, caller_id, callee_id, video, status, created_at, answered_at, ended_at')
    .eq('callee_id', myId)
    .eq('status', 'ringing')
    .gt('created_at', since)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as Call | null) ?? null;
}

export class CallTokenError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

export async function fetchCallToken(callId: string): Promise<CallToken> {
  const { data, error } = await supabase.functions.invoke('agora-token', {
    body: { call_id: callId },
  });
  if (error || !data?.token) {
    let code = 'error';
    try {
      const ctx = (error as { context?: Response } | null)?.context;
      const body = ctx ? await ctx.json() : null;
      if (body?.error) code = body.error;
    } catch {
      // corps illisible : erreur générique
    }
    throw new CallTokenError(code);
  }
  return data as CallToken;
}

// Trace d'appel dans la discussion (message kind 'call') :
// media_path = call/<id>/<audio|video>/<statut>/<secondes>.
export interface CallTrace {
  callId: string;
  video: boolean;
  status: 'ended' | 'declined' | 'missed';
  seconds: number;
}

export function parseCallTrace(mediaPath: string | null): CallTrace | null {
  if (!mediaPath) return null;
  const [prefix, callId, kind, status, seconds] = mediaPath.split('/');
  if (prefix !== 'call' || !callId) return null;
  if (status !== 'ended' && status !== 'declined' && status !== 'missed') return null;
  return { callId, video: kind !== 'audio', status, seconds: Number(seconds) || 0 };
}

export function formatCallDuration(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  if (seconds < 3600) {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return s ? `${m} min ${String(s).padStart(2, '0')}` : `${m} min`;
  }
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return `${h} h ${String(m).padStart(2, '0')}`;
}

// Chronomètre de l'appel en cours : 0:42, 12:05, 1:02:09.
export function formatCallClock(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const mm = h ? String(m).padStart(2, '0') : String(m);
  return `${h ? `${h}:` : ''}${mm}:${String(s).padStart(2, '0')}`;
}
