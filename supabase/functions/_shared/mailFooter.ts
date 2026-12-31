// Bas de page commun des e-mails de Zola (support et code de connexion) :
// contact, liens utiles, puis société et adresse légale.
//
// Chaque adresse porte son propre lien : sans lui, Gmail et Mail la
// transforment en lien bleu ou violet souligné.
const SITE = 'https://zola-rdc.com';
const CONTACT = 'support@zola-rdc.com';
const LINKS = [['Site', ''], ['Aide', '/faq'], ['Confidentialité', '/confidentialite'], ['Conditions', '/conditions']];

export function mailFooter(o: { note: string; width: number; font: string }): string {
  const F = `font-family:${o.font};`;
  const link = (href: string, label: string, color: string, weight = 400) =>
    `<a href="${href}" style="color:${color};font-weight:${weight};text-decoration:none;">${label}</a>`;
  const nav = LINKS.map(([label, path]) =>
    `<span style="white-space:nowrap;">${link(SITE + path, label, '#4b505c', 600)}</span>`,
  ).join('<span style="color:#c3c7d0;">&nbsp;&nbsp;|&nbsp;&nbsp;</span>');
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:${o.width}px;">
<tr><td align="center" style="padding:28px 16px 0;${F}font-size:14px;line-height:21px;color:#656a78;">Une question ? Écris-nous à<br>${link(`mailto:${CONTACT}`, CONTACT, '#e8175d', 600)}</td></tr>
<tr><td align="center" style="padding:20px 8px 0;${F}font-size:13px;line-height:24px;">${nav}</td></tr>
<tr><td style="padding:20px 16px 0;"><div style="height:1px;line-height:1px;font-size:1px;background:#dcdfe5;">&nbsp;</div></td></tr>
<tr><td align="center" style="padding:20px 16px 0;${F}font-size:12px;line-height:19px;color:#737885;"><strong style="color:#4b505c;">GOBLAIRE GROUP SAS</strong><br>${link(`${SITE}/mentions-legales`, '11ᵉ niveau, immeuble Equity BCDC<br>15 boulevard du 30 Juin, Kinshasa, RDC', '#737885')}</td></tr>
<tr><td align="center" style="padding:14px 16px 8px;${F}font-size:12px;line-height:18px;color:#737885;">${o.note}</td></tr>
</table>`;
}
