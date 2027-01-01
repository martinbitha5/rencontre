// E-mail « Content de te retrouver » après une reconnexion (migration 124).
//
// Appelée par la base (trigger on_session_login_alert, pg_net) avec le secret
// partagé x-push-secret, le même que send-push. Pas de JWT : verify_jwt est
// désactivé, c'est ce secret qui protège la fonction.
//
// Le lieu vient d'ipwho.is, comme pour le code de connexion, sinon de GeoJS :
// seule l'adresse IP leur est envoyée, jamais le nom ni l'e-mail. Si aucun ne
// répond, l'e-mail part sans le lieu.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { brevoKey, sendMail } from '../_shared/mail.ts';
import { fromIpwhois, loginMessage, type Geo } from './message.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

function sameSecret(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

async function locate(ip: string | null): Promise<Geo | null> {
  if (!ip) return null;
  const sources: [string, (d: unknown) => Geo | null][] = [
    [`https://ipwho.is/${encodeURIComponent(ip)}?lang=fr`, fromIpwhois],
    [`https://get.geojs.io/v1/ip/geo/${encodeURIComponent(ip)}.json`, (d) => d as Geo],
  ];
  for (const [url, read] of sources) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
      const geo = res.ok ? read(await res.json()) : null;
      if (geo?.country_code) return geo;
      console.warn('lieu non trouvé', new URL(url).host, res.status);
    } catch (e) {
      console.warn('service de lieu injoignable', new URL(url).host, (e as Error).name);
    }
  }
  return null;
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const { data: expected } = await admin.rpc('push_config');
  if (typeof expected !== 'string' || expected.length < 32
    || !sameSecret(req.headers.get('x-push-secret') ?? '', expected)) return json({ error: 'forbidden' }, 403);

  const id = Number((await req.json().catch(() => null))?.id);
  if (!Number.isSafeInteger(id) || id <= 0) return json({ error: 'invalid_id' }, 400);

  // La clé d'abord : sans elle, on ne réserve pas l'envoi.
  const apiKey = await brevoKey(admin);
  if (!apiKey) return json({ error: 'brevo_key_missing' }, 500);

  const { data, error } = await admin.rpc('claim_login_alert', { p_id: id });
  if (error) {
    console.error('claim_login_alert', error);
    return json({ error: 'unavailable' }, 500);
  }
  const login = data?.[0];
  if (!login) return json({ sent: false });

  const message = loginMessage({
    name: login.display_name, at: new Date(login.logged_at), ip: login.ip,
    userAgent: login.user_agent, geo: await locate(login.ip),
  });
  const res = await sendMail(apiKey, { to: login.email, name: login.display_name, ...message, tag: 'login-alert' });
  if (!res.ok) await admin.from('login_alerts').update({ sent_at: null }).eq('id', id);
  return json({ sent: res.ok });
});

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}
