
import { Copyright } from '../components/Copyright';
import { useEffect } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { ICON_AND_FONT_LINKS } from '../lib/head';
import Analytics from '../components/Analytics';
import css0 from '../styles/pages/faq.css?raw';

export const Route = createFileRoute('/faq')({
  head: () => ({
    meta: [
      { title: "F.A.Q | Zola, l'app de rencontre des deux Congo" },
      { name: "description", content: "Comment fonctionne Zola, l'app de rencontre de la RDC et du Congo-Brazzaville. Inscription, vérification, likes, matchs, messages, mode soirée, sécurité." },
      { property: "og:site_name", content: "Zola" },
      { property: "og:locale", content: "fr_CD" },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://zola-rdc.com/faq" },
      { property: "og:title", content: "F.A.Q | Zola" },
      { property: "og:description", content: "Comment fonctionne Zola. Les profils de ta ville, les matchs, la vérification, le mode soirée, la sécurité." },
      { property: "og:image", content: "https://zola-rdc.com/og-image.jpg" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "theme-color", content: "#ffffff" },
    ],
    links: [
      { rel: "canonical", href: "https://zola-rdc.com/faq" },
      ...ICON_AND_FONT_LINKS,
      { rel: "stylesheet", href: "/theme.css" },
    ],
    styles: [{ children: css0 }],
    scripts: [],
  }),
  component: Page,
});

// Données structurées FAQPage, tirées des questions affichées : elles
// restent justes quand une réponse change. Google lit le JSON-LD ajouté
// au rendu de la page.
function useFaqJsonLd() {
  useEffect(() => {
    const items = [...document.querySelectorAll('details')].map((d) => {
      const q = d.querySelector('summary');
      const a = d.querySelector('.answer');
      if (!q || !a) return null;
      return {
        '@type': 'Question',
        name: q.textContent.trim(),
        acceptedAnswer: { '@type': 'Answer', text: a.textContent.replace(/\s+/g, ' ').trim() },
      };
    }).filter(Boolean);
    if (!items.length) return;
    const ld = document.createElement('script');
    ld.type = 'application/ld+json';
    ld.textContent = JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: items });
    document.head.appendChild(ld);
    return () => ld.remove();
  }, []);
}

function Page() {
  useFaqJsonLd();
  return (
    <>
      <nav className="topbar"><a className="brand" href="/">ZOLA</a> <a className="back" href="/">Accueil</a></nav>
      <div className="hero">
        <div className="hero-inner">
          <span className="kicker">Questions fréquentes</span>
          <h1>Comment pouvons-nous vous aider ?</h1>
          <p className="updated">Si vous ne trouvez pas votre réponse ici, écrivez-nous via la <a href="/contact">page contact</a>.</p>
        </div>
      </div>
      <main>
        <p className="group-title">Démarrer</p>
        <details>
          <summary>C'est quoi Zola, exactement ?</summary>
          <div className="answer">
            <p>Zola est une application de rencontre faite pour les deux Congo, la République démocratique du Congo et le Congo-Brazzaville. Le fil Rencontres vous présente des profils de votre ville, qui disent clairement ce qu'ils cherchent. Vous likez, vous passez, et quand l'intérêt est réciproque, c'est un match et la conversation s'ouvre. Vous pouvez aussi écrire à quelqu'un sans attendre le match, voir qui a visité votre profil, et faire vérifier votre compte pour rassurer les autres membres.</p>
            <p>Et quand vous sortez, il y a le mode soirée. À l'entrée d'un lieu partenaire, vous scannez un code QR, et l'application vous montre les personnes présentes dans la salle. Vous pouvez vous parler, à quelques mètres l'un de l'autre.</p>
          </div>
        </details>
        <details>
          <summary>Zola, c'est seulement pour trouver l'amour ?</summary>
          <div className="answer">
            <p>Non. On vient sur Zola pour rencontrer quelqu'un, retrouver du monde, se faire des amis ou élargir son réseau. Votre profil affiche ce que vous cherchez, relation sérieuse, mariage ou amitié, et chacun en fait ce qu'il veut. En soirée, tout le monde voit tout le monde, quelle que soit la raison de sa présence. C'est comme dans la vraie vie, personne ne porte de badge.</p>
          </div>
        </details>
        <details>
          <summary>Zola est-il gratuit ?</summary>
          <div className="answer">
            <p>Oui, entièrement, pendant le lancement. Créer un compte, entrer en soirée, découvrir des profils, liker, matcher, discuter, écrire en premier, passer en incognito, tout est ouvert à tout le monde. Il n'y a rien à acheter dans l'application.</p>
            <p>Les likes sont limités à 25 par jour tant que votre profil n'est pas vérifié, et à 200 par jour dès qu'il l'est. La vérification est gratuite. Liker en retour quelqu'un qui vous a déjà liké ne compte jamais.</p>
            <p>La seule chose qui peut se payer, c'est l'entrée d'une soirée quand l'organisateur en fixe une. Elle se règle auprès de lui, sur place, jamais dans l'application.</p>
          </div>
        </details>
        <details>
          <summary>Comment créer un compte ?</summary>
          <div className="answer">
            <p>Téléchargez l'application, puis inscrivez-vous avec votre adresse e-mail, votre compte Google ou votre compte Apple. Vous complétez ensuite votre profil en quelques étapes, avec votre prénom, votre date de naissance, votre genre, votre ville et votre commune, vos photos et une présentation.</p>
            <p>Vous pouvez ajouter ensuite des détails facultatifs qui font toute la différence, comme la taille, le métier, les études, les langues, les centres d'intérêt, l'objectif de relation, les enfants, le rapport au tabac et à l'alcool, ou la religion.</p>
          </div>
        </details>
        <details>
          <summary>Dans quelles villes Zola est-il disponible ?</summary>
          <div className="answer">
            <p>En RDC, Zola couvre les 26 provinces, avec Kinshasa, Lubumbashi, Goma, Bukavu, Kisangani, Mbuji-Mayi, Kananga, Matadi, Kolwezi, Tshikapa, Kindu, Mbandaka, Bunia, Kalemie, Kamina, Kabinda, Isiro, Buta, Gemena, Gbadolite, Lisala, Boende, Inongo, Bandundu, Kenge, Lodja, et aussi Butembo, Beni, Likasi ou Kikwit.</p>
            <p>Au Congo-Brazzaville, Zola est présent à Brazzaville, Pointe-Noire, Dolisie, Nkayi, Madingou, Ouesso, Owando, Oyo, Impfondo, Sibiti, Djambala, Kinkala, Ewo et Mossendjo.</p>
            <p>Le fil Rencontres reste dans votre pays. Kinshasa et Brazzaville ne se mélangent pas, sauf si vous le choisissez.</p>
            <p>Par défaut, on vous propose des profils de votre ville. Une option dans les filtres permet de chercher dans tout le pays.</p>
          </div>
        </details>
        <details>
          <summary>Faut-il 18 ans pour s'inscrire ?</summary>
          <div className="answer">
            <p>Oui, sans exception. La date de naissance est contrôlée par notre serveur, pas seulement par le formulaire, et un compte déclarant moins de 18 ans ne peut pas être créé. Tout compte soupçonné d'appartenir à un mineur est suspendu, puis supprimé si le doute persiste. Voir la page <a href="/securite-enfants">sécurité des enfants</a>.</p>
          </div>
        </details>
        <p className="group-title">Rencontres, matchs et messages</p>
        <details>
          <summary>Comment fonctionnent les matchs ?</summary>
          <div className="answer">
            <p>Quand un profil vous plaît, likez-le. Si cette personne vous like aussi, c'est un match. Vous apparaissez dans les discussions l'un de l'autre et vous pouvez vous écrire. Le match mutuel est gratuit, des deux côtés.</p>
            <p>Personne ne sait que vous l'avez liké tant que le match n'a pas eu lieu, sauf si vous ouvrez son profil. Votre visite apparaît alors dans son onglet Vues.</p>
          </div>
        </details>
        <details>
          <summary>Combien de likes puis-je envoyer par jour ?</summary>
          <div className="answer">
            <p>Cela dépend d'une seule chose, si votre profil est vérifié ou non.</p>
            <p><strong>Profil vérifié</strong> : 200 likes par jour. C'est gratuit, il n'y a pas d'abonnement à prendre.<br /> <strong>Profil non vérifié</strong> : 25 likes par jour.<br /> Le compteur repart à zéro chaque jour à minuit, heure de Kinshasa et Brazzaville. Liker en retour quelqu'un qui vous a déjà liké ne compte pas.</p>
            <p>Ce choix est volontaire. Faire vérifier son profil prend deux minutes, prouve aux autres que vous êtes bien la personne sur vos photos, et rend beaucoup plus difficile la création de faux comptes en série. Plutôt que de vendre la levée de la limite, nous la donnons à ceux qui contribuent à un fil plus sain.</p>
          </div>
        </details>
        <details>
          <summary>Puis-je écrire à quelqu'un sans avoir matché ?</summary>
          <div className="answer">
            <p>Oui, c'est le message direct. Depuis une fiche de profil, vous pouvez envoyer un premier message sans attendre le like réciproque. Un seul message par personne tant qu'elle n'a pas répondu, et c'est gratuit pendant le lancement.</p>
            <p>Répondre à un message direct reçu crée le match, et la conversation devient une discussion ordinaire.</p>
          </div>
        </details>
        <details>
          <summary>À quoi sert l'onglet Activité ?</summary>
          <div className="answer">
            <p>Il rassemble tout ce qui vous concerne, en quatre parties :</p>
            <p><strong>DMs</strong> : les messages directs reçus et envoyés, en attente de réponse.<br /> <strong>Likes</strong> : les personnes qui vous ont liké. Vous les voyez en clair, gratuitement.<br /> <strong>Vues</strong> : qui a ouvert votre profil dans les dernières 24 heures.<br /> <strong>Favoris</strong> : jusqu'à 10 profils que vous mettez de côté. Ils restent privés, personne ne sait que vous l'avez fait.</p>
          </div>
        </details>
        <details>
          <summary>Quelqu'un m'a liké, dois-je payer pour lui répondre ?</summary>
          <div className="answer">
            <p>Non. Vous voyez gratuitement qui vous a liké, et un like en retour depuis l'onglet Likes crée le match tout de suite. Ces profils continuent aussi d'apparaître dans votre fil Rencontres, et si vous les likez en les croisant, le match se fait de la même façon.</p>
          </div>
        </details>
        <details>
          <summary>J'ai passé un profil par erreur, c'est perdu ?</summary>
          <div className="answer">
            <p>Non. Les profils que vous passez sont rangés dans un historique, accessible par la flèche en haut de l'onglet Rencontres. Vous pouvez les reliker gratuitement, ou les retirer définitivement de la liste. Un re-like compte comme un like ordinaire, donc il consomme votre quota du jour si votre profil n'est pas vérifié.</p>
            <p>En soirée, la même flèche ouvre l'historique de la soirée, séparé de celui-ci et effacé quand elle se termine.</p>
          </div>
        </details>
        <details>
          <summary>Qu'est-ce que je peux envoyer dans une conversation ?</summary>
          <div className="answer">
            <p>Des messages écrits, des notes vocales, des photos et des vidéos, ainsi que des réactions sur les messages reçus. Les nouveaux messages arrivent en temps réel et déclenchent une notification.</p>
            <p>Un appui long sur une conversation permet de l'archiver. Elle reste active, et vous la désarchivez quand vous voulez.</p>
          </div>
        </details>
        <details>
          <summary>Mes messages sont-ils privés ?</summary>
          <div className="answer">
            <p>Oui. Vos conversations ne sont visibles que de vous et de votre interlocuteur. Notre équipe n'y accède que dans un seul cas, l'examen d'un signalement, pour protéger la communauté. Chaque ouverture de ce type est enregistrée dans notre journal interne.</p>
          </div>
        </details>
        <details>
          <summary>Pourquoi je ne vois plus de profils ?</summary>
          <div className="answer">
            <p>Cela arrive quand vous avez vu tous les profils correspondant à vos critères dans votre ville. Élargissez votre tranche d'âge, assouplissez vos filtres, activez la recherche dans tout le pays, ou repassez plus tard, de nouveaux membres s'inscrivent chaque jour.</p>
          </div>
        </details>
        <details>
          <summary>Puis-je filtrer plus finement les profils proposés ?</summary>
          <div className="answer">
            <p>Oui, depuis Profil, Paramètres, Filtres de recherche. Vous pouvez filtrer par ville ou chercher dans tout le pays, par âge, genre, religion, enfants, tabac, profils en ligne uniquement, intentions, et activer le filtre des messages directs, qui ne laisse écrire que les profils correspondant exactement à vos critères. Tout est ouvert pendant le lancement.</p>
            <p>En soirée, ces filtres ne s'appliquent pas. Vous êtes sur place, vous voyez tout le monde.</p>
          </div>
        </details>
        <p className="group-title">Les soirées</p>
        <details>
          <summary>Comment entrer dans une soirée ?</summary>
          <div className="answer">
            <p>Les lieux et organisateurs partenaires affichent un code QR à l'entrée. Ouvrez Scanner depuis votre profil et visez le code. Si l'entrée est libre, vous êtes dedans tout de suite. Si l'organisateur a fixé un prix, l'application vous l'indique. Vous réglez auprès de lui, puis vous rescannez une fois que vous êtes sur la liste.</p>
            <p>L'entrée se valide une seule fois. Vous pouvez sortir et revenir librement, sans rescanner.</p>
          </div>
        </details>
        <details>
          <summary>Faut-il un compte Zola pour entrer ?</summary>
          <div className="answer">
            <p>Oui, c'est le principe. Le scan se fait dans l'application, avec votre compte. C'est lui qui vous fait entrer et qui vous rend visible des autres personnes présentes. Sans compte, pas de scan, et donc pas d'accès à la partie Zola de la soirée.</p>
          </div>
        </details>
        <details>
          <summary>Qui est-ce que je vois en soirée ?</summary>
          <div className="answer">
            <p>Toutes les personnes qui ont scanné le code de la même soirée, et uniquement elles. L'onglet Rencontres passe en mode soirée, avec les mêmes cartes que d'habitude, mais seulement des gens présents. Vous ne voyez cette liste que si vous êtes vous-même entré.</p>
            <p>Chacun apparaît avec son profil habituel, tel qu'il est. Quelqu'un venu pour son réseau et quelqu'un venu pour rencontrer se voient de la même façon. À vous de faire le tri.</p>
          </div>
        </details>
        <details>
          <summary>Que devient ce que j'ai fait pendant la soirée ?</summary>
          <div className="answer">
            <p>Ce qui se passe en soirée reste en soirée. Les profils que vous passez pendant la soirée sont rangés dans un historique propre à cette soirée, et vous pouvez revenir dessus tant qu'elle dure. Quand elle se termine, cet historique s'efface. Dire non un soir, ce n'est pas dire non pour toujours, et ça ne touche pas à votre historique Rencontres.</p>
            <p>Les likes, les matchs et les conversations, eux, restent. Si vous avez liké quelqu'un à la soirée, il le voit dans son onglet Likes ; si vous avez matché, la discussion continue le lendemain.</p>
          </div>
        </details>
        <details>
          <summary>Quand la soirée se termine-t-elle ?</summary>
          <div className="answer">
            <p>À l'heure fixée par l'organisateur, ou plus tôt s'il met fin à l'accès. Il peut aussi la prolonger si elle déborde. Une fois la soirée terminée, le code ne fonctionne plus, l'onglet Rencontres reprend le fil de votre ville et l'historique de la soirée disparaît.</p>
          </div>
        </details>
        <details>
          <summary>Le scan a été refusé, pourquoi ?</summary>
          <div className="answer">
            <p>Le code ne correspond à aucune soirée en cours. Vérifiez auprès de l'organisateur que la soirée est bien ouverte. Si l'entrée est payante, réglez-la auprès de lui puis rescannez le code, votre entrée sera reconnue.</p>
          </div>
        </details>
        <details>
          <summary>Je tiens un bar, un restaurant ou une marque. Comment organiser une soirée Zola ?</summary>
          <div className="answer">
            <p>Créez votre compte sur l'<a href="/partenaires">espace partenaire</a> et déposez votre dossier : le nom du lieu, la ville, un contact. L'équipe le valide sous 48 h ouvrées. Ensuite, vous demandez vos soirées depuis votre espace, nous les créons, et vous y téléchargez l'affiche avec le code QR à poser à l'entrée. Pendant et après la soirée, vous y suivez les entrées, les profils vérifiés et les matchs nés sur place, en chiffres, sans jamais voir qui est venu. Une question avant de vous lancer ? Écrivez à <a href="mailto:partenaires@zola-rdc.com">partenaires@zola-rdc.com</a>.</p>
            <p>Une soirée Zola, c'est du monde qui vient pour se rencontrer et qui consomme sur place. Pour un opérateur ou une marque, c'est une audience réunie physiquement, avec des chiffres à la fin.</p>
          </div>
        </details>
        <p className="group-title">Payer</p>
        <details>
          <summary>Y a-t-il quelque chose à payer dans l'application ?</summary>
          <div className="answer">
            <p>Non, rien, pendant le lancement. Il n'y a ni abonnement, ni monnaie interne, ni achat dans l'application. Ce qui est ouvert aujourd'hui l'est pour tout le monde.</p>
            <p>La seule dépense possible est l'entrée d'une soirée quand l'organisateur en fixe une. Elle se règle par Mobile Money au moment du scan, dans la monnaie du pays. En RDC, en francs congolais avec Airtel Money, Orange Money ou M-Pesa. Au Congo-Brazzaville, en francs CFA avec MTN Mobile Money ou Airtel Money.</p>
          </div>
        </details>
        <details>
          <summary>Quelqu'un me demande d'envoyer de l'argent au nom de Zola</summary>
          <div className="answer">
            <p>C'est une arnaque, sans exception. Zola ne vous demande aucun paiement dans l'application, et une entrée de soirée se règle uniquement auprès de l'organisateur, à l'entrée du lieu.</p>
            <p>Nous ne vous demanderons jamais d'envoyer de l'argent sur un numéro personnel, de communiquer un code reçu par SMS, ni de donner votre mot de passe. Signalez immédiatement toute demande de ce type.</p>
          </div>
        </details>
        <p className="group-title">Le mode Incognito</p>
        <details>
          <summary>Que m'apporte l'Incognito ?</summary>
          <div className="answer">
            <p>Quatre choses. Votre profil sort du fil Rencontres et du fil des soirées, personne ne tombe dessus par hasard. Votre dernière activité n'est plus affichée. Vos visites ne sont plus enregistrées dans les Vues des autres. Et vous débloquez le code secret qui verrouille l'application.</p>
            <p>Vous continuez, de votre côté, à voir tout le monde et à écrire en premier. En soirée, l'incognito vaut aussi. Vous voyez les présents, ils ne vous voient pas.</p>
          </div>
        </details>
        <details>
          <summary>Combien coûte l'Incognito ?</summary>
          <div className="answer">
            <p>Rien pendant le lancement. Il est ouvert à tous depuis Profil, Paramètres. Il deviendra plus tard un forfait sans reconduction automatique, et les comptes passés en incognito pendant le lancement seront prévenus à l'avance dans l'application.</p>
          </div>
        </details>
        <details>
          <summary>C'est quoi le code secret ?</summary>
          <div className="answer">
            <p>Un code à quatre chiffres demandé à l'ouverture de Zola et après une absence prolongée. Il est rangé dans le coffre-fort de votre téléphone et n'est jamais envoyé à nos serveurs.</p>
            <p>Il protège contre quelqu'un qui prend votre téléphone déverrouillé en main. Il ne chiffre pas vos messages, et il n'existe aucune récupération. Un code oublié se règle en désinstallant puis en réinstallant l'application.</p>
          </div>
        </details>
        <p className="group-title">Vérification du profil</p>
        <details>
          <summary>Comment faire vérifier mon profil ?</summary>
          <div className="answer">
            <p>Depuis votre profil, lancez la vérification. Le serveur tire au sort un geste et vous demande un selfie le reproduisant, visage net et entièrement visible, sans lunettes de soleil ni casquette baissée.</p>
            <p>Notre équipe compare ce selfie à vos photos de profil, sous 24 heures. Le geste est tiré au sort et attribué à votre compte, impossible de le choisir ou de réutiliser une ancienne photo.</p>
          </div>
        </details>
        <details>
          <summary>À quoi sert le badge de vérification ?</summary>
          <div className="answer">
            <p>Il indique aux autres membres que la personne sur les photos est bien celle qui tient le compte. Un profil vérifié a quatre fois plus de likes par jour, est mieux mis en avant et reçoit davantage de réponses. En soirée, c'est le badge que l'on regarde en premier.</p>
            <p>Ce badge n'est pas un contrôle d'identité officiel et ne dit rien du casier judiciaire ni des intentions de la personne. Gardez les mêmes réflexes de prudence, décrits sur la page <a href="/conseils">conseils et sécurité</a>.</p>
          </div>
        </details>
        <p className="group-title">Sécurité et compte</p>
        <details>
          <summary>Comment bloquer ou signaler quelqu'un ?</summary>
          <div className="answer">
            <p>Sur chaque profil et dans chaque conversation, y compris sans match, vous trouverez une option pour bloquer et une option pour signaler. Le blocage est immédiat. La personne ne peut plus vous voir ni vous contacter, la conversation se ferme, et elle n'en est pas informée.</p>
            <p>Signaler bloque également la personne. Les signalements sont examinés par notre équipe, et ceux qui concernent un mineur passent en priorité absolue.</p>
          </div>
        </details>
        <details>
          <summary>Quels sont vos conseils pour une première rencontre ?</summary>
          <div className="answer">
            <p>Restez dans l'application pour discuter le temps de faire connaissance. Choisissez un lieu public, prévenez un proche, organisez votre propre transport. En soirée Zola, vous êtes déjà dans un lieu public avec du personnel, mais gardez tout de même votre verre à l'œil et partez si quelque chose vous gêne. Et surtout, n'envoyez jamais d'argent et ne partagez jamais d'informations bancaires, quelle que soit l'histoire qu'on vous raconte.</p>
            <p>La page <a href="/conseils">conseils et sécurité</a> détaille les arnaques les plus courantes dans les deux Congo et les réflexes qui les désamorcent.</p>
          </div>
        </details>
        <details>
          <summary>Comment supprimer mon compte ?</summary>
          <div className="answer">
            <p>Dans l'application, allez dans Profil, puis Paramètres, puis Supprimer mon compte. Votre profil disparaît aussitôt pour les autres membres. Vous avez ensuite 30 jours pour changer d'avis : reconnectez-vous avec le même e-mail pour retrouver votre compte. Passé ce délai, profil, photos, matchs, messages et entrées en soirée sont définitivement effacés.</p>
            <p>Au même endroit, vous pouvez aussi suspendre votre compte : il est masqué aux autres sans rien effacer, aussi longtemps que vous le souhaitez.</p>
            <p>Se déconnecter ou désinstaller l'application ne supprime pas le compte. Le profil reste visible et les conversations restent ouvertes.</p>
          </div>
        </details>
      </main>
      <footer>
        <nav className="foot-nav"><a href="/blog">Blog</a> <a href="/faq">F.A.Q</a> <a href="/conditions">Conditions générales</a> <a href="/confidentialite">Confidentialité</a> <a href="/conseils">Conseils et sécurité</a> <a href="/securite-enfants">Sécurité des enfants</a> <a href="/mentions-legales">Mentions légales</a> <a href="/contact">Contact</a></nav>
        <p className="foot-copy"><Copyright /></p>
      </footer>
      <Analytics />
    </>
  );
}
