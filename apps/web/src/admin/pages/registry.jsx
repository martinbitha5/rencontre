// Backoffice Zola : Registre des réglages (« comme le registre de Windows »).
//
// Cette page est AUTONOME : un arbre de catégories à gauche, un panneau de
// « valeurs » à droite (colonnes Nom / Type / Valeur / Modifier). Chaque valeur
// est un réglage produit modifiable via RPC. AUCUNE écriture directe : la
// lecture passe par admin_settings_registry(), l'écriture par
// admin_set_setting(p_key, p_value) (migration 130), qui vérifient le rôle et
// journalisent l'action.
//
// -----------------------------------------------------------------------------
// COMMENT BRANCHER CETTE PAGE DANS LE MENU (arbre de nav.jsx)
// -----------------------------------------------------------------------------
// L'ossature (Admin.jsx / nav.jsx) est refaite en parallèle par un autre agent,
// donc ces fichiers ne sont PAS modifiés ici. Pour activer la page, trois
// petits ajouts réversibles :
//
//   1. nav.jsx — PAGE_LABELS : ajouter
//          registry: 'Registre',
//      puis ajouter 'registry' aux pages de la section « settings » :
//          { id: 'settings', ..., pages: ['team', 'audit', 'economy', 'nudges', 'registry', 'guide'], bottom: true }
//
//   2. pages.jsx (barrel) : ré-exporter la page
//          export { pageRegistry } from './pages/registry.jsx';
//
//   3. Admin.jsx — BUILDERS : ajouter
//          registry: pageRegistry,
//      (et l'ajouter à l'import depuis './pages.jsx').
//
// Rien d'autre : le cadre route alors /admin#registry vers pageRegistry(root).
// -----------------------------------------------------------------------------

import { useEffect, useState } from 'react';
import { createElement } from 'react';
import { h, rpc, ask, toast, errText, num, empty, pill } from '../core.jsx';

// Styles scopés, aux couleurs de Zola (accent #fd267a, dégradé flamme, rose
// doux #ffe1ea, Montserrat). Injectés une seule fois : la page reste autonome
// sans toucher admin.css.
const STYLE_ID = 'zola-registry-style';
const CSS = `
.zr { --zr-accent: #fd267a; --zr-accent-2: #ff6036; --zr-soft: #ffe1ea;
  --zr-ink: #18181b; --zr-muted: #71717a; --zr-line: #f0d9e1;
  font-family: 'Montserrat', system-ui, sans-serif; color: var(--zr-ink); }
.zr .zr-head { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; }
.zr .zr-badge { display: inline-flex; align-items: center; gap: 8px;
  padding: 6px 14px; border-radius: 999px; font-size: .72rem; font-weight: 700;
  letter-spacing: .04em; text-transform: uppercase; color: #fff;
  background: linear-gradient(120deg, var(--zr-accent), var(--zr-accent-2)); }
.zr .zr-head p { margin: 0; color: var(--zr-muted); font-size: .85rem; }
.zr .zr-layout { display: grid; grid-template-columns: 260px minmax(0, 1fr); gap: 18px;
  align-items: start; }
@media (max-width: 1024px) { .zr .zr-layout { grid-template-columns: 1fr; } }

.zr .zr-tree { border: 1px solid var(--zr-line); border-radius: 12px;
  background: #fff; overflow: hidden; }
.zr .zr-tree-title { padding: 12px 14px; font-size: .74rem; font-weight: 700;
  letter-spacing: .06em; text-transform: uppercase; color: var(--zr-muted);
  background: linear-gradient(90deg, var(--zr-soft), #fff); }
.zr .zr-node { display: flex; align-items: center; justify-content: space-between;
  gap: 8px; width: 100%; padding: 11px 14px; border: 0; background: none;
  font: inherit; font-size: .88rem; color: var(--zr-ink); text-align: left;
  cursor: pointer; border-top: 1px solid var(--zr-line); }
.zr .zr-node:hover { background: #fff5f8; }
.zr .zr-node.on { background: var(--zr-soft); color: var(--zr-accent);
  font-weight: 700; box-shadow: inset 3px 0 0 var(--zr-accent); }
.zr .zr-node .zr-n { background: #fff; border: 1px solid var(--zr-line);
  border-radius: 999px; padding: 1px 9px; font-size: .72rem; font-weight: 700;
  color: var(--zr-muted); }
.zr .zr-node.on .zr-n { color: var(--zr-accent); border-color: var(--zr-accent); }

.zr .zr-panel { border: 1px solid var(--zr-line); border-radius: 12px;
  background: #fff; overflow: hidden; min-width: 0; }
.zr .zr-panel-head { padding: 14px 16px; border-bottom: 1px solid var(--zr-line);
  display: flex; align-items: baseline; gap: 10px; }
.zr .zr-panel-head h2 { margin: 0; font-size: 1.02rem; font-weight: 800; }
.zr .zr-panel-head span { color: var(--zr-muted); font-size: .8rem; }
.zr table { width: 100%; border-collapse: collapse; }
.zr thead th { text-align: left; font-size: .72rem; font-weight: 700;
  letter-spacing: .04em; text-transform: uppercase; color: var(--zr-muted);
  padding: 10px 16px; border-bottom: 1px solid var(--zr-line); }
.zr tbody td { padding: 12px 16px; border-bottom: 1px solid var(--zr-line);
  vertical-align: top; font-size: .88rem; }
.zr tbody tr:last-child td { border-bottom: 0; }
.zr tbody tr:hover { background: #fff8fb; }
.zr .zr-name b { font-weight: 700; }
.zr .zr-key { font-family: ui-monospace, 'SFMono-Regular', Menlo, monospace;
  font-size: .74rem; color: var(--zr-muted); }
.zr .zr-desc { margin-top: 4px; color: var(--zr-muted); font-size: .78rem;
  max-width: 48ch; }
.zr .zr-type { display: inline-block; padding: 2px 10px; border-radius: 999px;
  font-size: .72rem; font-weight: 700; background: var(--zr-soft);
  color: var(--zr-accent); }
.zr .zr-val { font-weight: 700; font-variant-numeric: tabular-nums; }
.zr .zr-val .u { font-weight: 500; color: var(--zr-muted); margin-left: 4px;
  font-size: .8rem; }
.zr .zr-on { color: #15803d; } .zr .zr-off { color: var(--zr-muted); }
.zr .zr-edit { border: 1px solid var(--zr-accent); background: #fff;
  color: var(--zr-accent); border-radius: 8px; padding: 6px 14px; font: inherit;
  font-size: .8rem; font-weight: 700; cursor: pointer; white-space: nowrap; }
.zr .zr-edit:hover { background: var(--zr-accent); color: #fff; }
.zr .zr-locked { color: var(--zr-muted); font-size: .78rem; white-space: nowrap; }
.zr .zr-owner-tag { color: var(--zr-accent); font-size: .72rem; font-weight: 700; }
`;

function ensureStyle() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ID)) return;
  const el = document.createElement('style');
  el.id = STYLE_ID;
  el.textContent = CSS;
  document.head.append(el);
}

const TYPE_LABELS = { bascule: 'Bascule', nombre: 'Nombre', duree: 'Durée' };
const ROLE_LABELS = { owner: 'Propriétaire', admin: 'Administrateur', moderator: 'Modérateur' };

// Affichage de la valeur courante selon le type.
function valueCell(item) {
  if (item.value === null || item.value === undefined) {
    return h('span', { class: 'zr-locked', text: '—' });
  }
  if (item.type === 'bascule') {
    const on = Number(item.value) === 1;
    return h('span', { class: `zr-val ${on ? 'zr-on' : 'zr-off'}`, text: on ? 'Actif' : 'Inactif' });
  }
  return h('span', { class: 'zr-val' },
    num(item.value),
    item.unit ? h('span', { class: 'u', text: item.unit }) : null);
}

function Registry() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [active, setActive] = useState(0);

  const load = async () => {
    try {
      const d = await rpc('admin_settings_registry');
      setData(d);
      setError('');
    } catch (e) {
      setError(errText(e));
    }
  };

  useEffect(() => { ensureStyle(); load(); }, []);

  if (error) return h('div', { class: 'zr' }, h('div', { class: 'card' }, empty(error)));
  if (!data) return h('div', { class: 'zr' }, h('div', { class: 'card' }, empty('Chargement…')));

  const cats = data.categories || [];
  if (!cats.length) return h('div', { class: 'zr' }, h('div', { class: 'card' }, empty('Aucun réglage exposé.')));
  const current = cats[Math.min(active, cats.length - 1)];

  // Modale d'édition : select pour une bascule, champ nombre sinon.
  const openEdit = async (item) => {
    let field;
    if (item.type === 'bascule') {
      field = {
        name: 'v', label: item.label, type: 'select', value: String(Number(item.value) === 1 ? 1 : 0),
        options: [{ value: '1', label: 'Actif' }, { value: '0', label: 'Inactif' }],
      };
    } else {
      field = {
        name: 'v', label: `${item.label}${item.unit ? ` (${item.unit})` : ''}`,
        type: 'number', value: item.value === null ? '' : String(item.value),
      };
    }
    const res = await ask({
      title: 'Modifier le réglage',
      text: item.description,
      confirmLabel: 'Enregistrer',
      fields: [field],
    });
    if (!res) return;
    const raw = (res.v ?? '').trim();
    if (item.type !== 'bascule') {
      if (raw === '' || !/^-?\d+$/.test(raw)) { toast('Valeur invalide : entrez un nombre entier.', true); return; }
      const n = Number(raw);
      if (n < Number(item.min) || n > Number(item.max)) {
        toast(`Valeur hors plage (${num(item.min)} à ${num(item.max)}).`, true);
        return;
      }
    }
    try {
      await rpc('admin_set_setting', { p_key: item.key, p_value: Number(raw) });
      toast('Réglage enregistré.');
      await load();
    } catch (e) {
      toast(errText(e), true);
    }
  };

  const tree = h('div', { class: 'zr-tree' },
    h('div', { class: 'zr-tree-title', text: 'Catégories' }),
    ...cats.map((c, i) => h('button', {
      key: c.category, type: 'button',
      class: `zr-node${i === active ? ' on' : ''}`,
      onclick: () => setActive(i),
    },
      h('span', { text: c.category }),
      h('span', { class: 'zr-n', text: String((c.items || []).length) }))));

  const rows = (current.items || []).map((item) => h('tr', { key: item.key },
    h('td', { 'data-l': 'Nom', class: 'zr-name' },
      h('div', {},
        h('b', { text: item.label }),
        item.min_role === 'owner' ? h('span', { class: 'zr-owner-tag', text: '  • Propriétaire' }) : null),
      h('div', { class: 'zr-key', text: item.key }),
      item.description ? h('div', { class: 'zr-desc', text: item.description }) : null),
    h('td', { 'data-l': 'Type' }, h('span', { class: 'zr-type', text: TYPE_LABELS[item.type] || item.type })),
    h('td', { 'data-l': 'Valeur' }, valueCell(item)),
    h('td', { 'data-l': 'Modifier' },
      item.editable
        ? h('button', { class: 'zr-edit', type: 'button', onclick: () => openEdit(item) }, 'Modifier')
        : h('span', { class: 'zr-locked', title: `Réservé au rôle : ${ROLE_LABELS[item.min_role] || item.min_role}` }, 'Lecture seule'))));

  const panel = h('div', { class: 'zr-panel' },
    h('div', { class: 'zr-panel-head' },
      h('h2', { text: current.category }),
      h('span', { text: `${(current.items || []).length} valeur(s)` })),
    h('div', { class: 'table-wrap' },
      h('table', {},
        h('thead', {}, h('tr', {},
          h('th', {}, 'Nom'), h('th', {}, 'Type'), h('th', {}, 'Valeur'), h('th', {}, 'Modifier'))),
        h('tbody', {}, ...rows))));

  return h('div', { class: 'zr' },
    h('div', { class: 'zr-head' },
      h('span', { class: 'zr-badge', text: 'Registre' }),
      h('p', { text: `Tous les réglages de l'application, rangés par catégorie. Votre rôle : ${ROLE_LABELS[data.my_role] || data.my_role}.` })),
    h('div', { class: 'zr-layout' }, tree, panel));
}

// Point d'entrée attendu par le cadre : construit la page dans `root`.
export function pageRegistry(root) {
  ensureStyle();
  root.append(createElement(Registry));
}

export default Registry;
