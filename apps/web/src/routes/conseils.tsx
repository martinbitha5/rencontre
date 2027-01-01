
import { Copyright } from '../components/Copyright';
import { createFileRoute } from '@tanstack/react-router';
import { ICON_AND_FONT_LINKS } from '../lib/head';
import Analytics from '../components/Analytics';


export const Route = createFileRoute('/conseils')({
  head: () => ({
    meta: [
      { title: "Conseils et sécurité | Zola, l'app de rencontre des deux Congo" },
      { property: "og:site_name", content: "Zola" },
      { property: "og:locale", content: "fr_CD" },
      { property: "og:type", content: "article" },
      { property: "og:url", content: "https://zola-rdc.com/conseils" },
      { property: "og:title", content: "Conseils et sécurité | Zola" },
      { property: "og:description", content: "Les bons réflexes pour discuter, se rencontrer et se protéger sur Zola, en ligne comme en soirée." },
      { property: "og:image", content: "https://zola-rdc.com/og-image.jpg" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "description", content: "Les bons réflexes pour discuter, se rencontrer et se protéger sur Zola. Arnaques, premier rendez-vous, soirées, consentement, signalement." },
      { name: "theme-color", content: "#ffffff" },
    ],
    links: [
      { rel: "canonical", href: "https://zola-rdc.com/conseils" },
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
          <span className="kicker">Prenez soin de vous</span>
          <h1>Conseils et sécurité</h1>
          <p className="updated">Les bons réflexes pour des rencontres sereines, en ligne, en soirée et en personne.</p>
        </div>
      </div>
      <main>
        <section>
          <p>La grande majorité des rencontres se passent bien. Mais comme partout, quelques personnes mal intentionnées se glissent dans le lot, et elles ont souvent le même mode d'emploi. Ces pages vous donnent de quoi les repérer vite et profiter de Zola l'esprit tranquille.</p>
        </section>
        <nav className="toc">
          <h2>Sommaire</h2>
          <ol>
            <li><a href="#echanges">Pendant les échanges</a></li>
            <li><a href="#alertes">Les signaux qui doivent alerter</a></li>
            <li><a href="#arnaques">Les arnaques les plus courantes</a></li>
            <li><a href="#photos">Photos intimes et chantage</a></li>
            <li><a href="#rencontre">La première rencontre</a></li>
            <li><a href="#soiree">En soirée Zola</a></li>
            <li><a href="#consentement">Consentement et santé</a></li>
            <li><a href="#compte">Protéger votre compte</a></li>
            <li><a href="#signaler">Bloquer et signaler</a></li>
            <li><a href="#aide">Besoin d'aide</a></li>
          </ol>
        </nav>
        <section id="echanges">
          <h2>Pendant les échanges</h2>
          <ul>
            <li>Prenez votre temps avant de partager votre numéro, votre adresse, votre lieu de travail ou l'école de vos enfants. Rien ne presse.</li>
            <li>Restez dans la messagerie Zola au début. C'est le seul endroit où le blocage et le signalement vous protègent réellement.</li>
            <li>Méfiez-vous des profils pressés de passer sur WhatsApp ou sur un autre réseau dès les premiers messages.</li>
            <li>Un appel vidéo court avant de se voir en règle beaucoup, parce qu'il confirme que la personne correspond à ses photos.</li>
            <li>Le badge de vérification indique que la personne sur les photos tient bien le compte. Ce n'est ni un contrôle d'identité, ni une garantie sur ses intentions. Un profil vérifié appelle les mêmes précautions qu'un autre.</li>
            <li>Posez des questions concrètes sur le quartier, le travail, les habitudes. Les incohérences ressortent vite.</li>
          </ul>
        </section>
        <section id="alertes">
          <h2>Les signaux qui doivent alerter</h2>
          <ul>
            <li><strong>Une demande d'argent</strong>, quelle que soit l'histoire racontée. C'est une arnaque, sans exception. Signalez immédiatement.</li>
            <li>Un refus systématique des appels vidéo, ou des photos qui semblent trop parfaites, toujours de la même séance.</li>
            <li>Des déclarations d'amour très intenses au bout de quelques jours, avec des projets de mariage ou de voyage.</li>
            <li>Une personne qui dit être à l'étranger, en mission ou en transit, et dont la situation se complique toujours au mauvais moment.</li>
            <li>Une insistance à connaître votre situation financière, votre banque ou vos revenus.</li>
            <li>Un discours qui change, avec un prénom, un âge, une ville ou un métier qui ne collent plus d'un message à l'autre.</li>
          </ul>
          <div className="warn">Zola ne vous demandera jamais votre mot de passe, ni un code reçu par SMS, ni aucun paiement dans l'application. La seule chose qui peut se payer est l'entrée d'une soirée, auprès de l'organisateur, à l'entrée du lieu. Nous ne vous demanderons jamais d'envoyer de l'argent sur un numéro personnel. Personne de notre équipe ne vous contactera pour cela, ni par message dans l'application, ni ailleurs.</div>
        </section>
        <section id="arnaques">
          <h2>Les arnaques les plus courantes</h2>
          <ul>
            <li><strong>L'urgence familiale</strong> : un proche hospitalisé, un accident, une facture à régler dans l'heure. L'histoire est plausible, la pression est le vrai signal.</li>
            <li><strong>Le colis bloqué</strong> : un cadeau vous serait envoyé, mais il faut payer des frais de douane. Le colis n'existe pas.</li>
            <li><strong>Le placement miracle</strong> : cryptomonnaie, forex, plateforme qui rapporte chaque semaine. Les premiers retraits fonctionnent pour vous mettre en confiance, puis tout se ferme.</li>
            <li><strong>La fausse offre d'emploi ou de visa</strong> : un contrat à l'étranger contre des frais de dossier.</li>
            <li><strong>Le compte à vérifier</strong> : un lien vers une page qui imite Zola et vous demande vos identifiants. Nous n'envoyons jamais ce type de lien.</li>
          </ul>
          <div className="notice">La règle est simple. N'envoyez jamais d'argent, ne partagez jamais vos codes, et ne remboursez jamais un paiement que vous n'avez pas demandé, même si l'autre personne dit s'être trompée.</div>
        </section>
        <section id="photos">
          <h2>Photos intimes et chantage</h2>
          <p>Une pratique courante consiste à obtenir une photo ou une vidéo intime, puis à menacer de la diffuser à vos proches pour réclamer de l'argent.</p>
          <ul>
            <li>Ne cédez pas au chantage. Payer n'arrête rien, cela relance les demandes.</li>
            <li>Bloquez et signalez immédiatement. Conservez les captures des messages, elles peuvent servir en cas de plainte.</li>
            <li>Prévenez une personne de confiance. Ce type d'attaque compte sur la honte et l'isolement.</li>
            <li>Vous êtes la victime, pas la coupable. Une plainte auprès des autorités reste possible.</li>
          </ul>
        </section>
        <section id="rencontre">
          <h2>La première rencontre</h2>
          <ul>
            <li>Choisissez un lieu public et fréquenté, un café, un restaurant, un centre commercial. Jamais un domicile, ni le vôtre, ni le sien.</li>
            <li>Prévenez un proche. Dites où vous allez, avec qui, et convenez d'un message dans la soirée.</li>
            <li>Organisez votre propre transport, à l'aller comme au retour, pour pouvoir partir quand vous voulez.</li>
            <li>Gardez votre téléphone chargé et vos affaires sur vous.</li>
            <li>Ne laissez jamais votre verre sans surveillance et n'acceptez que les boissons servies devant vous.</li>
            <li>Restez maître de votre consommation d'alcool, c'est ce qui fait le plus souvent basculer une soirée.</li>
            <li>Si quelque chose vous met mal à l'aise, partez. Vous ne devez d'explication à personne, et le personnel du lieu peut vous aider.</li>
          </ul>
          <p>Si la personne insiste pour vous emmener ailleurs, dans un endroit privé ou isolé, considérez cela comme un motif suffisant pour mettre fin au rendez-vous.</p>
        </section>
        <section id="soiree">
          <h2>En soirée Zola</h2>
          <p>Une soirée Zola se passe dans un lieu public, avec du personnel et un organisateur. C'est un cadre plus sûr qu'un premier rendez-vous seul à seul, mais quelques réflexes restent de mise.</p>
          <ul>
            <li>Tout le monde a scanné le même code, mais ce n'est pas un contrôle d'identité. Le badge de vérification vous dit qui est bien la personne de ses photos, regardez-le en premier.</li>
            <li>Un match en soirée, c'est une conversation qui commence à quelques mètres. Prenez le temps de vous parler dans l'application avant de vous retrouver, et retrouvez-vous dans la salle, pas dehors.</li>
            <li>Ce que vous passez pendant la soirée s'efface à la fin. Personne ne sait qui vous avez passé, et vous ne le saurez pas non plus pour les autres. Aucun refus n'a à se justifier.</li>
            <li>Bloquer et signaler fonctionnent en soirée comme partout. La personne disparaît aussitôt de vos cartes, et elle n'en est pas informée.</li>
            <li>Pour le verre, le transport et l'alcool, les mêmes règles que pour une première rencontre, ci-dessus.</li>
            <li>Le personnel du lieu et l'organisateur sont là. En cas de problème sur place, adressez-vous à eux d'abord, puis signalez-nous.</li>
          </ul>
        </section>
        <section id="consentement">
          <h2>Consentement et santé</h2>
          <ul>
            <li>Le consentement se donne, se vérifie et se retire à tout moment, y compris après avoir dit oui. Un doute, une hésitation, un silence, et on s'arrête.</li>
            <li>Personne ne doit rien à personne, quels que soient les messages échangés, les cadeaux reçus ou l'addition payée.</li>
            <li>Une personne sous l'effet de l'alcool ou de substances ne peut pas consentir valablement.</li>
            <li>Le préservatif reste la protection la plus efficace contre le VIH et la plupart des infections sexuellement transmissibles.</li>
            <li>Parlez dépistage avant d'aller plus loin. Beaucoup d'infections ne donnent aucun symptôme.</li>
          </ul>
        </section>
        <section id="compte">
          <h2>Protéger votre compte</h2>
          <ul>
            <li>Choisissez un mot de passe long et différent de celui de votre e-mail.</li>
            <li>Ne partagez vos identifiants avec personne, y compris avec un match de confiance.</li>
            <li>Sur un téléphone partagé, déconnectez-vous après usage.</li>
            <li>Si vous recevez un e-mail suspect au nom de Zola, ne cliquez pas et transmettez-le nous.</li>
            <li>Le mode incognito, ouvert à tous pendant le lancement, permet de naviguer sans apparaître dans la découverte ni dans les soirées, et sans laisser de trace dans les Vues des autres.</li>
            <li>Sur un téléphone que d'autres personnes manipulent, le code secret à quatre chiffres verrouille l'ouverture de Zola. Il protège contre un téléphone laissé déverrouillé, il ne chiffre pas vos messages, et un code oublié ne se récupère pas.</li>
          </ul>
        </section>
        <section id="signaler">
          <h2>Bloquer et signaler</h2>
          <p>Sur chaque profil et dans chaque conversation, vous pouvez bloquer une personne et la signaler en deux touches. Le blocage est immédiat et n'est pas notifié à la personne bloquée. Chaque signalement est examiné par notre équipe, et ceux qui concernent un mineur passent en priorité absolue.</p>
          <p>Signalez notamment les demandes d'argent, les profils manifestement faux, le harcèlement et les menaces, les contenus sexuels non sollicités, un comportement inquiétant pendant ou après un rendez-vous, et tout profil que vous soupçonnez d'appartenir à un mineur.</p>
          <div className="notice">Signaler ne vous engage à rien et protège d'autres membres. En cas de doute, signalez, c'est nous qui vérifions.</div>
        </section>
        <section id="aide">
          <h2>Besoin d'aide</h2>
          <p>Pour toute situation qui vous préoccupe, écrivez-nous via la <a href="/contact">page contact</a>. Décrivez ce qui s'est passé, avec le prénom et la ville du profil concerné si vous les avez.</p>
          <p>En cas de danger immédiat, contactez d'abord la police ou les services d'urgence de votre localité, puis prévenez-nous. Si un mineur est concerné, consultez notre page <a href="/securite-enfants">sécurité des enfants</a>.</p>
          <p>Après une mauvaise expérience, sachez que ce n'est pas votre faute. Parlez-en à une personne de confiance, et n'hésitez pas à vous rapprocher d'une association d'aide aux victimes ou d'un professionnel de santé.</p>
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
