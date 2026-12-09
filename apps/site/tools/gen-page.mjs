// node tools/gen-page.mjs <page.astro> <route-name> <url>
import { writeFileSync } from 'node:fs';
import { splitAstro, headOf, toJsx, warnings } from './astro2jsx.mjs';

const [file, name, url] = process.argv.slice(2);
const { front, head, body } = splitAstro(file);
const h = headOf(head);
const cssImports = [];
h.styles.forEach((s, i) => {
  const f = `${name}${i ? '-' + i : ''}.css`;
  writeFileSync(`src/styles/pages/${f}`, s.children.replace(/^\n/, '').replace(/\n\s*$/, '\n'));
  cssImports.push(`import css${i} from '../styles/pages/${f}?raw';`);
});
const hasAnalytics = /<Analytics\s*\/>/.test(head.children.map(String).join('')) || true;
const obj = (o) => '{ ' + Object.entries(o).map(([k, v]) => `${/^[a-zA-Z]\w*$/.test(k) ? k : JSON.stringify(k)}: ${JSON.stringify(v)}`).join(', ') + ' }';
const arr = (a) => (a.length ? '[\n' + a.map((o) => '      ' + obj(o) + ',').join('\n') + '\n    ]' : '[]');
const COMMON = ['/favicon.ico', '/favicon.svg', '/favicon-192.png', '/apple-touch-icon.png', '/fonts/montserrat-latin-wght-normal.woff2'];
const common = COMMON.every((href) => h.links.some((l) => l.href === href));
const firstCommon = h.links.findIndex((l) => COMMON.includes(l.href));
const links = common ? h.links.filter((l) => !COMMON.includes(l.href)) : h.links;
const linkItems = links.map((o) => '      ' + obj(o) + ',');
if (common) linkItems.splice(firstCommon, 0, '      ...ICON_AND_FONT_LINKS,');
const headSrc = `() => ({
    meta: ${arr(h.meta)},
    links: ${linkItems.length ? '[\n' + linkItems.join('\n') + '\n    ]' : '[]'},
    styles: [${h.styles.map((_, i) => `{ children: css${i} }`).join(', ')}],
    scripts: ${arr(h.scripts)},
  })`;
const jsx = toJsx(body.children, 3, 'body');
const usesAnalytics = /Analytics/.test(front);
const out = `${front.split('\n').filter((l) => l.startsWith('//')).join('\n')}
import { createFileRoute } from '@tanstack/react-router';
${common ? "import { ICON_AND_FONT_LINKS } from '../lib/head';\n" : ''}${usesAnalytics ? "import Analytics from '../components/Analytics';\n" : ''}${cssImports.join('\n')}

export const Route = createFileRoute('${url}')({
  head: ${headSrc},
  component: Page,
});

function Page() {
  return (
    <>
${jsx}${usesAnalytics ? '      <Analytics />\n' : ''}    </>
  );
}
`;
writeFileSync(`src/routes/${name}.tsx`, out);
console.log(name, 'ok', warnings.length ? '\n  ' + [...new Set(warnings)].join('\n  ') : '');
