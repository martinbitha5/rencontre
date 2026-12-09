// Outil de migration (une fois) : transforme une page .astro en route React
// pour TanStack Start, en gardant le HTML et le CSS d'origine.
import { readFileSync } from 'node:fs';
import { parseDocument } from 'htmlparser2';

const ATTR = {
  class: 'className', for: 'htmlFor', tabindex: 'tabIndex', readonly: 'readOnly',
  maxlength: 'maxLength', minlength: 'minLength', autocomplete: 'autoComplete',
  inputmode: 'inputMode', srcset: 'srcSet', crossorigin: 'crossOrigin', novalidate: 'noValidate',
  colspan: 'colSpan', rowspan: 'rowSpan', enctype: 'encType', datetime: 'dateTime',
  autofocus: 'autoFocus', spellcheck: 'spellCheck', contenteditable: 'contentEditable',
  'accept-charset': 'acceptCharset', 'http-equiv': 'httpEquiv', fetchpriority: 'fetchPriority',
  referrerpolicy: 'referrerPolicy', allowfullscreen: 'allowFullScreen', frameborder: 'frameBorder',
  'xlink:href': 'xlinkHref', 'xml:space': 'xmlSpace', 'xmlns:xlink': 'xmlnsXlink', enterkeyhint: 'enterKeyHint',
  itemprop: 'itemProp', itemscope: 'itemScope', itemtype: 'itemType',
};
const BOOL = new Set(['required', 'disabled', 'hidden', 'multiple', 'checked', 'selected', 'open', 'defer', 'async',
  'novalidate', 'readonly', 'autofocus', 'allowfullscreen', 'playsinline', 'muted', 'loop', 'autoplay', 'controls', 'reversed', 'itemscope']);
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const NO_WS = new Set(['table', 'thead', 'tbody', 'tfoot', 'tr', 'colgroup', 'select', 'datalist', 'optgroup', 'svg', 'g', 'defs', 'linearGradient', 'radialGradient', 'clipPath', 'mask', 'pattern', 'symbol', 'html', 'head']);

const camel = (s) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
function attrName(n, inSvg) {
  if (ATTR[n]) return ATTR[n];
  if (n.startsWith('data-') || n.startsWith('aria-')) return n;
  if (inSvg && n.includes('-')) return camel(n);
  if (n.includes(':')) return camel(n.replace(':', '-'));
  return n;
}
function styleObj(css) {
  const out = [];
  for (const decl of css.split(';')) {
    const i = decl.indexOf(':');
    if (i < 0) continue;
    const k = decl.slice(0, i).trim(); const v = decl.slice(i + 1).trim();
    if (!k) continue;
    const key = k.startsWith('--') ? JSON.stringify(k) : camel(k.replace(/^-ms-/, 'ms-'));
    out.push(`${key}: ${JSON.stringify(v)}`);
  }
  return `{{ ${out.join(', ')} }}`;
}
const esc = (t) => (/[{}<>&]/.test(t) || t.includes('"') && false ? `{${JSON.stringify(t)}}` : t);

export const warnings = [];
function attrs(el, inSvg) {
  const parts = [];
  for (const [n0, v] of Object.entries(el.attribs)) {
    const n = n0;
    if (/^on[a-z]+$/i.test(n)) { warnings.push(`handler ${n}="${v}" sur <${el.name}>`); parts.push(`data-todo-${n}=${JSON.stringify(v)}`); continue; }
    if (n === 'style') { parts.push(`style=${styleObj(v)}`); continue; }
    if (n.startsWith('set:') || n.startsWith('is:') || n.startsWith('define:') || n.startsWith('class:')) { warnings.push(`directive ${n} sur <${el.name}>`); continue; }
    let name = attrName(n.toLowerCase() === n ? n : n, inSvg);
    if ((el.name === 'input' || el.name === 'textarea') && n === 'value') name = 'defaultValue';
    if (el.name === 'input' && n === 'checked') name = 'defaultChecked';
    if (el.name === 'option' && n === 'selected') { warnings.push('option selected'); }
    if (v === '' && BOOL.has(n.toLowerCase())) { parts.push(name); continue; }
    if (/^\{[\s\S]*\}$/.test(v)) { parts.push(`${name}=${v}`); continue; }
    parts.push(`${name}=${JSON.stringify(v)}`);
  }
  return parts.length ? ' ' + parts.join(' ') : '';
}

const PHRASING = new Set(['a', 'span', 'b', 'strong', 'em', 'i', 'small', 'code', 'br', 'img', 'abbr', 'time', 'mark', 'sup', 'sub', 'kbd', 'u', 's', 'q', 'cite', 'wbr', 'label', 'button', 'input', 'select', 'textarea']);
const isInlineNode = (n) => n.type === 'text' || (n.type === 'tag' && PHRASING.has(n.name));
const allPhrasing = (n) => n.children.every((c) => c.type === 'text' || (c.type === 'tag' && PHRASING.has(c.name) && c.name !== 'textarea' && c.name !== 'select' && allPhrasing(c)));

function inlineText(t) {
  const x = t.replace(/\s+/g, ' ');
  return /[{}<>]/.test(x) ? `{${JSON.stringify(x)}}` : x;
}
function inline(nodes, inSvg) {
  let out = '';
  for (const n of nodes) {
    if (n.type === 'text') out += inlineText(n.data);
    else if (n.type === 'comment') continue;
    else if (n.type === 'tag') {
      const a = attrs(n, inSvg);
      if (VOID.has(n.name) || !n.children.length) out += `<${n.name}${a} />`;
      else out += `<${n.name}${a}>${inline(n.children, inSvg)}</${n.name}>`;
    }
  }
  return out;
}

export function toJsx(nodes, depth = 0, parent = '', inSvg = false) {
  const pad = '  '.repeat(depth);
  let out = '';
  const list = nodes.filter((n) => n.type !== 'comment' || n.data.trim());
  list.forEach((n, i) => {
    if (n.type === 'comment') {
      const c = n.data.trim().replace(/\*\//g, '* /');
      out += `${pad}{/* ${c.replace(/\n\s*/g, ' ')} */}\n`;
    } else if (n.type === 'text') {
      if (parent === 'textarea' || parent === 'pre') { out += `{${JSON.stringify(n.data)}}`; return; }
      const t = n.data.replace(/\s+/g, ' ');
      if (t === ' ') {
        // Un espace entre deux éléments en ligne compte à l'affichage
        // (deux boutons côte à côte) ; entre deux blocs, il ne compte pas.
        const prev = list[i - 1]; const next = list[i + 1];
        if (!NO_WS.has(parent) && !inSvg && prev && next && isInlineNode(prev) && isInlineNode(next)) out += `${pad}{' '}\n`;
        return;
      }
      if (!t) return;
      const prev = list[i - 1]; const next = list[i + 1];
      const lead = t.startsWith(' ') && prev && isInlineNode(prev) ? "{' '}" : '';
      const trail = t.endsWith(' ') && next && isInlineNode(next) ? "{' '}" : '';
      out += `${pad}${lead}${inlineText(t.trim())}${trail}\n`;
    } else if (n.type === 'tag' || n.type === 'script' || n.type === 'style') {
      const svg = inSvg || n.name === 'svg';
      if (n.type === 'script' || n.type === 'style') {
        warnings.push(`${n.type} dans le corps (${(n.children[0]?.data || '').length} car.)`);
        out += `${pad}{/* TODO ${n.type} */}\n`; return;
      }
      if (n.name === 'Analytics') { out += `${pad}<Analytics />\n`; return; }
      const a = attrs(n, svg);
      if (VOID.has(n.name) || !n.children.length) { out += `${pad}<${n.name}${a} />\n`; return; }
      if (n.name === 'textarea') { out += `${pad}<textarea${a} defaultValue=${JSON.stringify(n.children.map((c) => c.data).join(''))} />\n`; return; }
      if (!svg && allPhrasing(n)) {
        const body = inline(n.children, svg).replace(/^ /, '').replace(/ $/, '');
        // Espaces de bord : ils ne comptent que si le voisin est en ligne,
        // et sont alors portés par les nœuds texte voisins.
        out += `${pad}<${n.name}${a}>${body}</${n.name}>\n`; return;
      }
      let kids = n.children;
      // Un <tr> posé directement dans <table> : le navigateur ajoute un
      // <tbody> ; on l'écrit nous-mêmes pour que React retrouve le même arbre.
      if (n.name === 'table' && kids.some((c) => c.name === 'tr')) {
        kids = [{ type: 'tag', name: 'tbody', attribs: {}, children: kids }];
      }
      out += `${pad}<${n.name}${a}>\n${toJsx(kids, depth + 1, n.name, svg)}${pad}</${n.name}>\n`;
    }
  });
  return out;
}

export function splitAstro(file) {
  const src = readFileSync(file, 'utf8');
  const m = src.match(/^---\n([\s\S]*?)\n---\n/);
  const front = m ? m[1] : '';
  const html = m ? src.slice(m[0].length) : src;
  const doc = parseDocument(html, { lowerCaseAttributeNames: false, lowerCaseTags: false, recognizeSelfClosing: true, decodeEntities: true });
  const find = (nodes, name) => { for (const n of nodes) { if (n.name === name) return n; const r = n.children && find(n.children, name); if (r) return r; } return null; };
  return { front, head: find(doc.children, 'head'), body: find(doc.children, 'body'), html };
}

// Tête de page -> objet head() de TanStack Router.
export function headOf(head) {
  const meta = []; const links = []; const styles = []; const scripts = []; let title = '';
  for (const n of head.children) {
    if (n.type !== 'tag' && n.type !== 'script' && n.type !== 'style') continue;
    const a = { ...n.attribs };
    if (n.name === 'title') title = n.children.map((c) => c.data).join('');
    else if (n.name === 'meta') { if (a.charset || a.name === 'viewport') continue; meta.push(a); }
    else if (n.name === 'link') {
      if (a.href && !/^(https?:|\/)/.test(a.href)) a.href = '/' + a.href.replace(/^\.\.\//, '');
      if ('crossorigin' in a) { a.crossOrigin = a.crossorigin || 'anonymous'; delete a.crossorigin; }
      links.push(a);
    } else if (n.name === 'style') styles.push({ children: n.children.map((c) => c.data).join('') });
    else if (n.name === 'script') {
      const type = a.type; const body = n.children.map((c) => c.data).join('');
      if (type === 'application/ld+json') scripts.push({ type, children: body.trim() });
      else warnings.push('script de tête ' + JSON.stringify(a));
    } else if (n.name === 'Analytics') {}
    else warnings.push('tête: <' + n.name + '>');
  }
  if (title) meta.unshift({ title });
  return { meta, links, styles, scripts };
}
