// Rappel par e-mail, cinq jours avant l'effacement d'un compte dont la
// suppression a été demandée (migration 121).
//
// Appelée une fois par jour par la base (send_departure_reminders, pg_cron et
// pg_net) avec le secret partagé x-push-secret, le même que send-push. Pas de
// JWT : verify_jwt est désactivé, c'est ce secret qui protège la fonction.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { brevoKey, sendMail } from '../_shared/mail.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

function sameSecret(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

type Due = { departure_id: number; email: string; display_name: string | null; purge_at: string };

function reminder(d: Due): { subject: string; body: string } {
  const date = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Kinshasa' })
    .format(new Date(d.purge_at));
  return {
    subject: `Ton compte Zola sera effacé le ${date}`,
    body: `Bonjour${d.display_name ? ` ${d.display_name}` : ''},

Tu as demandé la suppression de ton compte Zola. Il sera effacé le ${date}, avec ton profil, tes photos, tes matchs et tes messages. Après cette date, on ne pourra plus rien récupérer.

Tu as changé d'avis ? Ouvre l'application Zola, connecte-toi avec cette adresse e-mail et touche « Récupérer mon compte ». Tu retrouveras tout.

Si tu veux toujours partir, tu n'as rien à faire.

Une question ? Réponds simplement à cet e-mail.`,
  };
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const { data: expected } = await admin.rpc('push_config');
  if (typeof expected !== 'string' || expected.length < 32
    || !sameSecret(req.headers.get('x-push-secret') ?? '', expected)) return json({ error: 'forbidden' }, 403);

  // La clé d'abord : sans elle, on ne réserve aucun rappel.
  const apiKey = await brevoKey(admin);
  if (!apiKey) return json({ error: 'brevo_key_missing' }, 500);

  const { data, error } = await admin.rpc('claim_departure_reminders');
  if (error) {
    console.error('claim_departure_reminders', error);
    return json({ error: 'unavailable' }, 500);
  }
  let sent = 0;
  let failed = 0;
  for (const d of (data ?? []) as Due[]) {
    const res = await sendMail(apiKey, { to: d.email, name: d.display_name, ...reminder(d), tag: 'departure-reminder' });
    if (res.ok) sent++; else failed++;
    await admin.from('account_departures')
      .update(res.ok ? { reminder_message_id: res.messageId } : { reminder_sent_at: null })
      .eq('id', d.departure_id);
  }
  console.log('rappels avant effacement', JSON.stringify({ sent, failed }));
  return json({ sent, failed });
});

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}
