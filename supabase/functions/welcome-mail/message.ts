// E-mail de bienvenue : une grande illustration, un conseil par dessin, un
// bouton qui ouvre l'application. Les dessins viennent de
// apps/web/scripts/mail-art.mjs et sont servis par le site.
import { mailFooter } from '../_shared/mailFooter.ts';

const SITE = 'https://zola-rdc.com';
const IMG = `${SITE}/img/mail`;
// Page du site qui ouvre l'application (apps/web/public/ouvrir.html).
const OPEN_URL = `${SITE}/ouvrir`;
const LOGO_URL = 'https://img.mailinblue.com/11818379/images/rnb/original/6aa5dc2c89731999b7229df2.png';
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

const SOCIAL = [
  ['tiktok', 'TikTok', 'https://www.tiktok.com/@zola_rdc.com'],
  ['instagram', 'Instagram', 'https://www.instagram.com/zola_rencontre'],
  ['facebook', 'Facebook', 'https://www.facebook.com/share/1ERtDEN7dV/'],
];

type Tip = { image: string; title: string; text: string };

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// Espace insécable avant ? ! : pour ne jamais les laisser seuls en début de ligne.
const nb = (s: string) => s.replace(/ ([?!:])/g, '\u00a0$1');

function tipsFor(verified: boolean): Tip[] {
  return [
    { image: 'profil', title: 'Complète ton profil ✍️', text: "Quelques mots sur toi, tes passions, ce que tu cherches. C'est ce qui donne envie de t'écrire." },
    { image: 'photos', title: 'Ajoute tes plus belles photos 📸', text: "Tu peux en mettre 6. Choisis des photos nettes, récentes, où on voit bien ton visage." },
    verified
      ? { image: 'verification', title: 'Ton profil est vérifié ✅', text: "Les autres membres voient que c'est bien toi. Ça met tout de suite en confiance." }
      : { image: 'verification', title: 'Fais vérifier ton profil ✅', text: "C'est gratuit : un selfie suffit. Va dans Profil, Paramètres, puis Vérification du profil." },
    { image: 'message', title: "N'attends pas le match 💬", text: "Un profil te plaît ? Touche l'avion bleu et envoie-lui un message tout de suite." },
    { image: 'prudence', title: 'Reste prudent 🛡️', text: "N'envoie jamais d'argent à quelqu'un que tu viens de rencontrer. Pour un premier rendez\u2011vous, choisis un lieu public." },
  ];
}

const button = (label: string) => `<table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="margin:0 auto;"><tr><td align="center" bgcolor="#e8175d" style="border-radius:999px;background:#e8175d;">
<a href="${OPEN_URL}" style="display:inline-block;padding:15px 40px;font-family:${FONT};font-size:16px;line-height:20px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:999px;">${label}</a></td></tr></table>`;

const social = `<p style="margin:0 0 14px;font-family:${FONT};font-size:15px;line-height:22px;font-weight:600;color:#101113;">Suis-nous aussi ici</p>
<table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center"><tr>${SOCIAL.map(([image, label, url]) =>
  `<td style="padding:0 8px;"><a href="${url}" style="text-decoration:none;color:#4b505c;"><img src="${IMG}/${image}.png" width="44" height="44" alt="${label}" style="display:block;border:0;"></a></td>`).join('')}</tr></table>`;

export function welcomeMessage(m: { name: string | null; verified: boolean }) {
  const name = (m.name ?? '').replace(/\s+/g, ' ').trim();
  const title = nb(`Bienvenue sur Zola${name ? `, ${name}` : ''} !`);
  const intro = nb("On est contents de t'avoir avec nous. Voici cinq petits conseils pour faire de belles rencontres.");
  const tips = tipsFor(m.verified);
  const rows = tips.map((t) => `<tr><td align="center" style="padding:34px 20px 0;">
<img src="${IMG}/${t.image}.png" width="270" height="180" alt="" style="display:block;border:0;width:270px;height:180px;">
<h2 style="margin:16px 0 0;font-family:${FONT};font-size:20px;line-height:27px;font-weight:700;color:#101113;">${esc(nb(t.title))}</h2>
<p style="margin:8px 0 0;max-width:400px;font-family:${FONT};font-size:15px;line-height:23px;color:#4b505c;">${esc(nb(t.text))}</p></td></tr>`).join('\n');

  const html = `<!DOCTYPE html>
<html lang="fr"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>Bienvenue sur Zola</title></head>
<body style="margin:0;padding:0;background:#ffffff;">
<div style="display:none;max-height:0;overflow:hidden;">Cinq petits conseils pour bien commencer.</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#ffffff;"><tr><td align="center">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;">
<tr><td align="center" style="padding:30px 20px 0;"><a href="${SITE}" style="text-decoration:none;"><img src="${LOGO_URL}" width="56" height="56" alt="Zola" style="display:block;border:0;border-radius:14px;"></a></td></tr>
<tr><td align="center" style="padding:14px 10px 0;"><img src="${IMG}/accueil.png" width="480" alt="Deux profils réunis par un cœur" style="display:block;border:0;width:100%;max-width:480px;height:auto;"></td></tr>
<tr><td align="center" style="padding:16px 26px 0;">
<h1 style="margin:0;font-family:${FONT};font-size:27px;line-height:35px;font-weight:800;color:#101113;">${esc(title)}</h1>
<p style="margin:12px 0 0;max-width:420px;font-family:${FONT};font-size:16px;line-height:25px;color:#4b505c;">${esc(intro)}</p></td></tr>
<tr><td align="center" style="padding:24px 20px 6px;">${button(nb("C'est parti !"))}</td></tr>
${rows}
<tr><td align="center" style="padding:38px 20px 14px;">${button('Ouvrir Zola')}</td></tr>
<tr><td align="center" style="padding:26px 20px 0;">${social}</td></tr>
</table>
${mailFooter({ note: "Tu reçois cet e-mail parce que tu viens de créer ton profil sur Zola. Tu peux y répondre directement.", width: 560, font: FONT })}
</td></tr></table></body></html>`;

  const text = [title, '', intro, '', ...tips.flatMap((t) => [nb(t.title), nb(t.text), '']), `Ouvrir Zola : ${OPEN_URL}`, '', ...SOCIAL.map(([, label, url]) => `${label} : ${url}`), '', "L'équipe Zola", 'zola-rdc.com'].join('\n');
  return { subject: `Bienvenue sur Zola${name ? `, ${name}` : ''} ❤️`, body: text, html, text };
}
