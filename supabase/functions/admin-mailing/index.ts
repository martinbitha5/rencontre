// E-mails groupés du backoffice (migration 126).
//
// POST { action: 'test', mailing }  envoie un exemplaire à soi-même
// POST { action: 'send', id }       envoie le prochain lot ; le backoffice
//                                   rappelle tant qu'il reste du monde
// (JWT d'un administrateur)
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { brevoKey, sendMail } from '../_shared/mail.ts';
import { mailingMessage, type Mailing } from '../_shared/mailing.ts';

const BATCH = 20;
const PARALLEL = 5;
const NO_TOKEN = '00000000-0000-0000-0000-000000000000';
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const payload = await req.json().catch(() => null);

  const url = Deno.env.get('SUPABASE_URL')!;
  const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: me } = await asUser.auth.getUser();
  if (!me?.user?.email) return json({ error: 'unauthorized' }, 401);
  const { data: allowed } = await asUser.rpc('admin_can_send_mail');
  if (allowed !== true) return json({ error: 'forbidden' }, 403);

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const apiKey = await brevoKey(admin);
  if (!apiKey) return json({ error: 'brevo_key_missing' }, 500);

  if (payload?.action === 'test') {
    const m = {} as Mailing;
    for (const k of ['subject', 'title', 'body', 'button', 'image'] as const) {
      m[k] = String(payload.mailing?.[k] ?? '').trim().slice(0, 5000);
      if (!m[k]) return json({ error: 'incomplete' }, 400);
    }
    const { data: profile } = await admin.from('profiles').select('display_name').eq('user_id', me.user.id).maybeSingle();
    const message = mailingMessage(m, { name: profile?.display_name ?? null, token: NO_TOKEN });
    const res = await sendMail(apiKey, { to: me.user.email, ...message, subject: `[Test] ${message.subject}`, tag: 'mailing-test' });
    return res.ok ? json({ ok: true, to: me.user.email }) : json({ error: 'send_failed' }, 502);
  }

  const id = Number(payload?.id);
  if (payload?.action !== 'send' || !Number.isSafeInteger(id) || id <= 0) return json({ error: 'invalid_request' }, 400);
  const { data: mailing } = await admin.from('mailings').select('subject, title, body, button, image').eq('id', id).maybeSingle();
  if (!mailing) return json({ error: 'not_found' }, 404);

  const { data: batch, error } = await admin.rpc('claim_mailing_batch', { p_id: id, p_limit: BATCH });
  if (error) {
    console.error('claim_mailing_batch', error);
    return json({ error: 'unavailable' }, 500);
  }

  let blocked = false; // Brevo refuse tout : quota du jour, compte, panne.
  const mark = (token: string, status: string) =>
    admin.from('mailing_recipients').update({ status, updated_at: new Date().toISOString() }).eq('token', token);
  const queue = [...(batch ?? [])];
  await Promise.all(Array.from({ length: PARALLEL }, async () => {
    for (let r = queue.shift(); r; r = queue.shift()) {
      if (blocked) { await mark(r.token, 'pending'); continue; }
      const { unsubscribe, ...message } = mailingMessage(mailing, { name: r.display_name, token: r.token });
      const res = await sendMail(apiKey, {
        to: r.email, name: r.display_name, ...message, tag: 'mailing', headers: { 'List-Unsubscribe': `<${unsubscribe}>` },
      });
      if (res.ok) await mark(r.token, 'sent');
      else if ([401, 402, 403, 429].includes(res.status)) { blocked = true; await mark(r.token, 'pending'); }
      // Sans réponse de Brevo (0), on ne sait pas si c'est parti : pas de second envoi.
      else await mark(r.token, 'failed');
    }
  }));

  const { count } = await admin.from('mailing_recipients').select('token', { count: 'exact', head: true })
    .eq('mailing_id', id).eq('status', 'pending');
  const pending = count ?? 0;
  // Personne de pris alors qu'il en reste : limite du jour atteinte.
  return json({ ok: true, pending, stopped: blocked || (pending > 0 && !batch?.length) });
});

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}
