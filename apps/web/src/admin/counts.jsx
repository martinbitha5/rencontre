// Compteurs de la barre latérale et pastille « urgent » de l'en-tête.
import { rpc, set, ui } from './core.jsx';

function setCount(key, n, alert) {
  set({ counts: { ...ui.counts, [key]: { n: n || 0, alert: alert === undefined ? ui.counts[key]?.alert : !!alert } } });
}

export function paintCounts(d) {
  const open = d.reports.pending + d.reports.in_review;
  setCount('reports', open, false);
  setCount('safety', d.safety.csae_open, true);
  setCount('photos', d.safety.photos_flagged, false);
  // Pastille rouge dans l'en-tête : les dossiers « mineur suspecté » passent
  // avant tout, quelle que soit la page ouverte.
  set({ urgent: d.safety.csae_open || 0 });
}

// Le nombre de vérifications en attente ne vient pas du tableau de bord : un
// compte indexé séparé coûte moins cher que de refaire toute l'agrégation.
export async function paintVerifCount() {
  try {
    const v = await rpc('admin_list_verifications', { p_status: 'pending', p_limit: 1, p_offset: 0 });
    setCount('verif', v.pending);
  } catch { /* file indisponible : pas de compteur */ }
}

export async function paintMailCount() {
  try {
    const c = await rpc('admin_inbound_mail_counts');
    setCount('mail', c.new, !!c.securite_new);
  } catch { /* file indisponible : pas de compteur */ }
}

export async function paintPartnerCount() {
  try {
    const d = await rpc('admin_list_partners', { p_status: 'pending' });
    setCount('partners', (d.counts?.pending || 0) + (d.counts?.requests || 0));
  } catch { /* pas de compteur */ }
}
