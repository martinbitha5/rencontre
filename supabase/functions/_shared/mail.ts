// Habillage et envoi des e-mails de support@zola-rdc.com : logo, signature,
// adresse légale. Partagé par admin-mail-reply, departure-reminder,
// login-alert et welcome-mail.
//
// Clé Brevo : BREVO_API_KEY en environnement, sinon Vault via
// public.waitlist_config.
import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2';
import { mailFooter } from './mailFooter.ts';

const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';
const SITE_URL = 'https://zola-rdc.com';
const LOGO_URL = 'https://img.mailinblue.com/11818379/images/rnb/original/6aa5dc2c89731999b7229df2.png';

export type Quoted = { from: string; date: string; text: string };

// Encadré facultatif sous le deuxième paragraphe : [libellé, valeur].
export type Details = [string, string][];

// Conseils numérotés facultatifs, au même endroit : [titre, texte].
export type Tips = [string, string][];

export const isEmail = (v: string) => /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/.test(v) && v.length <= 254;

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function detailsHtml(details: Details): string {
  const rows = details.map(([label, value], i) => `<tr>
      <td style="padding:11px 0;${i ? 'border-top:1px solid #e4e6eb;' : ''}font-size:13px;color:#656a78;vertical-align:top;width:86px;">${escapeHtml(label)}</td>
      <td style="padding:11px 0;${i ? 'border-top:1px solid #e4e6eb;' : ''}font-size:14px;line-height:1.45;color:#101113;font-weight:600;">${escapeHtml(value)}</td>
    </tr>`).join('');
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:4px 0 20px;background:#f5f6f8;border-radius:14px;"><tr><td style="padding:5px 18px;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0">${rows}</table></td></tr></table>`;
}

function tipsHtml(tips: Tips): string {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:6px 0 20px;">${tips.map(([title, text], i) => `<tr>
      <td style="padding:0 14px 16px 0;width:30px;vertical-align:top;"><div style="width:30px;height:30px;border-radius:15px;background:#fde8ef;color:#e8175d;font-size:14px;line-height:30px;font-weight:700;text-align:center;">${i + 1}</div></td>
      <td style="padding:3px 0 16px;font-size:14px;line-height:1.55;color:#4b505c;"><strong style="font-size:15px;color:#101113;">${escapeHtml(title)}</strong><br>${escapeHtml(text)}</td>
    </tr>`).join('')}</table>`;
}

export function mailHtml(body: string, quoted: Quoted | null = null, details: Details | null = null, tips: Tips | null = null): string {
  const parts = escapeHtml(body.trim())
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#24262a;">${p.replace(/\n/g, '<br>')}</p>`);
  if (details?.length) parts.splice(2, 0, detailsHtml(details));
  if (tips?.length) parts.splice(2, 0, tipsHtml(tips));
  const paragraphs = parts.join('');
  const quote = quoted
    ? `<div style="margin:22px 0 14px;padding:12px 16px;border-left:3px solid #e7e9ee;color:#656a78;font-size:13px;line-height:1.55;">
         <div style="margin-bottom:6px;">Le ${escapeHtml(quoted.date)}, ${escapeHtml(quoted.from)} a écrit</div>
         ${escapeHtml(quoted.text).replace(/\n/g, '<br>')}
       </div>`
    : '';
  return `<!DOCTYPE html>
<html lang="fr"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Zola</title></head>
<body style="margin:0;padding:0;background:#f0f1f4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f0f1f4;padding:28px 14px;"><tr><td align="center">
<table role="presentation" width="580" cellspacing="0" cellpadding="0" style="max-width:580px;width:100%;background:#ffffff;border-radius:18px;">
  <tr><td style="padding:26px 30px 0;">
    <a href="${SITE_URL}" style="text-decoration:none;"><img src="${LOGO_URL}" width="52" height="52" alt="Zola" style="display:block;border:0;border-radius:13px;"></a>
  </td></tr>
  <tr><td style="padding:22px 30px 8px;">${paragraphs}${quote}</td></tr>
  <tr><td style="padding:8px 30px 30px;font-size:15px;line-height:1.6;color:#24262a;">
    <strong style="color:#101113;">L'équipe Zola</strong><br><span style="font-size:13px;color:#656a78;">Support</span>
  </td></tr>
</table>
${mailFooter({ note: 'Tu peux répondre directement à cet e-mail.', width: 580, font: "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif" })}
</td></tr></table>
</body></html>`;
}

function mailText(body: string, quoted: Quoted | null, details: Details | null, tips: Tips | null): string {
  const parts = body.trim().split(/\n{2,}/);
  if (details?.length) parts.splice(2, 0, details.map(([l, v]) => `${l} : ${v}`).join('\n'));
  if (tips?.length) parts.splice(2, 0, tips.map(([t, d], i) => `${i + 1}. ${t}\n${d}`).join('\n\n'));
  const base = `${details?.length || tips?.length ? parts.join('\n\n') : body}\n\n--\nL'équipe Zola\nzola-rdc.com`;
  return quoted
    ? `${base}\n\nLe ${quoted.date}, ${quoted.from} a écrit\n${quoted.text.split('\n').map((l) => `> ${l}`).join('\n')}`
    : base;
}

export async function brevoKey(admin: SupabaseClient): Promise<string> {
  const fromEnv = Deno.env.get('BREVO_API_KEY');
  if (fromEnv) return fromEnv;
  const { data } = await admin.rpc('waitlist_config');
  return ((data ?? {}) as Record<string, string>).BREVO_API_KEY ?? '';
}

// Rend l'identifiant du message : c'est lui que cite la réponse du
// destinataire, et donc lui qui rattache cette réponse au bon fil.
export async function sendMail(apiKey: string, m: {
  to: string; name?: string | null; subject: string; body: string; quoted?: Quoted | null; details?: Details | null; tips?: Tips | null;
  tag: string; headers?: Record<string, string>;
}): Promise<{ ok: boolean; status: number; messageId: string | null }> {
  const res = await fetch(BREVO_URL, {
    method: 'POST',
    headers: { 'api-key': apiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      sender: { name: 'Zola', email: 'support@zola-rdc.com' },
      to: [{ email: m.to, ...(m.name ? { name: m.name } : {}) }],
      replyTo: { name: 'Support Zola', email: 'support@zola-rdc.com' },
      subject: m.subject,
      htmlContent: mailHtml(m.body, m.quoted ?? null, m.details ?? null, m.tips ?? null),
      textContent: mailText(m.body, m.quoted ?? null, m.details ?? null, m.tips ?? null),
      tags: [m.tag],
      headers: { 'X-Zola-Kind': m.tag, ...m.headers },
    }),
  }).catch((e) => { console.error('Brevo injoignable', (e as Error).name); return null; });
  if (!res) return { ok: false, status: 0, messageId: null };
  const raw = await res.text();
  if (!res.ok) {
    console.error('Brevo a refusé le message', res.status, raw.slice(0, 300));
    return { ok: false, status: res.status, messageId: null };
  }
  let messageId: string | null = null;
  try { messageId = JSON.parse(raw)?.messageId ?? null; } catch { /* corps vide */ }
  return { ok: true, status: res.status, messageId };
}
