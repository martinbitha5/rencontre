// E-mail « Bienvenue sur Zola » à la fin de l'inscription (migration 125).
//
// Appelée par la base (trigger on_profile_welcome_mail, pg_net) avec le secret
// partagé x-push-secret, le même que send-push. Pas de JWT : verify_jwt est
// désactivé, c'est ce secret qui protège la fonction.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { brevoKey, sendMail } from '../_shared/mail.ts';
import { welcomeMessage } from './message.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

function sameSecret(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const { data: expected } = await admin.rpc('push_config');
  if (typeof expected !== 'string' || expected.length < 32
    || !sameSecret(req.headers.get('x-push-secret') ?? '', expected)) return json({ error: 'forbidden' }, 403);

  const userId = (await req.json().catch(() => null))?.user_id;
  if (typeof userId !== 'string' || !/^[0-9a-f-]{36}$/i.test(userId)) return json({ error: 'invalid_user' }, 400);

  // La clé d'abord : sans elle, on ne réserve pas l'envoi.
  const apiKey = await brevoKey(admin);
  if (!apiKey) return json({ error: 'brevo_key_missing' }, 500);

  const { data, error } = await admin.rpc('claim_welcome_mail', { p_user: userId });
  if (error) {
    console.error('claim_welcome_mail', error);
    return json({ error: 'unavailable' }, 500);
  }
  const member = data?.[0];
  if (!member) return json({ sent: false });

  const message = welcomeMessage({ name: member.display_name, verified: !!member.is_verified });
  const res = await sendMail(apiKey, { to: member.email, name: member.display_name, ...message, tag: 'welcome' });
  if (!res.ok) await admin.from('welcome_mails').update({ sent_at: null }).eq('user_id', userId);
  return json({ sent: res.ok });
});

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}
