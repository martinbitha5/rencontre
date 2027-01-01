// Texte de l'e-mail de reconnexion, et lecture du lieu et de l'appareil.
export type Geo = {
  city?: string; country?: string; country_code?: string;
  organization?: string; organization_name?: string; asn?: number | string;
};

const GOOGLE_ASN = '15169';

// Réponse d'ipwho.is ramenée à la forme de GeoJS.
export function fromIpwhois(d: unknown): Geo | null {
  const r = d as { success?: boolean; city?: string; country?: string; country_code?: string; connection?: { asn?: number; org?: string } };
  if (!r?.success) return null;
  return { city: r.city, country: r.country, country_code: r.country_code, asn: r.connection?.asn, organization_name: r.connection?.org };
}

// Lieu en clair. Les serveurs de Google (équipe de validation de Google Play,
// VPN Google) sont nommés : leur ville ne voudrait rien dire.
export function placeOf(geo: Geo | null): string {
  if (!geo) return 'Lieu inconnu';
  const code = /^[A-Z]{2}$/.test(geo.country_code ?? '') ? geo.country_code! : '';
  let country = geo.country ?? '';
  if (code === 'CD') country = 'RDC';
  else if (code && code !== 'ZZ') {
    try { country = new Intl.DisplayNames(['fr'], { type: 'region' }).of(code) ?? country; } catch { /* code inconnu */ }
  }
  const org = `${geo.organization_name ?? ''} ${geo.organization ?? ''}`;
  if (String(geo.asn ?? '') === GOOGLE_ASN || /\bAS15169\b|\bGoogle\b/i.test(org)) {
    return country ? `Réseau Google (${country})` : 'Réseau Google';
  }
  const place = [geo.city, country].filter((v) => v && v !== 'nil').join(', ');
  return place ? `${place} (approximatif)` : 'Lieu inconnu';
}

export function deviceOf(ua: string | null): string {
  const s = ua ?? '';
  if (/okhttp/i.test(s)) return 'Application Zola sur Android';
  if (/CFNetwork|Darwin/i.test(s)) return 'Application Zola sur iPhone';
  if (/iPhone|iPad/i.test(s)) return 'Navigateur sur iPhone';
  if (/Android/i.test(s)) return 'Navigateur sur Android';
  if (/Mozilla/i.test(s)) return 'Navigateur sur ordinateur';
  return 'Appareil inconnu';
}

export function loginMessage(l: { name: string | null; at: Date; ip: string | null; userAgent: string | null; geo: Geo | null }) {
  const date = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Kinshasa',
  }).format(l.at);
  const time = new Intl.DateTimeFormat('fr-FR', {
    hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Kinshasa',
  }).format(l.at).replace(':', '\u00a0h\u00a0');
  const details: [string, string][] = [
    ['Date', `${date} à\u00a0${time} (heure de Kinshasa)`],
    ['Lieu', placeOf(l.geo)],
    ['Appareil', deviceOf(l.userAgent)],
  ];
  if (l.ip) details.push(['Adresse IP', l.ip]);
  return {
    subject: 'Content de te retrouver sur Zola',
    body: `Bonjour${l.name ? ` ${l.name}` : ''},

Content de te retrouver ! Tu viens de te connecter à ton compte Zola.

C'était toi ? Tu n'as rien à faire.

Ce n'était pas toi ? Réponds vite à ce message, on t'aide à protéger ton compte.`,
    details,
  };
}
