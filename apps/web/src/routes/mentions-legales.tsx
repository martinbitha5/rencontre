
import { createFileRoute } from '@tanstack/react-router';
import { ICON_AND_FONT_LINKS } from '../lib/head';
import Analytics from '../components/Analytics';


export const Route = createFileRoute('/mentions-legales')({
  head: () => ({
    meta: [
      { title: "Mentions légales | Zola" },
      { property: "og:site_name", content: "Zola" },
      { property: "og:locale", content: "fr_CD" },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://zola-rdc.com/mentions-legales" },
      { property: "og:title", content: "Mentions légales | Zola" },
      { property: "og:image", content: "https://zola-rdc.com/og-image.jpg" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "description", content: "Éditeur, directeur de la publication, hébergement et propriété intellectuelle du service Zola." },
      { name: "theme-color", content: "#ffffff" },
    ],
    links: [
      { rel: "canonical", href: "https://zola-rdc.com/mentions-legales" },
      ...ICON_AND_FONT_LINKS,
      { rel: "stylesheet", href: "/theme.css" },
      { rel: "stylesheet", href: "/legal.css" },
    ],
    styles: [],
    scripts: [],
  }),
  component: Page,
});

function Page() {
  return (
    <>
      <nav className="topbar"><a className="brand" href="/">ZOLA</a> <a className="back" href="/">Accueil</a></nav>
      <div className="hero">
        <div className="hero-inner">
          <span className="kicker">Informations légales</span>
          <h1>Mentions légales</h1>
          <p className="updated">À jour au 30 juillet 2026.</p>
        </div>
      </div>
      <main>
        <section id="editeur">
          <h2>Éditeur du service</h2>
          <p>L'application Zola et le site qui l'accompagne sont édités et exploités par :</p>
          <table className="facts">
            <tbody>
              <tr>
                <th>Dénomination sociale</th>
                <td>Goblaire Ltd</td>
              </tr>
              <tr>
                <th>Forme juridique</th>
                <td>Private company limited by shares, société de droit anglais</td>
              </tr>
              <tr>
                <th>Numéro d'immatriculation</th>
                <td>16239328</td>
              </tr>
              <tr>
                <th>Registre</th>
                <td>Companies House, Angleterre et pays de Galles</td>
              </tr>
              <tr>
                <th>Date de constitution</th>
                <td>10 février 2025</td>
              </tr>
              <tr>
                <th>Siège social</th>
                <td>20 Wenlock Road, Londres N1 7GU, Angleterre</td>
              </tr>
              <tr>
                <th>Capital social</th>
                <td>1 GBP</td>
              </tr>
              <tr>
                <th>Directeur</th>
                <td>Martin Bitha</td>
              </tr>
              <tr>
                <th>Contact</th>
                <td><a href="mailto:contact@zola-rdc.com">contact@zola-rdc.com</a></td>
              </tr>
              <tr>
                <th>Support</th>
                <td><a href="mailto:support@zola-rdc.com">support@zola-rdc.com</a></td>
              </tr>
              <tr>
                <th>Sécurité des enfants</th>
                <td><a href="mailto:securite@zola-rdc.com">securite@zola-rdc.com</a></td>
              </tr>
            </tbody>
          </table>
        </section>
        <section id="publication">
          <h2>Directeur de la publication</h2>
          <p>Martin Bitha, en qualité de directeur de Goblaire Ltd. Il assure également la fonction de responsable de la sécurité et de la conformité, notamment pour les questions relevant de la <a href="/securite-enfants">protection des mineurs</a>.</p>
        </section>
        <section id="hebergement">
          <h2>Hébergement</h2>
          <ul>
            <li><strong>Site web</strong> : Vercel Inc., États-Unis. Site : <a href="https://vercel.com" rel="noopener">vercel.com</a>.</li>
            <li><strong>Application et données des membres</strong> : Supabase, infrastructure située dans l'Union européenne, région Irlande. Site : <a href="https://supabase.com" rel="noopener">supabase.com</a>.</li>
          </ul>
          <p>Le détail des traitements et des transferts figure dans la <a href="/confidentialite">politique de confidentialité</a>.</p>
        </section>
        <section id="distribution">
          <h2>Distribution de l'application</h2>
          <p>L'application est distribuée par l'App Store d'Apple et par Google Play. Les achats effectués via ces plateformes sont facturés par elles, selon leurs conditions et dans leur devise.</p>
          <h2>Paiements</h2>
          <p>Les paiements effectués depuis l'application en République démocratique du Congo, par Mobile Money ou par carte, sont traités par <strong>Interswitch</strong>, via son service de paiement MultiPay. Goblaire Ltd n'a accès à aucune coordonnée bancaire des utilisateurs.</p>
          <p>Les conditions applicables aux achats, les moyens de paiement acceptés et la politique de remboursement figurent à l'article 8 et à l'article 9 des <a href="/conditions">conditions générales</a>.</p>
        </section>
        <section id="propriete">
          <h2>Propriété intellectuelle</h2>
          <p>Le nom Zola, le logo, l'identité visuelle, les textes du site et de l'application, l'interface et le code source sont la propriété de Goblaire Ltd et sont protégés par le droit de la propriété intellectuelle.</p>
          <p>Toute reproduction, adaptation, extraction ou réutilisation, totale ou partielle, sans autorisation écrite préalable, est interdite. Les contenus publiés par les membres restent leur propriété, dans les conditions prévues à l'article 6 des <a href="/conditions">conditions générales</a>.</p>
        </section>
        <section id="signalement">
          <h2>Signaler un contenu illicite</h2>
          <p>Le moyen le plus rapide reste le bouton Signaler présent sur chaque profil et dans chaque conversation de l'application. À défaut, écrivez à <a href="mailto:support@zola-rdc.com">support@zola-rdc.com</a> en décrivant le contenu concerné et la raison du signalement.</p>
          <p>Les signalements concernant un mineur sont traités en priorité absolue et suivent la procédure décrite sur la page <a href="/securite-enfants">sécurité des enfants</a>.</p>
        </section>
        <section id="conditions">
          <h2>Documents contractuels</h2>
          <ul>
            <li><a href="/conditions">Conditions générales d'utilisation</a></li>
            <li><a href="/confidentialite">Politique de confidentialité</a></li>
            <li><a href="/securite-enfants">Politique de sécurité des enfants</a></li>
            <li><a href="/conseils">Conseils et sécurité</a></li>
          </ul>
        </section>
      </main>
      <footer>
        <nav className="foot-nav"><a href="/blog">Blog</a> <a href="/faq">F.A.Q</a> <a href="/conditions">Conditions générales</a> <a href="/confidentialite">Confidentialité</a> <a href="/conseils">Conseils et sécurité</a> <a href="/securite-enfants">Sécurité des enfants</a> <a href="/mentions-legales">Mentions légales</a> <a href="/contact">Contact</a></nav>
        <p className="foot-copy">© 2026 GOBLAIRE group. Tous droits réservés.</p>
      </footer>
      <Analytics />
    </>
  );
}
