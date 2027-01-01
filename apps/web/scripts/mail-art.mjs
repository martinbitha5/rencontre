// Illustrations de l'e-mail de bienvenue (public/img/mail/*.png). Les clients
// mail n'affichent pas le SVG : ce script dessine puis exporte en PNG.
// À relancer après une retouche : node scripts/mail-art.mjs (Playwright requis).
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');

const OUT = fileURLToPath(new URL('../public/img/mail/', import.meta.url));
const C = {
  rose: '#e8175d', deep: '#a80f45', pale: '#fde3ec', blush: '#f9b9cf', ink: '#17181c', white: '#ffffff',
  sun: '#ffc145', sky: '#8fb4f0', mint: '#9edbc0', blue: '#1d9bf0', grey: '#e4e6eb',
  skinA: '#8d5133', shadeA: '#70391f', skinB: '#6a3a22', shadeB: '#4f2815',
};
const heart = (x, y, s, fill, rot = 0) =>
  `<path transform="translate(${x} ${y}) rotate(${rot}) scale(${s})" fill="${fill}" d="M0 30C-38 4-46-12-40-26-34-40-12-42 0-24 12-42 34-40 40-26 46-12 38 4 0 30Z"/>`;
const spark = (x, y, s, fill) =>
  `<path transform="translate(${x} ${y}) scale(${s})" fill="${fill}" d="M0-14C2-4 4-2 14 0 4 2 2 4 0 14-2 4-4 2-14 0-4-2-2-4 0-14Z"/>`;

// Buste centré en (0,0), environ 150 de large. Le cadre du dessin le coupe.
const woman = (top = C.rose) => `<g>
  <circle cx="0" cy="-28" r="66" fill="${C.ink}"/><circle cx="-44" cy="6" r="33" fill="${C.ink}"/><circle cx="44" cy="6" r="33" fill="${C.ink}"/><circle cx="-34" cy="-58" r="30" fill="${C.ink}"/><circle cx="34" cy="-58" r="30" fill="${C.ink}"/>
  <path d="M-80 130C-78 84-46 68-18 64L-18 36 18 36 18 64C46 68 78 84 80 130Z" fill="${C.skinA}"/>
  <path d="M-18 42C-8 56 10 56 18 42L18 62C6 72-10 70-18 62Z" fill="${C.shadeA}"/>
  <path d="M-84 130C-82 92-62 80-44 74-30 104 30 104 44 74 62 80 82 92 84 130Z" fill="${top}"/>
  <path d="M-36-22C-36-52 36-52 36-22 37 16 20 47 0 47-20 47-37 16-36-22Z" fill="${C.skinA}"/>
  <path d="M-37-16C-30-38-8-46 8-42 24-38 34-28 37-16 40-52 20-62 0-62-20-62-40-52-37-16Z" fill="${C.ink}"/>
  <path d="M-24-7Q-16-14-8-7M8-7Q16-14 24-7" stroke="${C.ink}" stroke-width="3.6" fill="none" stroke-linecap="round"/>
  <path d="M-26-21Q-17-27-8-22M8-22Q17-27 26-21" stroke="${C.ink}" stroke-width="3" fill="none" stroke-linecap="round"/>
  <path d="M-1-3Q-5 8 2 10" stroke="${C.shadeA}" stroke-width="3" fill="none" stroke-linecap="round"/>
  <path d="M-15 19Q0 24 15 19 10 35 0 35-10 35-15 19Z" fill="${C.white}"/><path d="M-15 19Q0 24 15 19" stroke="${C.deep}" stroke-width="3.5" fill="none" stroke-linecap="round"/>
  <circle cx="-25" cy="9" r="6.5" fill="${C.rose}" opacity=".35"/><circle cx="25" cy="9" r="6.5" fill="${C.rose}" opacity=".35"/>
  <circle cx="-38" cy="24" r="8" fill="none" stroke="${C.sun}" stroke-width="4"/><circle cx="38" cy="24" r="8" fill="none" stroke="${C.sun}" stroke-width="4"/>
</g>`;
const man = (top = C.sky) => `<g>
  <path d="M-88 130C-86 84-48 72-20 66L-20 34 20 34 20 66C48 72 86 84 88 130Z" fill="${C.skinB}"/>
  <path d="M-20 40C-8 56 10 56 20 40L20 62C6 72-10 70-20 62Z" fill="${C.shadeB}"/>
  <path d="M-90 130C-88 90-58 78-32 71-18 92 18 92 32 71 58 78 88 90 90 130Z" fill="${top}"/>
  <circle cx="-39" cy="-4" r="9" fill="${C.skinB}"/><circle cx="39" cy="-4" r="9" fill="${C.skinB}"/>
  <path d="M-38-24C-38-56 38-56 38-24 39 18 22 48 0 48-22 48-39 18-38-24Z" fill="${C.skinB}"/>
  <path d="M-38 4C-35 42-20 54 0 54 20 54 35 42 38 4 32 16 26 15 16 14 6 10-6 10-16 14-26 15-32 16-38 4Z" fill="${C.ink}"/>
  <path d="M-40-16C-40-30-34-38-24-37-8-39 8-39 24-37 34-38 40-30 40-16 48-62 24-70 0-70-24-70-48-62-40-16Z" fill="${C.ink}"/>
  <circle cx="-15" cy="-10" r="4.2" fill="${C.ink}"/><circle cx="15" cy="-10" r="4.2" fill="${C.ink}"/>
  <path d="M-25-22Q-16-28-7-23M7-23Q16-28 25-22" stroke="${C.ink}" stroke-width="4" fill="none" stroke-linecap="round"/>
  <path d="M-1-6Q-5 4 2 6" stroke="${C.shadeB}" stroke-width="3" fill="none" stroke-linecap="round"/>
  <path d="M-15 22Q0 26 15 22 10 36 0 36-10 36-15 22Z" fill="${C.white}"/>
</g>`;

let n = 0;
// Carte de profil inclinée : photo, prénom (trait) et pastille.
const card = (x, y, rot, bg, person, w = 190, h = 250) => { const id = `c${n++}`; return `<g transform="translate(${x} ${y}) rotate(${rot})">
  <rect x="${-w / 2 + 6}" y="${-h / 2 + 10}" width="${w}" height="${h}" rx="26" fill="${C.ink}" opacity=".13"/>
  <rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="26" fill="${C.white}"/>
  <clipPath id="${id}"><rect x="${-w / 2 + 11}" y="${-h / 2 + 11}" width="${w - 22}" height="${h - 66}" rx="18"/></clipPath>
  <g clip-path="url(#${id})"><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" fill="${bg}"/><g transform="translate(0 ${-h / 2 + 11 + (h - 66) / 2 + (h > 200 ? -3 : 4)}) scale(${h > 200 ? .98 : .9})">${person}</g></g>
  <rect x="${-w / 2 + 18}" y="${h / 2 - 41}" width="82" height="13" rx="6.5" fill="${C.ink}"/><rect x="${-w / 2 + 18}" y="${h / 2 - 22}" width="54" height="8" rx="4" fill="${C.grey}"/>
</g>`; };
const phone = (x, y, rot, inner, w = 150, h = 244) => { const id = `p${n++}`; return `<g transform="translate(${x} ${y}) rotate(${rot})">
  <rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="26" fill="${C.ink}"/>
  <clipPath id="${id}"><rect x="${-w / 2 + 8}" y="${-h / 2 + 8}" width="${w - 16}" height="${h - 16}" rx="19"/></clipPath>
  <g clip-path="url(#${id})">${inner}</g><rect x="-20" y="${-h / 2 + 15}" width="40" height="9" rx="4.5" fill="${C.ink}"/></g>`; };
const badge = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path fill="${C.blue}" stroke="${C.white}" stroke-width="5" stroke-linejoin="round" d="${Array.from({ length: 24 }, (_, i) => { const a = (i * Math.PI) / 12, r = i % 2 ? 31 : 37; return `${i ? 'L' : 'M'}${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}`; }).join('')}Z"/><path d="M-14 1-4 11 15-10" stroke="${C.white}" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>`;

const ART = {
  accueil: [600, 400, `
    <path d="M42 232C20 120 130 26 260 48 350 62 400 18 482 62 590 120 588 290 482 346 380 398 300 346 210 366 120 386 58 330 42 232Z" fill="${C.pale}"/>
    ${card(196, 206, -10, C.sun, woman())}${card(404, 206, 10, C.mint, man(C.white))}
    <circle cx="300" cy="214" r="54" fill="${C.white}"/><circle cx="300" cy="214" r="45" fill="${C.rose}"/>${heart(300, 219, .6, C.white)}
    ${heart(300, 84, .5, C.rose, -8)}${heart(342, 52, .28, C.blush, 14)}${heart(520, 74, .34, C.rose, 16)}${heart(70, 96, .3, C.blush, -18)}
    ${spark(112, 48, 1.1, C.sun)}${spark(548, 318, 1.1, C.sun)}${spark(60, 316, .9, C.rose)}`],
  retour: [600, 400, `
    <path d="M52 214C30 104 150 34 290 44 420 52 566 92 560 214 554 330 430 372 292 366 160 362 70 316 52 214Z" fill="${C.pale}"/>
    ${phone(300, 200, -4, `<rect x="-110" y="-170" width="220" height="340" fill="${C.sun}"/><g transform="translate(0 4) scale(1.16)">${woman()}</g>
      <rect x="-82" y="92" width="164" height="42" rx="21" fill="${C.white}"/>${heart(0, 115, .36, C.rose)}`, 204, 316)}
    <g transform="translate(150 150) rotate(-7)"><path d="M-62-42H62A22 22 0 0 1 84-20V18A22 22 0 0 1 62 40H44L30 64 14 40H-62A22 22 0 0 1-84 18V-20A22 22 0 0 1-62-42Z" fill="${C.rose}"/><rect x="-58" y="-18" width="104" height="12" rx="6" fill="${C.white}"/><rect x="-58" y="6" width="66" height="12" rx="6" fill="${C.white}" opacity=".65"/></g>
    <g transform="translate(446 130) rotate(10)"><circle r="46" fill="${C.white}"/><path d="M0-27C15-27 20-15 20-3 20 8 24 12 28 17H-28C-24 12-20 8-20-3-20-15-15-27 0-27Z" fill="${C.ink}"/><path d="M-8 22A8 8 0 0 0 8 22Z" fill="${C.ink}"/><circle cx="20" cy="-21" r="12" fill="${C.rose}"/></g>
    ${heart(466, 262, .5, C.rose, 12)}${heart(512, 222, .28, C.blush, -10)}${heart(118, 286, .36, C.blush, -14)}
    ${spark(78, 92, 1.1, C.sun)}${spark(528, 78, 1, C.sun)}${spark(170, 330, .9, C.rose)}${spark(452, 330, .9, C.sun)}`],
  profil: [360, 240, `
    <ellipse cx="180" cy="128" rx="160" ry="100" fill="${C.pale}"/>
    <rect x="76" y="40" width="188" height="172" rx="24" fill="${C.ink}" opacity=".12" transform="translate(5 8)"/><rect x="76" y="40" width="188" height="172" rx="24" fill="${C.white}"/>
    <clipPath id="av"><circle cx="128" cy="92" r="35"/></clipPath><circle cx="128" cy="92" r="35" fill="${C.sun}"/><g clip-path="url(#av)"><g transform="translate(128 92) scale(.5)">${woman()}</g></g>
    <rect x="176" y="74" width="66" height="13" rx="6.5" fill="${C.ink}"/><rect x="176" y="96" width="44" height="9" rx="4.5" fill="${C.grey}"/>
    <rect x="96" y="144" width="52" height="22" rx="11" fill="${C.rose}"/><rect x="154" y="144" width="40" height="22" rx="11" fill="${C.sky}"/><rect x="96" y="174" width="38" height="22" rx="11" fill="${C.mint}"/><rect x="140" y="174" width="58" height="22" rx="11" fill="${C.sun}"/>
    <g transform="translate(262 156) rotate(38)"><rect x="-13" y="-76" width="26" height="92" fill="${C.rose}"/><rect x="-13" y="-76" width="9" height="92" fill="${C.deep}"/><path d="M-13 16 0 44 13 16Z" fill="#f6d3b3"/><path d="M-5 33 0 44 5 33Z" fill="${C.ink}"/><rect x="-13" y="-88" width="26" height="13" fill="${C.grey}"/><rect x="-13" y="-104" width="26" height="18" rx="8" fill="${C.blush}"/></g>
    ${spark(50, 62, 1, C.sun)}${heart(318, 196, .26, C.rose, 12)}`],
  photos: [360, 240, `
    <ellipse cx="180" cy="128" rx="160" ry="100" fill="#fff1d6"/>
    ${card(108, 122, -15, C.sky, '<path d="M-90 60-30-10 10 34 40 4 100 60V140H-90Z" fill="#4c8a6c"/><circle cx="18" cy="-26" r="13" fill="#ffc145"/>', 118, 158)}
    ${card(252, 122, 15, C.blush, '<g transform="translate(0 2)"><ellipse cx="0" cy="26" rx="50" ry="13" fill="#fff"/><path d="M-38 6H38C38 34 20 42 0 42S-38 34-38 6Z" fill="#e8175d"/><ellipse cx="0" cy="6" rx="38" ry="11" fill="#ffc145"/><path d="M-12-16Q-20-26-12-36M4-16Q-4-26 4-36M20-16Q12-26 20-36" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/></g>', 118, 158)}
    ${card(180, 116, 0, C.sun, `<g transform="translate(0 6) scale(.78)">${man(C.rose)}</g>`, 128, 176)}
    <g transform="translate(262 190) rotate(-8)"><rect x="-44" y="-26" width="88" height="58" rx="13" fill="${C.ink}"/><rect x="-18" y="-37" width="36" height="16" rx="6" fill="${C.ink}"/><circle r="20" cy="4" fill="${C.white}"/><circle r="14" cy="4" fill="${C.sky}"/><circle r="5" cx="-4" cy="0" fill="${C.white}"/><circle cx="32" cy="-14" r="5" fill="${C.rose}"/></g>
    ${spark(58, 40, 1, C.rose)}${spark(312, 50, .9, C.sun)}`],
  verification: [360, 240, `
    <ellipse cx="180" cy="128" rx="160" ry="100" fill="#e3eefe"/>
    ${phone(180, 122, -5, `<rect x="-80" y="-130" width="160" height="260" fill="${C.sun}"/><g transform="translate(0 6) scale(.84)">${woman(C.white)}</g>
      <path d="M-50-52V-68H-34M34-68H50V-52M50 46V62H34M-34 62H-50V46" stroke="${C.white}" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cy="92" r="14" fill="${C.white}"/><circle cy="92" r="9.5" fill="${C.rose}"/>`, 142, 224)}
    ${badge(262, 70, 1)}${spark(70, 70, 1.1, C.sun)}${heart(82, 180, .3, C.rose, -14)}${spark(306, 168, .8, C.rose)}`],
  message: [360, 240, `
    <ellipse cx="180" cy="128" rx="160" ry="100" fill="${C.pale}"/>
    <path d="M72 44H212A24 24 0 0 1 236 68V108A24 24 0 0 1 212 132H112L82 156V132H72A24 24 0 0 1 48 108V68A24 24 0 0 1 72 44Z" fill="${C.rose}"/>
    <rect x="72" y="68" width="118" height="12" rx="6" fill="${C.white}"/><rect x="72" y="92" width="76" height="12" rx="6" fill="${C.white}" opacity=".65"/>
    <path d="M172 122H286A24 24 0 0 1 310 146V172A24 24 0 0 1 286 196H278V218L250 196H172A24 24 0 0 1 148 172V146A24 24 0 0 1 172 122Z" fill="${C.ink}" stroke="${C.pale}" stroke-width="6"/>
    <circle cx="200" cy="159" r="7.5" fill="${C.white}"/><circle cx="229" cy="159" r="7.5" fill="${C.white}"/><circle cx="258" cy="159" r="7.5" fill="${C.white}"/>
    <path d="M206 30Q244 4 272 42" stroke="${C.sky}" stroke-width="4" stroke-dasharray="3 10" fill="none" stroke-linecap="round"/>
    <g transform="translate(292 62) rotate(8)"><path d="M-30 4 34-28 14 32 0 12Z" fill="${C.sky}"/><path d="M0 12 34-28-10 8-8 28Z" fill="#5f8fdc"/></g>
    ${heart(74, 196, .3, C.rose, -12)}${spark(38, 176, .8, C.sun)}`],
  prudence: [360, 240, `
    <ellipse cx="180" cy="128" rx="160" ry="100" fill="#e2f5ec"/>
    <path d="M180 22C208 42 236 48 264 48V112C264 166 226 200 180 220 134 200 96 166 96 112V48C124 48 152 42 180 22Z" fill="${C.rose}"/>
    <path d="M180 22C208 42 236 48 264 48V112C264 166 226 200 180 220Z" fill="${C.deep}" opacity=".45"/>
    ${heart(180, 122, 1.22, C.white)}<path d="M160 112 175 127 202 98" stroke="${C.rose}" stroke-width="10" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    ${spark(62, 84, 1.1, C.sun)}${spark(304, 74, .9, C.rose)}${heart(308, 172, .26, C.rose, 14)}${spark(70, 176, .7, C.rose)}`],
};

// Pictogrammes des réseaux (tracés Simple Icons, licence CC0), dans une pastille.
const SOCIAL = {
  tiktok: 'M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z',
  facebook: 'M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z',
  instagram: 'M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077',
};
for (const [name, d] of Object.entries(SOCIAL)) {
  ART[name] = [44, 44, `<rect x="1" y="1" width="42" height="42" rx="13" fill="${C.white}" stroke="${C.grey}" stroke-width="1.5"/><path transform="translate(12 12) scale(.8333)" fill="#4b505c" d="${d}"/>`];
}

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
for (const [name, [w, h, body]] of Object.entries(ART)) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  await page.setContent(`<style>*{margin:0}svg{display:block}</style><svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`);
  await page.screenshot({ path: `${OUT}${name}.png` });
  await page.close();
}
await browser.close();
