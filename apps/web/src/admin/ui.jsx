// Backoffice Zola : briques d'interface communes (refonte du 15/12/2026).
// Les pages les assemblent ; le style vit dans /admin.css (.kpis, .filterbar,
// .bulkbar, .list-foot). Toutes rendent des éléments React via h().
import { h } from './core.jsx';

// Bande d'indicateurs d'un seul tenant.
//   items : [{ label, value, sub, trend: 'up' | 'down', alert, onclick }]
export function kpiStrip(items) {
  return h('section', { class: 'kpis' },
    ...items.filter(Boolean).map((it) => h(it.onclick ? 'button' : 'div', {
      class: `kpi${it.alert ? ' alert' : ''}`,
      type: it.onclick ? 'button' : undefined,
      onclick: it.onclick,
    },
    h('div', { class: 'label', text: it.label }),
    h('div', { class: 'value', text: it.value }),
    it.sub ? h('div', { class: `sub${it.trend ? ` ${it.trend}` : ''}`, text: it.sub }) : null)));
}

const CARET = '<svg class="fcaret" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';

// Barre de filtres en pastilles, façon Stripe : « Sexe Femme × ».
// Chaque pastille cache un vrai <select> : accessible au clavier et natif au
// téléphone.
//   filters : [{ key, label, value, options: [{ value, label }], onchange(value) }]
//             value null = filtre inactif ; options sans l'entrée « Tous ».
//   extra   : éléments ajoutés au bout de la barre (recherche, boutons).
export function filterBar(filters, { onclear, extra } = {}) {
  const active = filters.filter((f) => f.value !== null && f.value !== undefined && f.value !== '');
  return h('div', { class: 'filterbar' },
    ...filters.map((f) => {
      const on = f.value !== null && f.value !== undefined && f.value !== '';
      const current = on ? f.options.find((o) => String(o.value) === String(f.value)) : null;
      return h('span', { key: f.key, class: `fchip${on ? ' on' : ''}` },
        h('span', { class: 'fk', text: f.label }),
        on ? h('b', { text: current?.label ?? String(f.value) }) : null,
        on
          ? h('button', { type: 'button', class: 'fx', 'aria-label': `Retirer le filtre ${f.label}`, onclick: () => f.onchange(null) }, '×')
          : h('span', { svg: CARET, style: { display: 'inline-flex' } }),
        h('select', {
          'aria-label': f.label,
          value: on ? String(f.value) : '',
          onchange: (e) => f.onchange(e.target.value === '' ? null : e.target.value),
        },
        h('option', { value: '' }, `${f.label} : tous`),
        ...f.options.map((o) => h('option', { value: String(o.value) }, o.label))));
    }),
    active.length > 1 && onclear ? h('button', { type: 'button', class: 'link-btn fclear', onclick: onclear }, 'Tout effacer') : null,
    ...(extra || []));
}

// Barre d'actions sur les lignes cochées.
//   actions : [{ label, onclick }]
export function bulkBar(count, actions, oncancel) {
  if (!count) return null;
  return h('div', { class: 'bulkbar', role: 'toolbar' },
    h('b', { text: count > 1 ? `${count} sélectionnés` : '1 sélectionné' }),
    h('span', { class: 'sep' }),
    ...actions.map((a) => h('button', { type: 'button', onclick: a.onclick }, a.label)),
    h('button', { type: 'button', class: 'cancel', onclick: oncancel }, 'Annuler'));
}

// Pied de liste : « 1–50 sur 312 » et pagination.
export function listFoot(text, { prev, next } = {}) {
  return h('div', { class: 'list-foot' },
    h('span', { text }),
    h('span', { class: 'spacer' }),
    prev !== undefined ? h('button', { class: 'btn ghost sm', type: 'button', disabled: !prev, onclick: prev || undefined }, 'Précédent') : null,
    next !== undefined ? h('button', { class: 'btn ghost sm', type: 'button', disabled: !next, onclick: next || undefined }, 'Suivant') : null);
}

// En-tête d'un bloc : titre à gauche, lien ou bouton à droite.
export function blockHead(title, right) {
  return h('div', { class: 'block-head' }, h('h2', { text: title }), right || null);
}
