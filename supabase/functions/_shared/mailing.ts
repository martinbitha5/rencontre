// E-mail groupé : mise en page et personnalisation. Le backoffice importe ce
// même fichier pour l'aperçu (apps/web/src/admin/mailing.jsx) : pas d'API Deno
// ici. {prénom} est remplacé par le prénom, ou retiré avec sa virgule.
import { mailFooter } from './mailFooter.ts';

const SITE = 'https://zola-rdc.com';
const LOGO_URL = 'https://img.mailinblue.com/11818379/images/rnb/original/6aa5dc2c89731999b7229df2.png';
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export type Mailing = { subject: string; title: string; body: string; button: string; image: string };

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const nb = (s: string) => s.replace(/ ([?!:])/g, '\u00a0$1');

function personal(s: string, name: string): string {
  if (name) return s.replace(/\{pr[ée]nom\}/gi, () => name);
  const out = s.replace(/^\{pr[ée]nom\}\s*,\s*/gim, '').replace(/\s*,?\s*\{pr[ée]nom\}/gi, '').trim();
  return out.charAt(0).toUpperCase() + out.slice(1);
}

export function mailingMessage(m: Mailing, to: { name: string | null; token: string }, imageBase = `${SITE}/img/mail`) {
  const name = (to.name ?? '').replace(/\s+/g, ' ').trim();
  const fill = (s: string) => personal(s.trim(), name);
  const title = nb(fill(m.title));
  const body = nb(fill(m.body));
  const unsubscribe = `${SITE}/desabonnement?t=${to.token}`;
  const image = m.image === 'aucune' ? '' : `<tr><td align="center" style="padding:14px 10px 0;"><img src="${imageBase}/${m.image}.png" width="480" alt="" style="display:block;border:0;width:100%;max-width:480px;height:auto;"></td></tr>`;
  const paragraphs = body.split(/\n{2,}/).map((p) =>
    `<p style="margin:14px 0 0;max-width:420px;font-family:${FONT};font-size:16px;line-height:25px;color:#4b505c;">${esc(p).replace(/\n/g, '<br>')}</p>`).join('\n');
  const html = `<!DOCTYPE html>
<html lang="fr"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>Zola</title></head>
<body style="margin:0;padding:0;background:#ffffff;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#ffffff;"><tr><td align="center">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;">
<tr><td align="center" style="padding:30px 20px 0;"><a href="${SITE}" style="text-decoration:none;"><img src="${LOGO_URL}" width="56" height="56" alt="Zola" style="display:block;border:0;border-radius:14px;"></a></td></tr>
${image}
<tr><td align="center" style="padding:20px 26px 0;">
<h1 style="margin:0;font-family:${FONT};font-size:27px;line-height:35px;font-weight:800;color:#101113;">${esc(title)}</h1>
${paragraphs}</td></tr>
<tr><td align="center" style="padding:28px 20px 10px;"><table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center"><tr><td align="center" bgcolor="#e8175d" style="border-radius:999px;background:#e8175d;">
<a href="${SITE}/ouvrir" style="display:inline-block;padding:15px 40px;font-family:${FONT};font-size:16px;line-height:20px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:999px;">${esc(nb(fill(m.button)))}</a></td></tr></table></td></tr>
</table>
${mailFooter({ note: `Tu reçois cet e-mail parce que tu as un compte Zola.<br><a href="${unsubscribe}" style="color:#4b505c;text-decoration:underline;">Ne plus recevoir ces e-mails</a>`, width: 560, font: FONT })}
</td></tr></table></body></html>`;
  const text = `${title}\n\n${body}\n\n${nb(fill(m.button))} : ${SITE}/ouvrir\n\nL'équipe Zola\n\nNe plus recevoir ces e-mails : ${unsubscribe}`;
  return { subject: fill(m.subject), body: text, html, text, unsubscribe };
}
