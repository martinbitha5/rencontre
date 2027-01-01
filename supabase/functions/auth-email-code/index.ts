// Edge Function « auth-email-code » : envoi du code de connexion par e-mail.
//
// Avant (01/12/2026), l'app demandait le code directement à Supabase Auth.
// L'e-mail ne disait rien de la demande : on recevait « Content de te
// revoir » sans savoir qui l'avait demandé, ni d'où. Désormais l'app passe
// par ici, et l'e-mail indique l'adresse IP, le lieu approximatif, l'appareil
// et l'heure de la demande. Même gabarit que les modèles d'e-mails de
// Supabase (supabase/templates/build.py), logo servi par brand-logo.
//
// Protections :
//   - limites par adresse e-mail et par adresse IP (auth_code_allow, migration
//     096) : un code par minute, 5 par heure pour une même adresse, 30
//     demandes par heure depuis une même IP ;
//   - l'adresse IP est celle que pose la passerelle Supabase (x-forwarded-for
//     réécrit par la plateforme : un client ne peut pas la falsifier) ;
//   - corps limité à 2 Ko, JSON strict, champs inconnus ignorés ;
//   - à la création d'un compte, adresses jetables refusées (migration 117,
//     statut disposable_email) et domaines sans serveur de mail refusés
//     (invalid_email) ;
//   - aucune erreur interne renvoyée à l'app.
//
// Mot de passe d'abord (migration 123) : si l'app envoie password: true et que
// le compte a un mot de passe, la réponse est « password » et aucun code ne
// part. L'app demande alors le mot de passe.
//
// Le code est créé par Supabase Auth (admin.generateLink) et se vérifie comme
// avant dans l'app (verifyOtp, type « email »). Brevo envoie l'e-mail
// (BREVO_API_KEY, BREVO_SENDER_EMAIL, BREVO_SENDER_NAME : environnement ou
// coffre, via waitlist_config).
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2';
import { mailFooter } from '../_shared/mailFooter.ts';

const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';
const SITE_URL = 'https://zola-rdc.com';
const LOGO_URL = 'https://sbsxgwdpdjxsrxcccwno.supabase.co/functions/v1/brand-logo';
const MAX_BODY = 2048;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const HEADERS = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: HEADERS });

type Config = Record<string, string>;
let configCache: Config | null = null;
async function loadConfig(db: SupabaseClient): Promise<Config> {
  if (configCache) return configCache;
  const { data } = await db.rpc('waitlist_config');
  configCache = (data ?? {}) as Config;
  return configCache;
}
const setting = (c: Config, k: string, d = '') => Deno.env.get(k) ?? c[k] ?? d;

function clientIp(req: Request): string | null {
  const xff = req.headers.get('x-forwarded-for');
  const ip = (xff ? xff.split(',')[0] : req.headers.get('cf-connecting-ip') ?? '').trim();
  return ip && ip.length <= 64 ? ip : null;
}

// Lieu approximatif de l'adresse IP. Service sans clé, en HTTPS ; s'il ne
// répond pas vite, l'e-mail part quand même, sans le lieu.
type Place = { city?: string; region?: string; country?: string; countryCode?: string };
async function locate(ip: string | null, req: Request): Promise<Place> {
  const fallbackCountry = req.headers.get('cf-ipcountry') ?? undefined;
  if (!ip) return { countryCode: fallbackCountry };
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 2500);
    const res = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}?lang=fr&fields=success,city,region,country,country_code`, { signal: ctrl.signal });
    clearTimeout(t);
    const d = await res.json();
    if (!d?.success) return { countryCode: fallbackCountry };
    return { city: d.city, region: d.region, country: d.country, countryCode: d.country_code };
  } catch {
    return { countryCode: fallbackCountry };
  }
}

// Serveurs de mail (MX) du domaine. Tableau vide : le domaine n'a pas de MX
// (aucun mail ne peut y arriver). null : DNS indisponible ou trop lent, on ne
// conclut rien.
async function mxHosts(domain: string): Promise<string[] | null> {
  try {
    const records = await Promise.race([
      Deno.resolveDns(domain, 'MX'),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 2500)),
    ]);
    const hosts = records.map((r) => r.exchange.toLowerCase().replace(/\.$/, '')).filter(Boolean).slice(0, 6);
    // Adresses IP des deux premiers serveurs (migration 119) : un service
    // jetable garde la même machine sous ses différents noms de domaine.
    const ips = await Promise.all(hosts.slice(0, 2).map((h) => Promise.race([
      Deno.resolveDns(h, 'A').catch(() => [] as string[]),
      new Promise<string[]>((resolve) => setTimeout(() => resolve([]), 1500)),
    ])));
    return [...hosts, ...[...new Set(ips.flat())].slice(0, 4).map((ip) => `ip:${ip}`)];
  } catch (e) {
    return e instanceof Deno.errors.NotFound ? [] : null;
  }
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
function placeLabel(p: Place): string {
  const parts = [p.city, p.region && p.region !== p.city ? p.region : undefined, p.country ?? p.countryCode].filter(Boolean) as string[];
  return parts.length ? parts.join(', ') : 'Lieu inconnu';
}
const whenLabel = () => new Date().toLocaleString('fr-FR', { timeZone: 'Africa/Kinshasa', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

type Mail = { code: string; fresh: boolean; ip: string; place: string; device: string; when: string };
const F = 'font-family:Helvetica,Arial,sans-serif;';
function codeHtml(o: Mail) {
  const row = (k: string, v: string) => `<tr><td style="padding:5px 0;${F}font-size:14px;color:#656a78;width:110px;vertical-align:top;">${k}</td><td style="padding:5px 0;${F}font-size:14px;color:#101113;font-weight:600;">${esc(v)}</td></tr>`;
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>Zola</title>
<style>@media only screen and (max-width:600px){.wrap{padding:16px 10px !important}.pad{padding-left:22px !important;padding-right:22px !important}.code{font-size:30px !important;letter-spacing:8px !important}}</style></head>
<body style="margin:0;padding:0;background:#f3f4f6;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f3f4f6;"><tr><td class="wrap" align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:520px;background:#ffffff;border-radius:20px;border:1px solid #e7e9ee;">
<tr><td class="pad" style="padding:32px 36px 8px 36px;"><a href="${SITE_URL}"><img src="${LOGO_URL}" width="48" height="48" alt="Zola" style="display:block;width:48px;height:48px;border:0;border-radius:12px;"></a></td></tr>
<tr><td class="pad" style="padding:20px 36px 0 36px;"><h1 style="margin:0;${F}font-size:24px;line-height:32px;font-weight:700;color:#101113;">${o.fresh ? 'Bienvenue sur Zola' : 'Ton code de connexion'}</h1></td></tr>
<tr><td class="pad" style="padding:14px 36px 0 36px;"><p style="margin:0;${F}font-size:16px;line-height:24px;color:#24262a;">Saisis ce code dans l'application Zola pour ${o.fresh ? 'créer ton compte' : 'te connecter'}.</p></td></tr>
<tr><td class="pad" style="padding:22px 36px 4px 36px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f6f7f9;border:1px solid #e7e9ee;border-radius:14px;"><tr><td align="center" style="padding:18px 12px;"><span class="code" style="font-family:Menlo,Consolas,'Courier New',monospace;font-size:34px;line-height:40px;font-weight:700;letter-spacing:10px;color:#101113;">${esc(o.code)}</span></td></tr></table></td></tr>
<tr><td class="pad" style="padding:16px 36px 0 36px;"><p style="margin:0;${F}font-size:14px;line-height:21px;color:#656a78;">Il est valable 10 minutes et ne sert qu'une fois. Ne le donne à personne, même à quelqu'un qui dit faire partie de l'équipe.</p></td></tr>
<tr><td class="pad" style="padding:22px 36px 0 36px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border:1px solid #e7e9ee;border-radius:14px;"><tr><td style="padding:14px 18px;">
<p style="margin:0 0 6px 0;${F}font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#656a78;">Demande reçue</p>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">${row('Date', o.when)}${row('Lieu', o.place)}${row('Adresse IP', o.ip)}${row('Appareil', o.device)}</table>
</td></tr></table></td></tr>
<tr><td class="pad" style="padding:18px 36px 0 36px;"><p style="margin:0;${F}font-size:14px;line-height:21px;color:#656a78;">Ce n'est pas toi ? Ne fais rien. Sans ce code, personne ne peut entrer dans ton compte. Si ces demandes se répètent, écris-nous à <a href="mailto:securite@zola-rdc.com" style="color:#e8175d;">securite@zola-rdc.com</a>.</p></td></tr>
<tr><td class="pad" style="padding:18px 36px 32px 36px;"><p style="margin:0;${F}font-size:15px;line-height:24px;color:#24262a;"><strong style="color:#101113;">L'équipe Zola</strong><br><span style="font-size:13px;color:#656a78;">Sécurité</span></p></td></tr>
</table>
${mailFooter({ note: "Tu reçois cet e-mail parce qu'un code a été demandé avec ton adresse.", width: 520, font: 'Helvetica,Arial,sans-serif' })}
</td></tr></table></body></html>`;
}

function codeText(o: Mail) {
  return [o.fresh ? 'Bienvenue sur Zola' : 'Ton code de connexion Zola', '', `Ton code ${o.code}`, "Il est valable 10 minutes et ne sert qu'une fois. Ne le donne à personne.", '', 'Demande reçue', `Date ${o.when}`, `Lieu ${o.place}`, `Adresse IP ${o.ip}`, `Appareil ${o.device}`, '', "Ce n'est pas toi ? Ne fais rien. Sans ce code, personne ne peut entrer dans ton compte. Si ces demandes se répètent, écris à securite@zola-rdc.com.", '', "L'équipe Zola"].join('\n');
}

async function sendMail(to: string, o: Mail): Promise<boolean> {
  const config = await loadConfig(admin);
  const apiKey = setting(config, 'BREVO_API_KEY');
  if (!apiKey) { console.error('BREVO_API_KEY absente'); return false; }
  const res = await fetch(BREVO_URL, {
    method: 'POST',
    headers: { 'api-key': apiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      sender: { name: setting(config, 'BREVO_SENDER_NAME', 'Zola'), email: setting(config, 'BREVO_SENDER_EMAIL', 'support@zola-rdc.com') },
      to: [{ email: to }],
      replyTo: { name: 'Sécurité Zola', email: 'securite@zola-rdc.com' },
      subject: o.fresh ? `${o.code} est ton code Zola` : `${o.code} est ton code de connexion Zola`,
      htmlContent: codeHtml(o),
      textContent: codeText(o),
      tags: ['auth-code'],
      headers: { 'X-Zola-Kind': 'auth-code' },
    }),
  });
  if (!res.ok) { console.error('Brevo a refusé', res.status, (await res.text().catch(() => '')).slice(0, 300)); return false; }
  return true;
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ status: 'error' }, 405);
  if (Number(req.headers.get('content-length') ?? '0') > MAX_BODY) return json({ status: 'error' }, 413);
  let body: { email?: unknown; create?: unknown; password?: unknown; device?: unknown };
  try {
    const raw = await req.text();
    if (raw.length > MAX_BODY) return json({ status: 'error' }, 413);
    body = JSON.parse(raw);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('not_object');
  } catch {
    return json({ status: 'error' }, 400);
  }
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const create = body.create === true;
  const device = typeof body.device === 'string' && body.device.trim() ? body.device.trim().replace(/[^\p{L}\p{N} .,()/_-]/gu, '').slice(0, 60) : 'Application Zola';
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) return json({ status: 'invalid_email' }, 400);

  const ip = clientIp(req);
  const { data: step, error: stepErr } = await admin.rpc('auth_login_step', { p_email: email, p_ip: ip, p_create: create, p_password: body.password === true });
  // En cas de panne ici, on continue : un code part, comme avant.
  if (stepErr) console.error('auth_login_step', stepErr.message);
  if (step === 'password') return json({ status: 'password' });
  if (step === 'not_found') return json({ status: 'not_found' });
  if (step === 'too_many') return json({ status: 'too_many' }, 429);

  const place = await locate(ip, req);
  const { data: allow, error: allowErr } = await admin.rpc('auth_code_allow', { p_email: email, p_ip: ip, p_country: place.countryCode ?? null });
  if (allowErr) { console.error('auth_code_allow', allowErr.message); return json({ status: 'error' }, 500); }
  if (allow === 'too_soon') return json({ status: 'too_soon' }, 429);
  if (allow === 'too_many') return json({ status: 'too_many' }, 429);

  const { data: found } = await admin.rpc('auth_user_by_email', { p_email: email });
  const user = Array.isArray(found) ? found[0] : null;
  if (user?.banned) return json({ status: 'error' }, 403);
  let fresh = false;
  if (!user) {
    if (!create) return json({ status: 'not_found' });
    // Adresses jetables refusées (migration 117) : liste des domaines connus,
    // et serveurs de mail relevés ici, qui trahissent un service jetable
    // même sous un nom de domaine tout neuf.
    const mx = await mxHosts(email.split('@')[1]);
    const { data: verdict, error: checkErr } = await admin.rpc('signup_email_check', { p_email: email, p_mx: mx });
    if (checkErr) console.error('signup_email_check', checkErr.message);
    if (verdict === 'blocked') return json({ status: 'disposable_email' }, 400);
    if (verdict === 'no_mx') return json({ status: 'invalid_email' }, 400);
    const { error } = await admin.auth.admin.createUser({ email, email_confirm: false });
    if (error && /disposable_email/i.test(error.message)) return json({ status: 'disposable_email' }, 400);
    if (error && !/already/i.test(error.message)) { console.error('createUser', error.message); return json({ status: 'error' }, 500); }
    fresh = true;
  }
  const { data: link, error: linkErr } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
  const code = link?.properties?.email_otp;
  if (linkErr || !code) { console.error('generateLink', linkErr?.message); return json({ status: 'error' }, 500); }
  const ok = await sendMail(email, { code, fresh, ip: ip ?? 'Inconnue', place: placeLabel(place), device, when: whenLabel() });
  return ok ? json({ status: 'sent' }) : json({ status: 'error' }, 502);
});
