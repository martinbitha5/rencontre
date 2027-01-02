
import { Copyright } from '../components/Copyright';
import { createFileRoute } from '@tanstack/react-router';
import { ICON_AND_FONT_LINKS } from '../lib/head';
import Analytics from '../components/Analytics';


export const Route = createFileRoute('/conditions')({
  head: () => ({
    meta: [
      { title: "Conditions générales d'utilisation | Zola" },
      { property: "og:site_name", content: "Zola" },
      { property: "og:locale", content: "fr_CD" },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://zola-rdc.com/conditions" },
      { property: "og:title", content: "Conditions générales d'utilisation | Zola" },
      { property: "og:image", content: "https://zola-rdc.com/og-image.jpg" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "description", content: "Les conditions générales d'utilisation du service de rencontre Zola, édité par GOBLAIRE GROUP SAS." },
      { name: "theme-color", content: "#ffffff" },
    ],
    links: [
      { rel: "canonical", href: "https://zola-rdc.com/conditions" },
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
          <span className="kicker">Les règles du jeu</span>
          <h1>Conditions générales d'utilisation</h1>
          <p className="updated">Version du 2 janvier 2027. Elles remplacent toute version antérieure.</p>
        </div>
      </div>
      <main>
        <section>
          <p>Zola est une application de rencontre destinée aux personnes majeures vivant en République démocratique du Congo ou au Congo-Brazzaville. Les conditions ci-dessous forment le contrat entre vous et GOBLAIRE GROUP SAS. En créant un compte, vous les acceptez dans leur intégralité. Si un point ne vous convient pas, n'ouvrez pas de compte.</p>
          <p>Nous avons écrit ce texte pour qu'il soit lisible. Là où le vocabulaire juridique est nécessaire, nous l'avons gardé, mais rien n'y est caché.</p>
        </section>
        <nav className="toc">
          <h2>Sommaire</h2>
          <ol>
            <li><a href="#objet">Objet du service</a></li>
            <li><a href="#editeur">Qui édite Zola</a></li>
            <li><a href="#acces">Qui peut utiliser Zola</a></li>
            <li><a href="#compte">Votre compte</a></li>
            <li><a href="#conduite">Règles de conduite</a></li>
            <li><a href="#contenus">Vos contenus</a></li>
            <li><a href="#moderation">Modération et sanctions</a></li>
            <li><a href="#payant">Services payants</a></li>
            <li><a href="#remboursement">Remboursements</a></li>
            <li><a href="#fin">Quitter Zola</a></li>
            <li><a href="#evolutions">Évolutions du service</a></li>
            <li><a href="#rencontres">Vos rencontres relèvent de vous</a></li>
            <li><a href="#garanties">Absence de garantie</a></li>
            <li><a href="#responsabilite">Limitation de responsabilité</a></li>
            <li><a href="#indemnisation">Indemnisation</a></li>
            <li><a href="#pi">Propriété intellectuelle</a></li>
            <li><a href="#mineurs">Protection des mineurs</a></li>
            <li><a href="#donnees">Données personnelles</a></li>
            <li><a href="#modifs">Modification des conditions</a></li>
            <li><a href="#droit">Droit applicable et litiges</a></li>
          </ol>
        </nav>
        <section id="objet">
          <h2>1. Objet du service</h2>
          <p>Zola permet de découvrir des profils dans sa ville, d'échanger avec les personnes intéressées et, si l'envie est réciproque, de faire connaissance. L'application permet également d'écrire à un membre avant tout match, de voir qui a consulté son profil, de faire vérifier son compte, et d'accéder à des soirées organisées par des partenaires. Nous fournissons l'outil de mise en relation. Nous ne promettons ni match, ni réponse, ni relation.</p>
          <p>L'application est disponible sur iOS et Android. Le site zola sert de vitrine et d'espace d'information, il ne permet pas de créer de compte.</p>
        </section>
        <section id="editeur">
          <h2>2. Qui édite Zola</h2>
          <p>Zola est édité et exploité par <strong>GOBLAIRE GROUP SAS</strong> (sigle GG), société par actions simplifiée établie en République démocratique du Congo, dont le siège social est situé au 11ᵉ niveau, immeuble Equity BCDC, 15 boulevard du 30 Juin, Kinshasa, République démocratique du Congo.</p>
          <p>Contact : <a href="mailto:support@zola-rdc.com">support@zola-rdc.com</a>. Le détail figure sur la page <a href="/mentions-legales">mentions légales</a>.</p>
          <p>Dans ce document, « nous » désigne GOBLAIRE GROUP SAS et « vous » désigne l'utilisateur de l'application.</p>
        </section>
        <section id="acces">
          <h2>3. Qui peut utiliser Zola</h2>
          <p>Vous ne pouvez créer de compte, accéder à l'application ou l'utiliser que si tout ce qui suit est vrai :</p>
          <ul>
            <li>Vous avez <strong>18 ans révolus</strong>. Aucune exception, aucune tolérance.</li>
            <li>Vous êtes juridiquement capable de conclure un contrat avec nous.</li>
            <li>Vous n'avez jamais été condamné pour une infraction sexuelle, pour des faits de violence sur autrui ou pour un crime de gravité comparable.</li>
            <li>Vous n'avez pas été banni de Zola par le passé.</li>
            <li>Vous respectez les lois applicables là où vous vous trouvez.</li>
          </ul>
          <p>Le service est conçu pour la République démocratique du Congo et le Congo-Brazzaville. L'accès depuis d'autres pays peut être restreint, et nous pouvons faire évoluer cette couverture géographique.</p>
        </section>
        <section id="compte">
          <h2>4. Votre compte</h2>
          <p>La création d'un compte est nécessaire pour utiliser l'application. Vous vous inscrivez avec une adresse e-mail et un mot de passe, ou via Google ou Apple.</p>
          <ul>
            <li><strong>Un seul compte par personne.</strong> Créer plusieurs comptes est un manquement grave à ces conditions et entraîne leur suppression.</li>
            <li>Les informations de votre profil doivent être exactes : prénom, âge, ville, et surtout vos photos, qui doivent vous représenter vous, et vous seul.</li>
            <li>Vos identifiants sont personnels. Vous êtes responsable de tout ce qui est fait depuis votre compte. Si vous soupçonnez un accès frauduleux, changez votre mot de passe et prévenez-nous.</li>
            <li>Votre compte n'est ni prêtable, ni vendable, ni transférable.</li>
          </ul>
        </section>
        <section id="conduite">
          <h2>5. Règles de conduite</h2>
          <p>Une application de rencontre ne vaut que par le climat qui y règne. Sur Zola, sont interdits :</p>
          <ul>
            <li>Le harcèlement, les menaces, les insultes, l'intimidation et l'acharnement après un refus.</li>
            <li>Les propos haineux, racistes, tribalistes, xénophobes, sexistes ou homophobes, et l'incitation à la violence.</li>
            <li>Les contenus à caractère sexuel non sollicités, la nudité et la pornographie.</li>
            <li>Les arnaques sous toutes leurs formes : demande d'argent, fausse urgence, promesse d'emploi ou de voyage, prétendu placement, chantage à la photo.</li>
            <li>La prostitution, le proxénétisme et la traite des êtres humains.</li>
            <li>L'usurpation d'identité, les faux profils, les photos d'autres personnes, les photos de célébrités.</li>
            <li>La publicité, le spam, le démarchage et les liens vers des services tiers.</li>
            <li>La diffusion des conversations, photos ou informations d'un autre membre en dehors de l'application sans son accord.</li>
            <li>L'utilisation de robots, de scripts ou de tout outil automatisé pour interagir avec le service, ainsi que toute tentative d'extraction massive de données.</li>
            <li>Toute action visant à perturber le fonctionnement du service ou à contourner ses limites, notamment les quotas et les fonctions payantes.</li>
          </ul>
          <div className="warn">Ces interdictions valent aussi bien dans les conversations privées que sur votre profil. Un message privé n'est pas une zone de non droit.</div>
        </section>
        <section id="contenus">
          <h2>6. Vos contenus</h2>
          <p>Vous restez propriétaire de ce que vous publiez : photos, texte de profil, messages, notes vocales, images et vidéos envoyées en conversation.</p>
          <p>Pour que le service fonctionne, vous nous accordez le droit d'héberger vos contenus, de les afficher aux autres membres de l'application et de les traiter techniquement (stockage, mise en cache, redimensionnement des images). Ce droit est gratuit, limité à l'exploitation de Zola, et prend fin lorsque vous supprimez le contenu ou votre compte. Nous n'utilisons pas vos photos dans nos publicités.</p>
          <p>Vous êtes seul responsable de ce que vous publiez et vous garantissez en détenir les droits. Nous pouvons retirer sans préavis tout contenu contraire à ces conditions ou aux droits d'un tiers, dès que nous en avons connaissance.</p>
        </section>
        <section id="moderation">
          <h2>7. Modération et sanctions</h2>
          <p>Chaque profil et chaque conversation comportent un bouton de blocage et un bouton de signalement. Le blocage est immédiat et n'est pas notifié à la personne bloquée. Les signalements sont examinés par notre équipe.</p>
          <p>Selon la gravité, nous pouvons : retirer un contenu, limiter certaines fonctions, suspendre un compte le temps d'une vérification, ou le supprimer définitivement et bannir la personne.</p>
          <ul>
            <li>Une suspension peut intervenir pendant l'enquête, avant toute conclusion, si la sécurité des membres l'exige.</li>
            <li>Un compte supprimé pour manquement l'est <strong>sans remboursement</strong> des abonnements en cours et sans compensation du solde restant.</li>
            <li>Nous conservons les éléments nécessaires pour empêcher la réinscription d'une personne bannie.</li>
          </ul>
          <p>Si vous estimez qu'une décision de modération est une erreur, écrivez-nous à <a href="mailto:support@zola-rdc.com">support@zola-rdc.com</a>. Nous réexaminons le dossier.</p>
        </section>
        <section id="payant">
          <h2>8. Services payants</h2>
          <p>L'inscription, la création du profil, la découverte des profils, les likes et les conversations avec vos matchs sont gratuits. Un like réciproque crée toujours un match sans rien coûter, aux deux membres. Certaines actions consomment la monnaie interne de l'application, et un abonnement facultatif est proposé.</p>
          <p><strong>Les likes ne sont pas un service payant.</strong> Ils sont soumis à un quota quotidien, plus élevé pour un compte dont le profil a été vérifié que pour un compte qui ne l'est pas. Ce quota est affiché dans l'application et peut évoluer ; la vérification, qui l'augmente, est gratuite et ouverte à tous. Aucun achat ne permet de dépasser ce quota.</p>
          <h3>8.1 La monnaie interne</h3>
          <p>Zola fonctionne avec un solde de pièces internes, affiché dans votre portefeuille. Ce solde est un simple compteur associé à votre compte.</p>
          <ul>
            <li>Ces pièces ne sont <strong>pas une cryptomonnaie</strong>, ne reposent sur aucune blockchain et n'ont aucune valeur monétaire en dehors de l'application.</li>
            <li>Elles ne sont ni échangeables contre de l'argent, ni transférables à un autre membre, ni cessibles, ni remboursables une fois dépensées.</li>
            <li>Elles servent à des actions précises, dont le coût est affiché avant validation : écrire à quelqu'un avant d'avoir un match une fois vos messages directs gratuits utilisés, matcher immédiatement avec une personne qui vous a aimé, et activer un filtre de recherche avancé. Répondre à un message reçu reste gratuit et crée le match. L'entrée dans une soirée partenaire ne se paie pas en pièces (voir 8.2).</li>
            <li>Un solde de bienvenue est offert à l'inscription, ainsi qu'un nombre limité de premiers messages gratuits. D'autres pièces peuvent être obtenues sans paiement, par la vérification du compte, le partage de l'application et le parrainage, selon les conditions affichées dans l'écran Récompenses.</li>
            <li>Les pièces sont vendues par packs. Le nombre de pièces et le prix exact sont affichés avant validation.</li>
            <li><strong>Durée de validité.</strong> Les pièces sont en principe sans expiration. Certains packs, identifiés comme tels au moment de l'achat, comportent une part de pièces valable pour une durée limitée, indiquée sur l'offre et rappelée dans votre portefeuille avec sa date limite. Ces pièces sont dépensées en priorité, avant votre solde permanent, et sont perdues sans contrepartie à l'échéance.</li>
            <li>Nous pouvons faire évoluer les coûts et les avantages associés. Les changements s'appliquent aux actions futures, jamais rétroactivement aux pièces déjà dépensées.</li>
          </ul>
          <h3>8.2 Les soirées partenaires</h3>
          <p>Certains lieux et organisateurs partenaires proposent un accès à une soirée par lecture d'un QR code dans l'application. <strong>Cette entrée ne se paie pas en pièces</strong> : elle se règle directement par Mobile Money, sur la page sécurisée de notre prestataire de paiement, dans la monnaie du pays de la soirée : francs congolais en République démocratique du Congo, francs CFA au Congo-Brazzaville. Le montant est fixé par l'organisateur et affiché avant tout paiement.</p>
          <p>L'entrée se paie une seule fois : vous pouvez ensuite sortir et revenir sans repayer. Un paiement abandonné ou refusé ne donne aucun accès et n'est jamais débité.</p>
          <p>L'accès est valable pour la seule soirée concernée. L'organisation de l'événement, son déroulement, son maintien, son annulation et la sécurité sur place relèvent de l'organisateur, pas de nous. En cas d'annulation de la soirée avant votre entrée, écrivez-nous : le montant est remboursé.</p>
          <h3>8.3 L'abonnement</h3>
          <p>Un abonnement facultatif donne accès à des fonctions supplémentaires, décrites dans l'application au moment de la souscription. Il est proposé par périodes de plusieurs mois.</p>
          <p><strong>Souscrit par Mobile Money, l'abonnement ne se reconduit pas automatiquement</strong> : il prend fin à l'échéance, sans action de votre part et sans nouveau prélèvement. Un nouvel achat effectué avant la fin prolonge simplement la date d'échéance.</p>
          <p>Souscrit via l'App Store ou Google Play, l'abonnement suit les règles de la plateforme concernée et peut être reconduit automatiquement. Dans ce cas, la résiliation se fait depuis les réglages de votre compte Apple ou Google, au moins 24 heures avant l'échéance. Dans tous les cas, arrêter un abonnement n'entraîne pas le remboursement de la période en cours : l'accès reste actif jusqu'à son terme.</p>
          <h3>8.4 Moyens de paiement et facturation</h3>
          <p>Deux moyens de paiement sont proposés selon votre situation :</p>
          <ul>
            <li><strong>Paiement par Mobile Money</strong>, via les opérateurs pris en charge : Airtel Money, Orange Money et M-Pesa en République démocratique du Congo, en francs congolais ; MTN Mobile Money et Airtel Money au Congo-Brazzaville, en francs CFA. Le paiement est traité par notre prestataire de paiement, désigné sur la page <a href="/mentions-legales">mentions légales</a>. Un écran de résumé affiche le montant exact avant tout débit, puis vous confirmez l'opération sur votre téléphone, auprès de votre opérateur.</li>
            <li><strong>App Store et Google Play</strong>, pour les achats effectués via ces plateformes. Ils sont alors facturés par Apple ou par Google, dans leur devise et selon leurs conditions.</li>
          </ul>
          <p>Dans les deux cas, nous n'avons accès à aucune coordonnée bancaire : ni numéro de carte, ni code PIN, ni identifiant de compte. Ces éléments sont saisis directement auprès de votre opérateur Mobile Money ou de la plateforme. Le prix et le contenu exact de l'achat sont affichés avant validation.</p>
          <p>Les pièces et les droits achetés sont crédités par notre serveur uniquement après vérification de la transaction auprès du prestataire ou de la plateforme, jamais sur simple déclaration depuis votre téléphone. Un affichage de confirmation sur votre appareil ne vaut donc pas crédit tant que cette vérification n'a pas eu lieu ; elle prend en général quelques secondes.</p>
          <div className="notice">Les paiements se font uniquement depuis les écrans de l'application, sur un numéro que vous saisissez vous-même, ou via l'App Store et Google Play. Nous ne vous demanderons jamais d'envoyer de l'argent sur un numéro personnel, de payer par virement, de nous transmettre un code reçu par SMS ou de communiquer votre mot de passe. Toute demande de ce type, même au nom d'un membre de l'équipe, est une arnaque : signalez-la.</div>
        </section>
        <section id="remboursement">
          <h2>9. Remboursements</h2>
          <p>Les achats sont fermes et définitifs, sauf dans les cas suivants :</p>
          <ul>
            <li>Le service payé n'a pas été délivré : pièces non créditées, fonction non activée après le paiement.</li>
            <li>Une panne majeure de notre côté vous a privé du service acheté sur une période prolongée.</li>
          </ul>
          <p>Dans ces situations, écrivez-nous avec la preuve d'achat. Après vérification, un remboursement total ou partiel, ou un recrédit du solde, peut être accordé.</p>
          <p>Aucun remboursement n'est accordé lorsque le service a déjà été utilisé, en cas d'insatisfaction subjective (absence de match ou de réponse, par exemple), lorsque des pièces à durée limitée ont expiré sans être dépensées, ou lorsque le problème vient de votre connexion, de votre appareil ou d'une manipulation de votre part.</p>
          <p>Pour un paiement Mobile Money, joignez la date, le montant, l'opérateur et la référence de transaction reçue par SMS : ces éléments nous permettent de retrouver l'opération chez notre prestataire. Pour un achat effectué via l'App Store ou Google Play, les politiques de remboursement d'Apple et de Google s'appliquent également et peuvent être plus favorables. Vos droits légaux de consommateur restent entiers.</p>
        </section>
        <section id="fin">
          <h2>10. Quitter Zola</h2>
          <p><strong>Se déconnecter</strong> ou <strong>désinstaller l'application</strong> ne supprime pas votre compte : votre profil reste visible et vos conversations restent ouvertes.</p>
          <p><strong>Supprimer votre compte</strong> se fait dans l'application, depuis Profil puis Paramètres. Votre profil est aussitôt masqué, puis effacé au bout de 30 jours. Pendant ce délai, vous pouvez récupérer votre compte en vous reconnectant avec le même e-mail, ou demander l'effacement immédiat. Ensuite la suppression est définitive : profil, photos, messages et solde de pièces disparaissent, sans remboursement, et pour revenir il faudra recréer un compte depuis zéro.</p>
          <p><strong>Suspendre votre compte</strong>, au même endroit, masque votre profil et vos conversations sans rien effacer, jusqu'à ce que vous le réactiviez.</p>
          <p>Le détail de ce qui est effacé et de ce que nous devons conserver figure dans la <a href="/confidentialite">politique de confidentialité</a>.</p>
        </section>
        <section id="evolutions">
          <h2>11. Évolutions du service</h2>
          <p>Zola est un produit jeune et il change souvent. Nous ajoutons, modifions et parfois retirons des fonctionnalités. Quand un changement touche vos droits ou vos achats, nous vous prévenons dans l'application.</p>
          <p>Le service peut être interrompu temporairement pour maintenance ou pour raison de sécurité. Nous pouvons également mettre fin à votre accès si vous ne respectez pas ces conditions.</p>
        </section>
        <section id="rencontres">
          <h2>12. Vos rencontres relèvent de vous</h2>
          <p>Nous ne vérifions pas l'identité officielle des membres et nous ne procédons à aucun contrôle des antécédents judiciaires. Le comportement d'un membre, dans l'application comme en dehors, ne relève pas de notre responsabilité.</p>
          <p>L'application propose une <strong>vérification de profil</strong> facultative : le membre envoie un selfie reproduisant un geste tiré au sort par notre serveur, et notre équipe le compare à ses photos de profil. Le badge obtenu signifie une seule chose, que la personne sur les photos est bien celle qui tient le compte. Ce n'est ni un contrôle d'identité, ni une enquête de moralité, ni une garantie sur les intentions de cette personne. Un profil vérifié appelle exactement les mêmes précautions qu'un autre.</p>
          <p>Restez prudent : ne partagez jamais vos informations financières, n'envoyez pas d'argent, et privilégiez un lieu public pour une première rencontre. Nos <a href="/conseils">conseils de sécurité</a> détaillent les bons réflexes.</p>
        </section>
        <section id="garanties">
          <h2>13. Absence de garantie</h2>
          <p>Le service est fourni en l'état. Nous ne garantissons pas qu'il fonctionnera sans interruption ni erreur, ni que les informations publiées par les membres sont exactes. Les contenus téléchargés depuis l'application le sont à vos risques.</p>
        </section>
        <section id="responsabilite">
          <h2>14. Limitation de responsabilité</h2>
          <p>Dans la limite permise par la loi, GOBLAIRE GROUP SAS, ses dirigeants, ses employés et ses prestataires ne sont pas responsables des dommages indirects liés à l'utilisation ou à l'impossibilité d'utiliser Zola, notamment la perte de données, le manque à gagner ou le préjudice d'image.</p>
          <p>Rien dans ces conditions n'exclut notre responsabilité en cas de faute lourde, de dol, de dommage corporel, ni dans les cas où la loi interdit une telle exclusion.</p>
        </section>
        <section id="indemnisation">
          <h2>15. Indemnisation</h2>
          <p>Si un tiers engage une action contre nous à cause de votre utilisation du service, de vos contenus ou d'un manquement de votre part à ces conditions, vous vous engagez à nous en garantir et à prendre en charge les frais raisonnables qui en découlent, y compris les frais de défense.</p>
        </section>
        <section id="pi">
          <h2>16. Propriété intellectuelle</h2>
          <p>Le nom Zola, le logo, l'interface, les textes du site et de l'application ainsi que le code sont la propriété de GOBLAIRE GROUP SAS. Vous disposez d'un droit d'usage personnel de l'application, rien de plus : pas de copie, pas de modification, pas de rétro-ingénierie, pas de réutilisation commerciale.</p>
        </section>
        <section id="mineurs">
          <h2>17. Protection des mineurs</h2>
          <p>Zola est strictement interdit aux moins de 18 ans. Tout contenu ou comportement impliquant l'exploitation ou la sexualisation d'un mineur entraîne la suppression immédiate du compte et un signalement aux autorités compétentes.</p>
          <p>Notre politique complète est publiée sur la page <a href="/securite-enfants">sécurité des enfants</a>. Pour signaler une situation urgente concernant un mineur, écrivez à <a href="mailto:securite@zola-rdc.com">securite@zola-rdc.com</a>.</p>
        </section>
        <section id="donnees">
          <h2>18. Données personnelles</h2>
          <p>Le traitement de vos données est décrit dans la <a href="/confidentialite">politique de confidentialité</a>, qui fait partie intégrante de ces conditions.</p>
        </section>
        <section id="modifs">
          <h2>19. Modification des conditions</h2>
          <p>Nous pouvons modifier ces conditions, notamment pour suivre l'évolution du service ou de la réglementation. La date de version en haut de page est mise à jour à chaque fois.</p>
          <p>En cas de changement important, vous en êtes informé dans l'application avant l'entrée en vigueur. Continuer à utiliser Zola après cette date vaut acceptation. Si vous refusez, vous pouvez supprimer votre compte.</p>
        </section>
        <section id="droit">
          <h2>20. Droit applicable et litiges</h2>
          <p>Ces conditions sont régies par le droit anglais. Cette clause ne vous prive d'aucune protection impérative que vous garantit la loi de votre pays de résidence, ni du droit de saisir les tribunaux de ce pays lorsque la loi vous le permet.</p>
          <p>En cas de désaccord, écrivez-nous d'abord à <a href="mailto:support@zola-rdc.com">support@zola-rdc.com</a>. La très grande majorité des situations se règle à ce stade.</p>
        </section>
      </main>
      <footer>
        <nav className="foot-nav"><a href="/blog">Blog</a> <a href="/faq">F.A.Q</a> <a href="/conditions">Conditions générales</a> <a href="/confidentialite">Confidentialité</a> <a href="/conseils">Conseils et sécurité</a> <a href="/securite-enfants">Sécurité des enfants</a> <a href="/mentions-legales">Mentions légales</a> <a href="/contact">Contact</a></nav>
        <p className="foot-copy"><Copyright /></p>
      </footer>
      <Analytics />
    </>
  );
}
