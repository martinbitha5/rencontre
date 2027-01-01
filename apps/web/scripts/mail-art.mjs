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

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
for (const [name, [w, h, body]] of Object.entries(ART)) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  await page.setContent(`<style>*{margin:0}svg{display:block}</style><svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`);
  await page.screenshot({ path: `${OUT}${name}.png` });
  await page.close();
}
await browser.close();
