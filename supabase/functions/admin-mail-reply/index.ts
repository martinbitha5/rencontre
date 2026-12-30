// E-mails écrits depuis le backoffice (page Courrier, migrations 081 et 121).
//
// POST { mailId, subject, body, markHandled? }   répondre à un message reçu
// POST { to, name?, subject, body }              écrire un nouveau message
// (JWT d'un membre de l'équipe ; écrire un nouveau message est réservé aux
// administrateurs)
//
// L'e-mail part de Zola <support@zola-rdc.com> par Brevo, avec le logo et la
// signature (_shared/mail.ts). Les réponses reviennent sur support@, donc dans
// le Courrier par le webhook Hostinger, qui les range dans le même fil.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { brevoKey, isEmail, sendMail } from '../_shared/mail.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  let payload: Record<string, unknown>;
  try {
    payload = await req.json();
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }
  const compose = payload?.mailId === undefined;
  const mailId = Number(payload?.mailId);
  const subject = typeof payload?.subject === 'string' ? payload.subject.trim().slice(0, 300) : '';
  const body = typeof payload?.body === 'string' ? payload.body.trim().slice(0, 20000) : '';
  if ((!compose && !Number.isFinite(mailId)) || !subject || body.length < 2) return json({ error: 'invalid_reply' }, 400);

  const url = Deno.env.get('SUPABASE_URL')!;
  const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: userData } = await asUser.auth.getUser();
  if (!userData?.user) return json({ error: 'unauthorized' }, 401);
  const { data: allowed } = await asUser.rpc(compose ? 'admin_can_send_mail' : 'is_admin');
  if (allowed !== true) return json({ error: 'forbidden' }, 403);
  const actor = userData.user.id;

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const apiKey = await brevoKey(admin);
  if (!apiKey) return json({ error: 'brevo_key_missing' }, 500);

  if (compose) {
    const to = String(payload.to ?? '').trim().toLowerCase();
    const name = typeof payload.name === 'string' ? payload.name.trim().slice(0, 100) || null : null;
    if (!isEmail(to)) return json({ error: 'invalid_address' }, 400);

    const { data: account } = await admin.rpc('auth_user_by_email', { p_email: to });
    const userId = account?.[0]?.user_id ?? null;

    // Rangé avant l'envoi : rien ne part sans laisser de trace.
    const { data: row, error } = await admin.from('outbound_mail')
      .insert({ user_id: userId, to_address: to, to_name: name, subject, body, sent_by: actor })
      .select('id').single();
    if (error) {
      console.error('outbound_mail', error);
      return json({ error: 'unavailable' }, 500);
    }
    const sent = await sendMail(apiKey, { to, name, subject, body, tag: 'mail-support' });
    if (!sent.ok) {
      await admin.from('outbound_mail').delete().eq('id', row.id);
      return json({ error: 'send_failed', status: sent.status }, 502);
    }
    await admin.from('outbound_mail').update({ brevo_message_id: sent.messageId }).eq('id', row.id);
    await admin.rpc('log_admin_action', {
      p_actor: actor,
      p_action: 'mail_sent',
      p_target_user: userId,
      p_reason: subject,
      p_target_type: 'outbound_mail',
      p_target_id: String(row.id),
      p_metadata: {},
    });
    return json({ ok: true, id: row.id });
  }

  const { data: mail } = await admin
    .from('inbound_mail')
    .select('id, from_name, from_address, subject, body, body_preview, received_at, created_at, raw, source')
    .eq('id', mailId)
    .maybeSingle();
  if (!mail) return json({ error: 'mail_not_found' }, 404);

  const to = String(mail.from_address || '').trim().toLowerCase();
  if (!isEmail(to)) return json({ error: 'no_reply_address' }, 400);

  const original = String(mail.body || mail.body_preview || '').slice(0, 4000);
  const quoted = original
    ? {
        from: mail.from_name ? `${mail.from_name} <${to}>` : to,
        date: new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Africa/Kinshasa' })
          .format(new Date(mail.received_at ?? mail.created_at)),
        text: original,
      }
    : null;

  // Même fil chez le destinataire. `references` arrive en tableau.
  const headers: Record<string, string> = {};
  const originalId: string | undefined = mail.source === 'mail' ? mail.raw?.data?.messageId : undefined;
  if (originalId) {
    headers['In-Reply-To'] = originalId;
    headers['References'] = [mail.raw?.data?.references, originalId].flat().filter(Boolean).join(' ');
  }

  const sent = await sendMail(apiKey, { to, name: mail.from_name, subject, body, quoted, tag: 'mail-reply', headers });
  if (!sent.ok) return json({ error: 'send_failed', status: sent.status }, 502);

  const { error: saveError } = await admin.from('inbound_mail_replies').insert({
    mail_id: mail.id,
    sent_by: actor,
    to_address: to,
    subject,
    body,
    brevo_message_id: sent.messageId,
  });
  if (saveError) console.error('réponse envoyée mais non rangée', saveError);
  await admin.rpc('log_admin_action', {
    p_actor: actor,
    p_action: 'mail_replied',
    p_target_user: null,
    p_reason: subject,
    p_target_type: 'inbound_mail',
    p_target_id: String(mail.id),
    p_metadata: { to },
  });
  if (payload.markHandled !== false) {
    // Avec le jeton de l'administrateur : traité « par » lui.
    await asUser.rpc('admin_handle_inbound_mail', { p_id: mail.id, p_handled: true, p_note: 'Répondu depuis le backoffice' });
  }
  return json({ ok: true, messageId: sent.messageId });
});

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}
