// Backoffice Zola : réservé à l'équipe, jamais indexé, sans mesure
// d'audience. Tout l'écran vit dans src/admin/ (React). La page pré-rendue
// ne montre rien tant que la session n'est pas vérifiée dans le navigateur.
import { createFileRoute } from '@tanstack/react-router';
import { ICON_AND_FONT_LINKS } from '../lib/head';
import Admin from '../admin/Admin.jsx';

// Le numéro de version change à chaque construction : le navigateur et le
// CDN Hostinger ne servent plus une ancienne feuille gardée en cache.
declare const __BUILD_ID__: string;

export const Route = createFileRoute('/admin')({
  head: () => ({
    meta: [
      { title: 'Backoffice Zola' },
      { name: 'robots', content: 'noindex, nofollow' },
    ],
    links: [
      ...ICON_AND_FONT_LINKS,
      { rel: 'preconnect', href: 'https://sbsxgwdpdjxsrxcccwno.supabase.co' },
      // Chemin ABSOLU : ouvert en /admin/ (barre finale), un lien relatif
      // cherchait /admin/admin.css et le backoffice s'affichait sans style.
      { rel: 'stylesheet', href: `/admin.css?v=${__BUILD_ID__}` },
      // Styles propres à chaque zone du backoffice (refonte du 15/12/2026).
      ...['dashboard', 'moderation', 'members', 'events', 'mail', 'settings'].map((zone) => (
        { rel: 'stylesheet', href: `/admin-css/${zone}.css?v=${__BUILD_ID__}` }
      )),
      // Console « registre » aux couleurs de Zola : chargée en DERNIER pour
      // recolorer et réaménager le cadre par-dessus admin.css (refonte du
      // 02/01/2027, arbre + panneau).
      { rel: 'stylesheet', href: `/admin-css/console.css?v=${__BUILD_ID__}` },
    ],
  }),
  component: Admin,
});
