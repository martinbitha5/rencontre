// Backoffice Zola : palette de commandes (⌘K ou Ctrl+K).
// Elle ouvre n'importe quelle page, ou cherche un membre par pseudo, e-mail
// ou identifiant DW-… : la recherche part vers la page Membres.
import { useEffect, useMemo, useRef, useState } from 'react';
import { set, state, go } from './core.jsx';
import { PAGE_LABELS, SECTIONS, sectionOf } from './nav.jsx';

const fold = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export const openPalette = () => set({ palette: true });
const closePalette = () => set({ palette: false });

export function Palette() {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const input = useRef(null);
  useEffect(() => { input.current?.focus(); }, []);

  const items = useMemo(() => {
    const query = fold(q.trim());
    const out = [];
    if (query) {
      out.push({
        key: 'member', group: 'Rechercher', label: `Membre « ${q.trim()} »`, hint: 'pseudo, e-mail ou DW-…',
        run: () => { state.userFilter.search = q.trim(); go('users'); },
      });
    }
    for (const s of SECTIONS) {
      for (const p of s.pages) {
        const label = PAGE_LABELS[p];
        if (!query || fold(`${label} ${s.label}`).includes(query)) {
          out.push({ key: p, group: 'Aller à', label, hint: s.label === label ? '' : s.label, run: () => go(p) });
        }
      }
    }
    return out;
  }, [q]);

  useEffect(() => { setSel(0); }, [q]);

  const run = (it) => { closePalette(); it?.run(); };
  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSel((i) => Math.min(i + 1, items.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((i) => Math.max(i - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); run(items[sel]); }
    else if (e.key === 'Escape') { e.preventDefault(); closePalette(); }
  };

  let lastGroup = null;
  return (
    <div className="pal-wrap" onClick={(e) => { if (e.target === e.currentTarget) closePalette(); }}>
      <div className="pal" role="dialog" aria-label="Palette de commandes">
        <div className="pal-input">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
          <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey}
            placeholder="Aller à une page, chercher un membre…" aria-label="Commande" />
          <kbd>Échap</kbd>
        </div>
        <div className="pal-list" role="listbox">
          {items.length === 0 ? <div className="pal-empty">Aucune page ne correspond.</div> : null}
          {items.map((it, i) => {
            const head = it.group !== lastGroup ? <div className="pal-group" key={`g-${it.group}`}>{it.group}</div> : null;
            lastGroup = it.group;
            return [head, (
              <button key={it.key} type="button" role="option" aria-selected={i === sel}
                className={`pal-item${i === sel ? ' on' : ''}${state.page === it.key ? ' current' : ''}`}
                onMouseEnter={() => setSel(i)} onClick={() => run(it)}>
                <span>{it.label}</span>
                {it.hint ? <small>{it.hint}</small> : null}
              </button>
            )];
          })}
        </div>
      </div>
    </div>
  );
}

// Pour l'en-tête : section de la page ouverte.
export { sectionOf };
