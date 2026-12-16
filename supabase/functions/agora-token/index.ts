// Edge Function « agora-token » — jeton d'accès à un appel Zola (Agora RTC).
//
// Le projet Agora exige un jeton (certificat activé, l'App ID seul ne suffit
// pas). Le certificat ne quitte jamais le serveur : cette fonction signe un
// jeton pour UN canal, celui de l'appel, et seulement pour ses deux membres.
//
// Règles (migrations 110 et 111) : la base décide, via call_token_grant().
// - l'appelant l'obtient dès que l'appel sonne, l'appelé après avoir décroché ;
// - jamais pour un appel clos ;
// - jamais pour un appel bloqué (quota Agora épuisé ou appels coupés au
//   backoffice) : réponse « unavailable », que l'app traite en silence ;
// - le jeton ne vaut que jusqu'à la fin du bloc de minutes réservé sur le
//   quota. L'app en redemande un avant l'échéance ; la base prolonge s'il
//   reste de quoi, sinon le jeton expire et Agora coupe l'appel.
// Identifiants Agora fixes dans le canal : 1 pour l'appelant, 2 pour l'appelé.
//
// Consommation officielle : au plus une fois par heure, en arrière-plan, la
// fonction relit l'API Usage d'Agora pour le mois en cours et la range dans
// call_usage_months.agora_units. Le quota retient le plus élevé de ce chiffre
// et de notre propre décompte. Un administrateur peut forcer la relecture
// (corps { action: 'sync_usage' }).
//
// Secrets (Edge Functions > Secrets) : AGORA_APP_CERTIFICATE (obligatoire),
// AGORA_CUSTOMER_ID et AGORA_CUSTOMER_SECRET (clé API REST Agora, pour la
// consommation officielle ; sans elles seul notre décompte compte),
// AGORA_APP_ID et AGORA_PROJECT_ID (facultatifs, non secrets). Déployée avec
// la vérification JWT : seul un compte connecté l'appelle.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import agoraToken from 'npm:agora-token@2.0.7';

const { RtcTokenBuilder, RtcRole } = agoraToken;

const DEFAULT_APP_ID = 'bd0a491791e949f482e1276461dbed21';
const DEFAULT_PROJECT_ID = 'z4GJf14ZD';
const SYNC_EVERY_MS = 60 * 60 * 1000;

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

// Unités standard par minute et par participant, selon la résolution
// cumulée reçue (grille Agora) : audio 1, HD 4, Full HD 9, 2K 16, 2K+ 36.
const UNIT_WEIGHTS: Record<string, number> = {
  durationAudioAll: 1,
  durationVideoHd: 4,
  durationVideoHdp: 9,
  durationVideo1080P: 9,
  durationVideo2K: 16,
  durationVideo4K: 36,
};

function monthStartUtc(d = new Date()): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-01`;
}

/** Relit la consommation du mois chez Agora (API Usage v3). */
async function syncAgoraUsage(force = false): Promise<number | null> {
  const id = Deno.env.get('AGORA_CUSTOMER_ID');
  const secret = Deno.env.get('AGORA_CUSTOMER_SECRET');
  if (!id || !secret) return null;
  const month = monthStartUtc();
  if (!force) {
    const { data: row } = await admin
      .from('call_usage_months')
      .select('agora_synced_at')
      .eq('month', month)
      .maybeSingle();
    if (row?.agora_synced_at && Date.now() - Date.parse(row.agora_synced_at) < SYNC_EVERY_MS) return null;
  }
  const today = new Date().toISOString().slice(0, 10);
  const project = Deno.env.get('AGORA_PROJECT_ID') || DEFAULT_PROJECT_ID;
  const url = `https://api.agora.io/dev/v3/usage?project_id=${encodeURIComponent(project)}`
    + `&from_date=${month}&to_date=${today}&business=default`;
  const res = await fetch(url, { headers: { Authorization: `Basic ${btoa(`${id}:${secret}`)}` } });
  if (!res.ok) {
    console.error('agora-token: API Usage', res.status);
    return null;
  }
  const body = await res.json().catch(() => null);
  const days: { usage?: Record<string, number> }[] = body?.usages ?? [];
  const seconds: Record<string, number> = {};
  for (const day of days) {
    for (const [k, v] of Object.entries(day.usage ?? {})) seconds[k] = (seconds[k] ?? 0) + (Number(v) || 0);
  }
  let weighted = 0;
  for (const [k, w] of Object.entries(UNIT_WEIGHTS)) weighted += (seconds[k] ?? 0) * w;
  const units = Math.ceil(weighted / 60);
  await admin.rpc('call_quota_set_agora', {
    p_month: month,
    p_units: units,
    p_detail: { seconds, days: days.length, to: today },
  });
  return units;
}

// Lance une tâche sans retarder la réponse (EdgeRuntime.waitUntil).
function inBackground(p: Promise<unknown>) {
  const done = p.catch((e) => console.error('agora-token: synchro', e));
  // deno-lint-ignore no-explicit-any
  const rt = (globalThis as any).EdgeRuntime;
  if (rt?.waitUntil) rt.waitUntil(done);
}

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
  let action: string | undefined;
  try {
    const body = await req.json();
    callId = typeof body?.call_id === 'string' ? body.call_id : undefined;
    action = typeof body?.action === 'string' ? body.action : undefined;
  } catch {
    callId = undefined;
  }

  // Backoffice : relecture immédiate de la consommation Agora. Réservée aux
  // administrateurs (admin_call_quota refuse les autres comptes).
  if (action === 'sync_usage') {
    const { error: notAdmin } = await auth.rpc('admin_call_quota');
    if (notAdmin) return json({ error: 'not_admin' }, 403);
    const units = await syncAgoraUsage(true).catch(() => null);
    return json({ ok: units !== null, units_agora: units });
  }

  if (!callId || !/^[0-9a-f-]{36}$/i.test(callId)) return json({ error: 'bad_request' }, 400);

  // La base vérifie l'appel, le quota et prolonge la réservation au besoin.
  const { data: grant, error: grantError } = await admin.rpc('call_token_grant', {
    p_call_id: callId,
    p_user: me,
  });
  inBackground(syncAgoraUsage());
  if (grantError || !grant) {
    console.error('agora-token: call_token_grant', grantError?.message);
    return json({ error: 'error' }, 500);
  }
  if (grant.status === 'not_found') return json({ error: 'not_found' }, 404);
  if (grant.status !== 'ok') {
    // 'unavailable' : appel bloqué ou quota épuisé. Aucun jeton n'est signé.
    return json({ error: grant.status, status: grant.call_status }, 403);
  }

  const ttl = Number(grant.ttl);
  const token = RtcTokenBuilder.buildTokenWithUid(
    appId,
    certificate,
    callId,
    grant.uid,
    RtcRole.PUBLISHER,
    ttl,
    ttl,
  );

  return json({
    app_id: appId,
    token,
    channel: callId,
    uid: grant.uid,
    peer_uid: grant.peer_uid,
    expires_in: ttl,
  });
});
