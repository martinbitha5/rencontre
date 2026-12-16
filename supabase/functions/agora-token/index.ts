// Edge Function « agora-token » — jeton d'accès à un appel Zola (Agora RTC).
//
// Le projet Agora exige un jeton (certificat activé, l'App ID seul ne suffit
// pas). Le certificat ne quitte jamais le serveur : cette fonction signe un
// jeton pour UN canal, celui de l'appel, et seulement pour ses deux membres.
//
// Règles (migration 110) :
// - l'appelant l'obtient dès que l'appel sonne, pour être déjà connecté au
//   canal quand l'autre décroche ;
// - l'appelé seulement après avoir décroché (status = accepted) ;
// - jamais pour un appel clos.
// Identifiants Agora fixes dans le canal : 1 pour l'appelant, 2 pour l'appelé.
//
// Secrets (Edge Functions > Secrets) : AGORA_APP_CERTIFICATE (obligatoire),
// AGORA_APP_ID (facultatif, l'App ID n'est pas secret). Déployée avec la
// vérification JWT : seul un compte connecté l'appelle.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import agoraToken from 'npm:agora-token@2.0.7';

const { RtcTokenBuilder, RtcRole } = agoraToken;

const DEFAULT_APP_ID = 'bd0a491791e949f482e1276461dbed21';
// Durée de validité du jeton. L'app en redemande un avant l'échéance
// (onTokenPrivilegeWillExpire) pour les longs appels.
const TOKEN_TTL_SECONDS = 2 * 60 * 60;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(supabaseUrl, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const appId = Deno.env.get('AGORA_APP_ID') || DEFAULT_APP_ID;
  const certificate = Deno.env.get('AGORA_APP_CERTIFICATE');
  if (!certificate) {
    console.error('agora-token: AGORA_APP_CERTIFICATE manquant');
    return json({ error: 'not_configured' }, 503);
  }

  const auth = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: userData, error: userError } = await auth.auth.getUser();
  const me = userData?.user?.id;
  if (userError || !me) return json({ error: 'not_authenticated' }, 401);

  let callId: string | undefined;
  try {
    const body = await req.json();
    callId = typeof body?.call_id === 'string' ? body.call_id : undefined;
  } catch {
    callId = undefined;
  }
  if (!callId || !/^[0-9a-f-]{36}$/i.test(callId)) return json({ error: 'bad_request' }, 400);

  const { data: call } = await admin
    .from('calls')
    .select('id, caller_id, callee_id, status')
    .eq('id', callId)
    .maybeSingle();
  if (!call) return json({ error: 'not_found' }, 404);

  const isCaller = call.caller_id === me;
  const isCallee = call.callee_id === me;
  const allowed =
    (isCaller && (call.status === 'ringing' || call.status === 'accepted')) ||
    (isCallee && call.status === 'accepted');
  if (!allowed) return json({ error: 'not_allowed', status: call.status }, 403);

  const uid = isCaller ? 1 : 2;
  const token = RtcTokenBuilder.buildTokenWithUid(
    appId,
    certificate,
    call.id,
    uid,
    RtcRole.PUBLISHER,
    TOKEN_TTL_SECONDS,
    TOKEN_TTL_SECONDS,
  );

  return json({
    app_id: appId,
    token,
    channel: call.id,
    uid,
    peer_uid: isCaller ? 2 : 1,
    expires_in: TOKEN_TTL_SECONDS,
  });
});
