
import { createFileRoute } from '@tanstack/react-router';
import { ICON_AND_FONT_LINKS } from '../lib/head';
import Analytics from '../components/Analytics';


export const Route = createFileRoute('/securite-enfants')({
  head: () => ({
    meta: [
      { title: "Sécurité des enfants et lutte contre l'exploitation sexuelle | Zola" },
      { property: "og:site_name", content: "Zola" },
      { property: "og:locale", content: "fr_CD" },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://zola-rdc.com/securite-enfants" },
      { property: "og:title", content: "Sécurité des enfants | Zola" },
      { property: "og:image", content: "https://zola-rdc.com/og-image.jpg" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "description", content: "Politique de Zola contre l'exploitation et les abus sexuels sur mineurs : interdictions, signalement, mesures prises et contact du référent." },
      { name: "theme-color", content: "#ffffff" },
    ],
    links: [
      { rel: "canonical", href: "https://zola-rdc.com/securite-enfants" },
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
          <span className="kicker">Tolérance zéro</span>
          <h1>Sécurité des enfants</h1>
          <p className="updated">Politique de lutte contre l'exploitation et les abus sexuels sur mineurs. Version du 30 juillet 2026.</p>
        </div>
      </div>
      <main>
        <section>
          <p>Zola est une application de rencontre réservée aux adultes. Rien de ce qui touche à l'exploitation, à la sexualisation ou à la mise en danger d'un enfant n'y a sa place, sous aucune forme et sous aucun prétexte. Cette page décrit nos règles, ce que nous faisons quand un signalement nous parvient, et comment nous joindre en urgence.</p>
          <div className="alert">Si un enfant est en danger immédiat, contactez d'abord la police ou les services d'urgence de votre pays. Prévenez-nous ensuite : nous agissons vite, mais nous ne remplaçons pas les secours.</div>
        </section>
        <nav className="toc">
          <h2>Sommaire</h2>
          <ol>
            <li><a href="#age">Service strictement réservé aux adultes</a></li>
            <li><a href="#interdit">Ce qui est formellement interdit</a></li>
            <li><a href="#prevention">Comment nous prévenons</a></li>
            <li><a href="#signaler">Comment signaler</a></li>
            <li><a href="#reaction">Ce que nous faisons ensuite</a></li>
            <li><a href="#autorites">Signalement aux autorités</a></li>
            <li><a href="#referent">Référent sécurité des enfants</a></li>
            <li><a href="#ressources">Où trouver de l'aide</a></li>
          </ol>
        </nav>
        <section id="age">
          <h2>1. Service strictement réservé aux adultes</h2>
          <p>L'inscription est interdite aux moins de 18 ans. La date de naissance est demandée à l'inscription et contrôlée par notre serveur : un compte déclarant moins de 18 ans ne peut pas être créé.</p>
          <p>Tout compte que nous soupçonnons d'appartenir à un mineur est suspendu immédiatement, le temps de la vérification, puis supprimé si le doute persiste. Nous préférons fermer un compte à tort et le rouvrir ensuite plutôt que de laisser un mineur exposé.</p>
        </section>
        <section id="interdit">
          <h2>2. Ce qui est formellement interdit</h2>
          <ul>
            <li>La création, la détention, le partage, la demande ou la diffusion de tout contenu d'abus sexuel sur mineur, y compris les images générées ou modifiées par ordinateur, les dessins et les montages.</li>
            <li>La sexualisation d'un mineur sous quelque forme que ce soit, y compris dans un texte, une conversation privée ou une note vocale.</li>
            <li>Le grooming, c'est-à-dire toute manœuvre visant à établir un lien de confiance avec un mineur dans un but sexuel.</li>
            <li>La sextorsion et le chantage à l'image, quel que soit l'âge de la victime, et à plus forte raison lorsqu'il s'agit d'un mineur.</li>
            <li>La sollicitation d'un mineur en vue d'une rencontre, d'un contenu ou d'un acte à caractère sexuel.</li>
            <li>Toute activité facilitant la traite, le trafic ou l'exploitation d'un mineur, y compris la mise en relation et le transport.</li>
            <li>La création d'un compte au nom d'un enfant, ou la publication de photos d'enfants mises en scène de manière équivoque.</li>
          </ul>
          <div className="alert">Ces règles s'appliquent à l'ensemble du service : profils, photos, présentation, conversations privées, notes vocales, images et vidéos. Une conversation privée n'échappe pas à cette politique.</div>
        </section>
        <section id="prevention">
          <h2>3. Comment nous prévenons</h2>
          <ul>
            <li>Contrôle de l'âge à l'inscription, imposé côté serveur et non par le seul formulaire.</li>
            <li>Boutons de blocage et de signalement présents sur chaque profil et dans chaque conversation, y compris en l'absence de match : la sécurité n'est jamais derrière un paiement.</li>
            <li>Vérification de profil facultative : un selfie reproduisant un geste tiré au sort par notre serveur, examiné par notre équipe et comparé aux photos du profil. Elle ne remplace pas un contrôle d'identité, mais elle rend nettement plus difficile l'usage de photos volées.</li>
            <li>Examen prioritaire de tout signalement mentionnant un mineur, avant tous les autres.</li>
            <li>Conservation des éléments nécessaires pour empêcher la réinscription d'une personne bannie pour ce motif.</li>
            <li>Rappels de sécurité dans l'application et sur notre page <a href="/conseils">conseils et sécurité</a>.</li>
          </ul>
          <p>Nous renforcerons ces moyens au fur et à mesure de la croissance du service, notamment par la détection automatisée des contenus connus.</p>
        </section>
        <section id="signaler">
          <h2>4. Comment signaler</h2>
          <p><strong>Depuis l'application</strong> : ouvrez le profil ou la conversation concernée, puis utilisez le bouton Signaler. C'est le canal le plus rapide, car le signalement nous arrive avec son contexte.</p>
          <p><strong>Par e-mail</strong>, si vous n'avez pas ou plus accès à l'application, ou si vous n'êtes pas membre, écrivez à <a href="mailto:securite@zola-rdc.com">securite@zola-rdc.com</a>. Cette adresse est réservée à la sécurité des enfants et lue en priorité.</p>
          <p>Pour que nous puissions agir, indiquez si possible le prénom et la ville du profil, la date approximative des faits et ce que vous avez constaté. Ne joignez jamais d'image d'abus à votre message : décrivez la situation, cela suffit.</p>
          <div className="notice">Un signalement de bonne foi ne vous expose à rien, même s'il s'avère infondé. En cas de doute, signalez.</div>
        </section>
        <section id="reaction">
          <h2>5. Ce que nous faisons ensuite</h2>
          <ul>
            <li>Le signalement est traité en priorité absolue, avant tous les autres types de signalement.</li>
            <li>Le contenu concerné est retiré immédiatement de la vue des autres membres.</li>
            <li>Le compte est suspendu le temps de la vérification, puis supprimé et banni définitivement si les faits sont établis.</li>
            <li>Les éléments de preuve sont conservés de manière restreinte, dans le seul but de répondre aux autorités et d'empêcher un retour de la personne concernée.</li>
            <li>Lorsque la victime est identifiable et joignable, nous l'informons des mesures prises et l'orientons vers les ressources d'aide.</li>
          </ul>
        </section>
        <section id="autorites">
          <h2>6. Signalement aux autorités</h2>
          <p>Tout contenu d'abus sexuel sur mineur identifié sur Zola est signalé aux autorités compétentes, conformément à nos obligations légales. Selon la situation, cela inclut les services de police et de justice du Royaume-Uni, où la société est établie, les autorités de la République démocratique du Congo, où le service est proposé, et les organismes internationaux de signalement de ce type de contenus.</p>
          <p>Nous répondons aux réquisitions judiciaires régulières et coopérons avec les enquêtes en cours. Nous ne prévenons pas la personne visée lorsque cela risquerait de nuire à l'enquête ou à la sécurité de la victime.</p>
        </section>
        <section id="referent">
          <h2>7. Référent sécurité des enfants</h2>
          <div className="cards">
            <div className="card">
              <h2>Point de contact</h2>
              <p><strong>Martin Bitha</strong>, directeur de Goblaire Ltd, responsable de la sécurité et de la conformité pour Zola.</p>
              <p>Pour tout signalement urgent ou toute question relative à cette politique, y compris de la part des autorités et des organismes de protection de l'enfance, une seule adresse.</p>
              <a className="mail" href="mailto:securite@zola-rdc.com">securite@zola-rdc.com</a>
              <p style={{ marginTop: "12px" }}>Ces messages sont traités en priorité, avant tout autre signalement.</p>
            </div>
          </div>
        </section>
        <section id="ressources">
          <h2>8. Où trouver de l'aide</h2>
          <p>Si vous êtes victime, ou si vous vous inquiétez pour un enfant, ne restez pas seul. Contactez la police ou les services d'urgence de votre pays, un service de protection de l'enfance, ou une association d'aide aux victimes près de chez vous. Un adulte de confiance, un enseignant ou un soignant peut aussi vous aider à faire les premières démarches.</p>
          <p>Ce n'est jamais la faute de la victime, quels que soient les messages échangés ou les images envoyées.</p>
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
