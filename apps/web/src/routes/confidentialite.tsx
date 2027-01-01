
import { Copyright } from '../components/Copyright';
import { createFileRoute } from '@tanstack/react-router';
import { ICON_AND_FONT_LINKS } from '../lib/head';
import Analytics from '../components/Analytics';


export const Route = createFileRoute('/confidentialite')({
  head: () => ({
    meta: [
      { title: "Politique de confidentialité | Zola" },
      { property: "og:site_name", content: "Zola" },
      { property: "og:locale", content: "fr_CD" },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://zola-rdc.com/confidentialite" },
      { property: "og:title", content: "Politique de confidentialité | Zola" },
      { property: "og:image", content: "https://zola-rdc.com/og-image.jpg" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "description", content: "Ce que Zola collecte, pourquoi, avec qui nous le partageons, combien de temps nous le gardons et comment exercer vos droits." },
      { name: "theme-color", content: "#ffffff" },
    ],
    links: [
      { rel: "canonical", href: "https://zola-rdc.com/confidentialite" },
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
          <span className="kicker">Vie privée</span>
          <h1>Politique de confidentialité</h1>
          <p className="updated">Version du 1er janvier 2027. Elle remplace toute version antérieure.</p>
        </div>
      </div>
      <main>
        <section>
          <p>Une application de rencontre voit passer des choses intimes : des photos, des messages, des refus, des rendez-vous. Cette page explique précisément ce que nous collectons, ce que nous en faisons, avec qui nous le partageons et ce que vous pouvez exiger de nous.</p>
          <div className="notice">L'essentiel en trois phrases : nous ne vendons pas vos données, nous ne les cédons à aucun annonceur et nous ne suivons pas votre position GPS. Vos conversations ne sont lues par personne d'autre que votre interlocuteur, sauf signalement. Vous pouvez tout effacer depuis l'application, en quelques touches.</div>
        </section>
        <nav className="toc">
          <h2>Sommaire</h2>
          <ol>
            <li><a href="#responsable">Qui est responsable</a></li>
            <li><a href="#collecte">Ce que nous collectons</a></li>
            <li><a href="#finalites">Pourquoi et sur quelle base</a></li>
            <li><a href="#visibilite">Ce que voient les autres membres</a></li>
            <li><a href="#partage">Avec qui nous partageons</a></li>
            <li><a href="#hebergement">Où sont vos données</a></li>
            <li><a href="#conservation">Combien de temps</a></li>
            <li><a href="#securite">Comment nous les protégeons</a></li>
            <li><a href="#droits">Vos droits et vos réglages</a></li>
            <li><a href="#notifications">Notifications</a></li>
            <li><a href="#cookies">Cookies et stockage local</a></li>
            <li><a href="#mineurs">Âge minimum</a></li>
            <li><a href="#modifs">Évolutions de cette politique</a></li>
            <li><a href="#contact">Nous contacter</a></li>
          </ol>
        </nav>
        <section id="responsable">
          <h2>1. Qui est responsable</h2>
          <p>Le responsable du traitement est <strong>GOBLAIRE GROUP SAS</strong> (sigle GG), société par actions simplifiée établie en République démocratique du Congo, siège social au 11ᵉ niveau, immeuble Equity BCDC, 15 boulevard du 30 Juin, Kinshasa, République démocratique du Congo.</p>
          <p>Pour toute question sur vos données : <a href="mailto:support@zola-rdc.com">support@zola-rdc.com</a>, en précisant « Données personnelles » en objet.</p>
        </section>
        <section id="collecte">
          <h2>2. Ce que nous collectons</h2>
          <h3>Ce que vous nous donnez</h3>
          <ul>
            <li><strong>Compte</strong> : adresse e-mail, mot de passe chiffré, ou l'identifiant transmis par Google ou Apple si vous passez par eux.</li>
            <li><strong>Profil</strong> : prénom, date de naissance, genre, ville et commune, photos, présentation, et les détails facultatifs que vous choisissez d'ajouter (taille, métier, études, langues, centres d'intérêt, objectif de relation, enfants, rapport au tabac et à l'alcool, religion).</li>
            <li><strong>Préférences de recherche</strong> : genre recherché, tranche d'âge, ville, recherche dans tout le pays, et les filtres avancés que vous activez (intentions, religion, enfants, tabac, profils en ligne, réception des messages directs).</li>
            <li><strong>Contenus échangés</strong> : messages écrits, notes vocales, photos et vidéos envoyées en conversation, réactions.</li>
            <li><strong>Vérification de profil</strong>, si vous en faites la demande : le selfie que vous envoyez et le geste tiré au sort qui vous a été attribué. Cette photo est déposée dans un espace de stockage privé, séparé de vos photos de profil, et n'est jamais visible des autres membres.</li>
            <li><strong>Paiement</strong>, si vous réglez par Mobile Money, par exemple l'entrée d'une soirée : nous enregistrons l'achat, le montant, la référence de la transaction et votre adresse e-mail. Votre opérateur et votre numéro de téléphone servent à ouvrir la transaction chez notre prestataire de paiement : vous les saisissez sur sa page sécurisée ou, pour certains achats, dans l'application, et nous les gardons alors avec la commande. Le code PIN de votre compte Mobile Money se saisit uniquement sur votre téléphone, auprès de votre opérateur : il ne transite pas par nos serveurs.</li>
            <li><strong>Nouvelles de Zola par e-mail</strong> : nous pouvons vous écrire à l'adresse de votre compte pour vous donner des nouvelles ou vous proposer de revenir après quelques jours d'absence. Chaque message contient un lien pour ne plus en recevoir.</li>
            <li><strong>Parrainage</strong> : le code de parrainage que vous saisissez, qui nous permet de rattacher votre compte à celui du membre qui vous a invité.</li>
            <li><strong>Signalements</strong> : le motif et le contexte que vous nous transmettez quand vous signalez un membre.</li>
            <li><strong>Correspondance</strong> : ce que vous nous écrivez au support.</li>
            <li><strong>Liste d'attente du site</strong>, si vous laissez votre adresse sur zola-rdc.com avant la sortie de l'application : votre adresse e-mail et, si vous l'indiquez, le type de téléphone (iPhone ou Android). Elle sert uniquement à vous envoyer l'annonce de la sortie avec le lien de téléchargement.</li>
          </ul>
          <h3>Ce que produit votre utilisation</h3>
          <ul>
            <li><strong>Interactions</strong> : profils aimés ou passés, favoris, matchs, blocages, invitations envoyées et reçues.</li>
            <li><strong>Visites de profil</strong> : quand vous ouvrez la fiche d'un membre, la visite est enregistrée et lui est montrée pendant 24 heures dans son onglet Vues. Seule la dernière visite est conservée par personne. En mode incognito, vos visites ne sont pas enregistrées du tout.</li>
            <li><strong>Portefeuille</strong> : solde de pièces, part éventuellement périssable et sa date limite, et historique complet des crédits et des dépenses dans l'application. Aucune donnée bancaire, jamais.</li>
            <li><strong>Soirées</strong> : les soirées partenaires dans lesquelles vous êtes entré et la date d'entrée. Pendant la soirée, votre profil est visible des autres personnes présentes sur place, sauf si vous êtes en mode incognito.</li>
            <li><strong>Activité</strong> : date de création du compte, dernière connexion (elle sert à afficher « en ligne » ou « en ligne il y a X »), quotas quotidiens.</li>
            <li><strong>Technique</strong> : identifiant de notification de votre appareil, type d'appareil et version de l'application, journaux serveur (adresse IP, horodatage) conservés pour la sécurité. À chaque nouvelle connexion, nous vous envoyons un e-mail avec la date, l'appareil et le lieu approximatif déduit de l'adresse IP (pays et ville, jamais votre position GPS), pour que vous puissiez repérer un accès qui n'est pas le vôtre.</li>
            <li><strong>Mesure d'audience de l'application</strong> : les écrans ouverts et les grandes étapes du parcours (inscription terminée, like, match, message envoyé, entrée en soirée, signalement), ainsi que les rapports de plantage. Ces mesures sont rattachées à l'identifiant technique de votre compte, jamais à votre nom, votre e-mail ou votre numéro. Elles portent seulement votre genre, votre tranche d'âge (par exemple 25-34 ans), votre ville et votre pays, et si votre profil est vérifié. Elles ne contiennent <strong>jamais</strong> le texte de vos messages, vos photos, votre présentation, l'identité des membres avec qui vous échangez, votre orientation ni votre religion. Aucun enregistrement de votre écran n'est fait.</li>
            <li><strong>Mesure d'audience du site</strong> : les pages consultées sur zola-rdc.com, le temps de chargement, et les clics vers l'App Store et Google Play. Cette mesure est anonyme, sans cookie et sans rien enregistrer dans votre navigateur. Elle n'est pas active sur la page de paiement ni sur l'espace réservé à l'équipe.</li>
          </ul>
          <h3>Ce que nous ne collectons pas</h3>
          <ul>
            <li><strong>Aucune position GPS conservée.</strong> Le matching se fait sur votre ville. À l'inscription, l'application vous demande l'accès à votre position pour vérifier que la ville choisie est bien celle où vous vous trouvez : c'est ce qui limite les faux profils venus d'ailleurs. Cette vérification est faite sur votre téléphone : la position n'est ni envoyée à nos serveurs ni enregistrée, seule la ville l'est. Une fois votre ville confirmée, l'application ne lit plus votre position.</li>
            <li><strong>Aucune donnée bancaire.</strong> Nous ne collectons, ne voyons ni ne stockons aucun numéro de carte, aucun code PIN et aucun identifiant de compte, quel que soit le moyen de paiement. Ces informations sont traitées par votre opérateur Mobile Money et notre prestataire de paiement, ou par Apple et Google pour les achats effectués sur les stores.</li>
            <li><strong>Aucun code secret d'application.</strong> Si vous verrouillez Zola par un code à quatre chiffres, ce code est rangé dans le coffre-fort sécurisé de votre téléphone et n'est jamais transmis à nos serveurs. Nous ne pouvons donc ni le lire, ni le réinitialiser.</li>
            <li><strong>Aucun carnet d'adresses</strong>, aucune lecture de vos SMS, aucun suivi publicitaire entre applications.</li>
          </ul>
        </section>
        <section id="finalites">
          <h2>3. Pourquoi et sur quelle base</h2>
          <ul>
            <li><strong>Faire fonctionner le service</strong> : créer votre compte, afficher votre profil, proposer des profils compatibles dans votre ville, permettre les conversations, tenir votre portefeuille, donner accès aux soirées partenaires. Base : l'exécution du contrat qui nous lie.</li>
            <li><strong>Traiter vos paiements</strong> : encaisser un achat de pièces ou un abonnement, créditer votre compte après confirmation, retrouver une transaction en cas de réclamation. Base : exécution du contrat, et obligation légale pour la conservation des justificatifs.</li>
            <li><strong>Vérifier un profil</strong>, à votre demande : comparer le selfie que vous envoyez à vos photos de profil pour attribuer ou refuser le badge de vérification. Cet examen est fait par une personne de notre équipe, jamais par une machine seule. Base : votre demande, et notre intérêt légitime à limiter les faux profils.</li>
            <li><strong>Protéger la communauté</strong> : traiter les signalements, détecter les faux profils et les arnaques, appliquer les blocages, empêcher le retour d'un membre banni. Base : notre intérêt légitime à maintenir un service sûr, et le respect de nos obligations légales.</li>
            <li><strong>Assurer le support</strong> : répondre à vos demandes, enquêter sur un incident. Base : exécution du contrat et intérêt légitime.</li>
            <li><strong>Améliorer Zola</strong> : comprendre quelles fonctions sont utilisées, où les nouveaux membres abandonnent l'inscription, corriger ce qui plante. Nous lisons ces mesures sous forme de chiffres agrégés (combien d'inscriptions, combien de matchs), pas en suivant une personne en particulier. Base : intérêt légitime. Vous pouvez vous y opposer à tout moment, depuis l'application (voir la section 9).</li>
            <li><strong>Vous notifier</strong> : nouveaux messages, nouveaux matchs. Base : votre consentement, donné lors de l'autorisation système, révocable à tout moment.</li>
            <li><strong>Respecter la loi</strong> : répondre à une réquisition, signaler un contenu illicite. Base : obligation légale.</li>
          </ul>
          <p>Nous ne prenons aucune décision produisant des effets juridiques à votre égard sur la seule base d'un traitement automatisé.</p>
        </section>
        <section id="visibilite">
          <h2>4. Ce que voient les autres membres</h2>
          <ul>
            <li>Votre profil public : prénom, âge, ville et commune, photos, présentation, détails renseignés, statut de connexion, badge de vérification si vous l'avez obtenu.</li>
            <li>Vos messages, uniquement par la personne à qui vous les envoyez.</li>
            <li>Vos likes, uniquement par la personne concernée, dans son onglet Activité.</li>
            <li>Vos visites de profil, uniquement par la personne dont vous avez ouvert la fiche, pendant 24 heures, dans son onglet Vues.</li>
            <li>Votre présence à une soirée partenaire, uniquement par les autres personnes entrées dans la même soirée.</li>
          </ul>
          <p>Ne sont jamais visibles des autres membres : votre adresse e-mail, votre date de naissance exacte, vos favoris, les profils que vous avez passés, votre solde et vos dépenses, votre numéro de téléphone, le selfie envoyé pour la vérification, vos signalements et vos blocages.</p>
          <p>Le <strong>mode incognito</strong> retire votre profil de la découverte et du fil des soirées, masque votre dernière activité, et empêche l'enregistrement de vos visites chez les autres, tout en vous laissant naviguer normalement. Il fait partie de l'abonnement facultatif, et vous pouvez le désactiver à tout moment.</p>
        </section>
        <section id="partage">
          <h2>5. Avec qui nous partageons</h2>
          <p>Nous ne vendons pas vos données et nous ne les transmettons à aucun annonceur. Nous faisons appel à un petit nombre de prestataires techniques, tenus par contrat de ne traiter les données que pour notre compte :</p>
          <ul>
            <li><strong>Supabase</strong> : hébergement de la base de données, de l'authentification et des fichiers, dans l'Union européenne.</li>
            <li><strong>Hostinger</strong> : hébergement du site web zola-rdc.com.</li>
            <li><strong>PostHog</strong> : mesure d'audience de l'application et du site, et rapports de plantage, hébergés dans l'Union européenne. Les adresses IP n'y sont pas conservées. PostHog ne reçoit ni vos messages, ni vos photos, ni votre nom, ni votre e-mail.</li>
            <li><strong>Expo, Apple et Google</strong> : acheminement des notifications vers votre appareil. Seuls l'identifiant de notification et le contenu de l'alerte transitent.</li>
            <li><strong>pawaPay</strong> : traitement des paiements Mobile Money effectués depuis l'application, en République démocratique du Congo et au Congo-Brazzaville. Il reçoit le montant, l'objet de l'achat, votre opérateur et votre numéro de téléphone. Il nous renvoie l'état de la transaction, jamais votre code PIN.</li>
            <li><strong>Apple et Google</strong> : traitement des achats et gestion des abonnements effectués via l'App Store et Google Play. Ils nous transmettent l'état de votre abonnement, jamais vos coordonnées bancaires.</li>
          </ul>
          <p>Pour indiquer le lieu approximatif dans les e-mails de connexion (code et nouvelle connexion), nous interrogeons le service <strong>ipwhois.io</strong>, ou <strong>GeoJS</strong> s'il ne répond pas. Ils ne reçoivent que l'adresse IP de la connexion, sans votre nom, votre e-mail ni aucun identifiant de compte.</p>
          <p>Nous pouvons également transmettre des données lorsque la loi l'exige (réquisition judiciaire, obligation de signalement), pour établir ou défendre un droit en justice, ou pour protéger l'intégrité physique d'une personne. En cas de cession de l'activité, les données suivraient le service, sous les mêmes garanties, et vous en seriez informé.</p>
        </section>
        <section id="hebergement">
          <h2>6. Où sont vos données</h2>
          <p>Vos données sont hébergées dans l'Union européenne, en Irlande. Certains prestataires, notamment pour les notifications et pour le traitement des paiements, peuvent traiter des données hors de l'Union européenne et du Royaume-Uni. Ces transferts sont encadrés par les clauses contractuelles types prévues par la réglementation.</p>
        </section>
        <section id="conservation">
          <h2>7. Combien de temps</h2>
          <ul>
            <li><strong>Compte actif</strong> : vos données sont conservées tant que votre compte existe.</li>
            <li><strong>Suppression du compte</strong> : profil, photos, messages, notes vocales, likes, vues, favoris et solde sont masqués aussitôt, conservés 30 jours pour vous permettre de changer d'avis, puis effacés définitivement. Vous pouvez demander l'effacement immédiat en vous reconnectant pendant ce délai. Il ne reste ensuite qu'une trace sans nom ni e-mail (numéro de compte, sexe, ville, dates), pour nos statistiques.</li>
            <li><strong>Compte suspendu à votre demande</strong> : vos données sont conservées et masquées aux autres membres jusqu'à votre retour.</li>
            <li><strong>Visites de profil</strong> : elles ne sont montrées que pendant 24 heures, et une seule ligne est conservée par personne, celle de la dernière visite.</li>
            <li><strong>Selfie de vérification</strong> : conservé le temps de l'examen de votre demande, puis pendant la durée nécessaire pour justifier de la décision prise et empêcher les tentatives répétées. Il n'est jamais publié ni montré à un autre membre.</li>
            <li><strong>Compte inactif</strong> : après 24 mois sans connexion, nous pouvons supprimer le compte, après vous en avoir informé par e-mail.</li>
            <li><strong>Signalements et sanctions</strong> : les éléments liés à un signalement grave, à un bannissement ou à une fraude sont conservés au-delà de la suppression du compte, pendant la durée nécessaire pour protéger les autres membres et répondre à nos obligations légales.</li>
            <li><strong>Journaux techniques</strong> : conservés jusqu'à 12 mois.</li>
            <li><strong>Alertes de connexion</strong> : l'adresse IP et l'appareil sont conservés environ 30 jours.</li>
            <li><strong>Mesure d'audience</strong> : conservée jusqu'à 12 mois. À la suppression de votre compte, les mesures de l'application ne sont plus rattachées à aucun profil existant.</li>
            <li><strong>Liste d'attente du site</strong> : votre adresse est supprimée après l'envoi de l'annonce de sortie, et à tout moment sur simple demande à <a href="mailto:support@zola-rdc.com">support@zola-rdc.com</a>.</li>
            <li><strong>Facturation</strong> : les traces des paiements (date, montant, référence de transaction) sont conservées pour la durée légale applicable en matière comptable, y compris après la suppression du compte. Les justificatifs des achats effectués sur les stores sont en outre conservés par Apple et Google selon leurs propres durées.</li>
          </ul>
          <p>Une conversation reste visible chez votre interlocuteur tant qu'il ne l'a pas supprimée de son côté : les messages que vous lui avez envoyés lui appartiennent aussi.</p>
        </section>
        <section id="securite">
          <h2>8. Comment nous les protégeons</h2>
          <ul>
            <li>Chiffrement des échanges entre l'application et nos serveurs, et chiffrement des données au repos.</li>
            <li>Cloisonnement en base : chaque table applique des règles d'accès qui empêchent un compte de lire les données d'un autre, même si l'application était détournée.</li>
            <li>Les opérations sensibles (like, match, dépense, suppression de compte) sont exécutées côté serveur, jamais laissées à la main du client.</li>
            <li>Accès interne limité aux personnes qui en ont besoin, avec authentification forte.</li>
          </ul>
          <p>Aucun système n'est infaillible. En cas de violation de données susceptible de vous exposer, nous informons les personnes concernées et l'autorité compétente dans les délais prévus par la réglementation.</p>
        </section>
        <section id="droits">
          <h2>9. Vos droits et vos réglages</h2>
          <p>Dans l'application, immédiatement :</p>
          <ul>
            <li>Modifier ou supprimer vos photos et toutes les informations de votre profil.</li>
            <li>Activer le mode incognito, si vous y avez souscrit, pour ne plus apparaître dans la découverte ni dans les soirées, et ne plus laisser de trace dans les Vues des autres. Le désactiver est toujours possible et immédiat.</li>
            <li>Verrouiller l'application par un code secret à quatre chiffres.</li>
            <li>Couper les statistiques d'utilisation (Profil, puis Confidentialité).</li>
            <li>Bloquer et signaler un membre en deux touches.</li>
            <li>Supprimer votre message dans une conversation.</li>
            <li>Retirer un profil de votre historique des profils passés.</li>
            <li>Suspendre ou supprimer votre compte : Profil, puis Paramètres, puis Supprimer mon compte.</li>
          </ul>
          <p>Pour ne plus faire partie de la mesure d'audience de l'application, coupez « Statistiques d'utilisation » dans Profil, puis Confidentialité : plus rien n'est envoyé depuis ce téléphone. Le réglage vaut pour le téléphone sur lequel vous le faites. Pour effacer aussi les mesures déjà enregistrées, écrivez-nous.</p>
          <p>Sur demande, vous disposez également des droits d'accès, de rectification, d'effacement, de limitation, d'opposition et de portabilité, ainsi que du droit de retirer votre consentement. Écrivez à <a href="mailto:support@zola-rdc.com">support@zola-rdc.com</a> : nous répondons sous un mois. Nous pouvons demander un élément de vérification pour nous assurer que la demande vient bien de vous, et refuser une demande manifestement infondée ou qui porterait atteinte aux droits d'un autre membre.</p>
          <p>Si notre réponse ne vous satisfait pas, vous pouvez saisir l'autorité de protection des données compétente. Il s'agit de celle du pays où vous résidez.</p>
        </section>
        <section id="notifications">
          <h2>10. Notifications</h2>
          <p>Les notifications servent à vous prévenir d'un nouveau message ou d'un nouveau match. Vous les autorisez au premier lancement et pouvez les couper à tout moment dans les réglages de votre téléphone. Nous n'envoyons pas de notification publicitaire pour le compte de tiers.</p>
        </section>
        <section id="cookies">
          <h2>11. Cookies et stockage local</h2>
          <p>Le site zola est un site statique : il ne dépose aucun cookie, ni publicitaire ni de mesure d'audience, et n'intègre aucun traqueur publicitaire. La mesure d'audience décrite plus haut fonctionne sans cookie et sans rien écrire dans votre navigateur : elle ne permet pas de vous reconnaître d'un jour à l'autre, ni d'un site à l'autre. Les pages du blog gardent brièvement les articles en mémoire dans votre navigateur pour éviter de les recharger, et l'espace de rédaction réservé à l'équipe utilise un jeton de session. Rien de tout cela ne sert à vous profiler.</p>
          <p>Une seule page fait exception : la page de paiement, ouverte uniquement quand vous validez un achat. Elle charge le module sécurisé de notre prestataire de paiement, qui peut déposer ses propres cookies techniques, nécessaires au bon déroulement de la transaction. Cette page n'est pas accessible depuis la navigation du site et ne sert à rien d'autre.</p>
          <p>L'application mobile stocke sur votre appareil votre session de connexion, quelques préférences d'affichage, et, si vous l'avez activé, votre code secret à quatre chiffres, rangé dans le coffre-fort sécurisé du système et jamais transmis à nos serveurs.</p>
        </section>
        <section id="mineurs">
          <h2>12. Âge minimum</h2>
          <p>Zola est réservé aux personnes de 18 ans et plus. La date de naissance est contrôlée à l'inscription et un compte suspecté d'appartenir à un mineur est suspendu puis supprimé. Si vous pensez qu'un mineur utilise le service, signalez-le immédiatement : voir la page <a href="/securite-enfants">sécurité des enfants</a>.</p>
        </section>
        <section id="modifs">
          <h2>13. Évolutions de cette politique</h2>
          <p>Cette politique évoluera avec le service. La date de version figure en haut de page. En cas de changement important, vous êtes prévenu dans l'application avant son entrée en vigueur.</p>
        </section>
        <section id="contact">
          <h2>14. Nous contacter</h2>
          <p>Pour toute question, demande ou réclamation relative à vos données : <a href="mailto:support@zola-rdc.com">support@zola-rdc.com</a>, ou par courrier à GOBLAIRE GROUP SAS, 11ᵉ niveau, immeuble Equity BCDC, 15 boulevard du 30 Juin, Kinshasa, RDC. La <a href="/contact">page contact</a> récapitule les différents canaux.</p>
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
