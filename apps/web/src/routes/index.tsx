// Le bandeau de chiffres affiche un vrai compteur (voir src/lib/counter.js).
import { Copyright } from '../components/Copyright';
import { createFileRoute } from '@tanstack/react-router';
import { fetchCounter } from '../lib/counter.js';
import { IOS_APP_ID, IOS_LIVE, storeNote } from '../lib/stores.js';
import StoreBadges from '../components/StoreBadges';
import Counter from '../components/Counter';
import { ICON_AND_FONT_LINKS } from '../lib/head';
import Analytics from '../components/Analytics';
import css0 from '../styles/pages/index.css?raw';

export const Route = createFileRoute('/')({
  head: () => ({
    meta: [
      { title: "Zola | L'app de rencontre des deux Congo, Kinshasa et Brazzaville" },
      { name: "description", content: "Zola, l'app de rencontre de la RDC et du Congo-Brazzaville. Profils vérifiés, intentions claires, des gens près de chez toi à Kinshasa, Brazzaville, Lubumbashi ou Pointe-Noire. Gratuit." },
      { property: "og:site_name", content: "Zola" },
      { property: "og:locale", content: "fr_CD" },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://zola-rdc.com/" },
      { property: "og:title", content: "Zola | L'app de rencontre des deux Congo, Kinshasa et Brazzaville" },
      { property: "og:description", content: "Zola, l'app de rencontre de la RDC et du Congo-Brazzaville. Profils vérifiés, intentions claires, des gens près de chez toi à Kinshasa, Brazzaville, Lubumbashi ou Pointe-Noire. Gratuit." },
      { property: "og:image", content: "https://zola-rdc.com/og-image.jpg" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: "Zola, des rencontres qui comptent, en RDC et au Congo-Brazzaville" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Zola | L'app de rencontre des deux Congo, Kinshasa et Brazzaville" },
      { name: "twitter:description", content: "Zola, l'app de rencontre de la RDC et du Congo-Brazzaville. Profils vérifiés, intentions claires, des gens près de chez toi à Kinshasa, Brazzaville, Lubumbashi ou Pointe-Noire. Gratuit." },
      { name: "twitter:image", content: "https://zola-rdc.com/og-image.jpg" },
      { name: "theme-color", content: "#ffffff" },
      // Bannière de Safari sur iPhone : « Obtenir » ou « Ouvrir » Zola.
      ...(IOS_LIVE ? [{ name: "apple-itunes-app", content: `app-id=${IOS_APP_ID}` }] : []),
    ],
    links: [
      { rel: "canonical", href: "https://zola-rdc.com/" },
      ...ICON_AND_FONT_LINKS,
      { rel: "dns-prefetch", href: "https://sbsxgwdpdjxsrxcccwno.supabase.co" },
      { rel: "preload", as: "image", href: "/img/scene-match-928.webp", type: "image/webp", fetchpriority: "high" },
      { rel: "stylesheet", href: "/theme.css" },
    ],
    styles: [{ children: css0 }],
    scripts: [
      { type: "application/ld+json", children: "{\n    \"@context\": \"https://schema.org\",\n    \"@graph\": [\n      {\n        \"@type\": \"Organization\",\n        \"@id\": \"https://zola-rdc.com/#organization\",\n        \"name\": \"Zola\",\n        \"legalName\": \"GOBLAIRE GROUP SAS\",\n        \"url\": \"https://zola-rdc.com/\",\n        \"logo\": \"https://zola-rdc.com/og-image.jpg\",\n        \"email\": \"contact@zola-rdc.com\",\n        \"contactPoint\": [\n          { \"@type\": \"ContactPoint\", \"contactType\": \"customer support\", \"email\": \"support@zola-rdc.com\", \"availableLanguage\": \"fr\", \"areaServed\": [\"CD\", \"CG\"] },\n          { \"@type\": \"ContactPoint\", \"contactType\": \"sales\", \"email\": \"partenaires@zola-rdc.com\", \"availableLanguage\": \"fr\", \"areaServed\": [\"CD\", \"CG\"] }\n        ],\n        \"address\": {\n          \"@type\": \"PostalAddress\",\n          \"streetAddress\": \"Immeuble Equity BCDC, 11e niveau, 15 boulevard du 30 Juin\",\n          \"addressLocality\": \"Kinshasa\",\n          \"addressCountry\": \"CD\"\n        }\n      },\n      {\n        \"@type\": \"WebSite\",\n        \"@id\": \"https://zola-rdc.com/#website\",\n        \"url\": \"https://zola-rdc.com/\",\n        \"name\": \"Zola\",\n        \"alternateName\": [\"Zola RDC\", \"Zola Congo\", \"Zola Brazzaville\", \"Zola rencontre\", \"Zola application de rencontre\", \"zola-rdc.com\"],\n        \"inLanguage\": \"fr\",\n        \"publisher\": { \"@id\": \"https://zola-rdc.com/#organization\" }\n      },\n      {\n        \"@type\": \"MobileApplication\",\n        \"@id\": \"https://zola-rdc.com/#app\",\n        \"name\": \"Zola\",\n        \"alternateName\": \"Zola RDC\",\n        \"description\": \"Application de rencontre pour la République démocratique du Congo et la République du Congo. Des profils vérifiés de sa ville, qui disent ce qu'ils cherchent, pour l'amour, l'amitié ou le réseau. Matchs, messages en temps réel, et un mode soirée qui montre qui est présent dans un lieu partenaire.\",\n        \"applicationCategory\": \"SocialNetworkingApplication\",\n        \"operatingSystem\": \"iOS, Android\",\n        \"inLanguage\": \"fr\",\n        \"areaServed\": [{ \"@type\": \"Country\", \"name\": \"République démocratique du Congo\" }, { \"@type\": \"Country\", \"name\": \"République du Congo\" }],\n        \"offers\": { \"@type\": \"Offer\", \"price\": \"0\", \"priceCurrency\": \"CDF\" },\n        \"author\": { \"@id\": \"https://zola-rdc.com/#organization\" },\n        \"url\": \"https://zola-rdc.com/\"\n      }\n    ]\n  }" },
    ],
  }),
  // Lu une fois, à la construction : le chiffre est écrit dans la page.
  loader: async () => {
    for (let attempt = 1; ; attempt++) {
      try { return await fetchCounter(); } catch (error) {
        if (attempt >= 4) throw error;
        await new Promise((r) => setTimeout(r, attempt * 2000));
      }
    }
  },
  component: Page,
});

function Page() {
  const counter = Route.useLoaderData();
  return (
    <>
      <header className="site-head">
        <div className="wrap">
          <a className="brand" href="/">zola</a>
          <nav><a href="/blog">Blog</a> <a href="/faq">Questions</a> <a href="/conseils">Sécurité</a> <a className="btn dark" href="#telecharger">Télécharger</a></nav>
        </div>
      </header>
      <main>
        {/* Héros */}
        <section className="hero">
          <div className="wrap split">
            <div className="copy">
              <span className="eyebrow">L'app de rencontre des deux Congo</span>
              <h1>Des rencontres qui comptent.</h1>
              <p className="lead" style={{ marginTop: "18px" }}>Des profils vérifiés, près de chez toi, qui cherchent la même chose que toi.</p>
              <div className="actions"><a className="btn lg" href="#telecharger">Télécharger Zola</a> <a className="btn line lg" href="#comment">Comment ça marche</a></div>
              <p className="fine">{storeNote()} Réservé aux plus de 18 ans.</p>
            </div>
            <div className="media hero-art" aria-hidden="true">
              <div className="hero-photo" />
              <div className="chip c1">
                <span className="dot">
                  <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6l7-3z" />
                    <path d="M9 12l2 2 4-4" />
                  </svg>
                </span>
                <span>Profil vérifié<small>selfie contrôlé par l'équipe</small></span>
              </div>
              <div className="chip c2">
                <span className="dot">
                  <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 20s-7-4.4-9-9c-1.3-3 .5-6 3.6-6 2 0 3.4 1.2 4.4 2.6C12 6.2 13.4 5 15.4 5c3.1 0 4.9 3 3.6 6-2 4.6-7 9-7 9z" />
                  </svg>
                </span>
                <span>C'est un match<small>dis-lui bonjour</small></span>
              </div>
            </div>
          </div>
        </section>
        {/* Vrais profils */}
        <section className="band">
          <div className="wrap split reverse">
            <div className="copy">
              <span className="eyebrow">Vrais profils</span>
              <h2>Ici, tu sais à qui tu parles.</h2>
              <p>Chaque profil peut être vérifié par un selfie, comparé à ses photos par notre équipe en moins de 24 h.</p>
              <p>Faux comptes, arnaques et insultes sont signalés en deux gestes et traités par une vraie équipe.</p>
              <div className="actions"><a className="btn dark" href="#telecharger">Télécharger Zola</a></div>
            </div>
            <figure className="media shot"><img src="/img/scene-profil-928.webp" srcSet="/img/scene-profil-560.webp 560w, /img/scene-profil-928.webp 928w" sizes="(max-width: 960px) 92vw, 540px" width="928" height="1160" loading="lazy" decoding="async" alt="Portrait d'une jeune femme souriante aux tresses" /></figure>
          </div>
        </section>
        {/* Intentions */}
        <section className="band tint">
          <div className="wrap split">
            <div className="copy">
              <span className="eyebrow">Intentions</span>
              <h2>Rencontre des gens qui cherchent la même chose que toi.</h2>
              <div className="lines">
                <p>Tu sais ce que tu veux. Dis-le.</p>
                <p>Juste discuter ? Pas de souci.</p>
                <p>Du sérieux ? On adore.</p>
              </div>
              <p>Et si tu changes d'avis, tu changes ton profil.</p>
              <div className="actions"><a className="btn line" href="#telecharger">Télécharger Zola</a></div>
            </div>
            <figure className="media shot"><img src="/img/scene-intentions-928.webp" srcSet="/img/scene-intentions-560.webp 560w, /img/scene-intentions-928.webp 928w" sizes="(max-width: 960px) 92vw, 540px" width="928" height="1160" loading="lazy" decoding="async" alt="Un couple en tenues de pagne assorties, complice et souriant" /></figure>
          </div>
        </section>
        {/* Mode soirée */}
        <section className="band">
          <div className="wrap split reverse">
            <div className="copy">
              <span className="eyebrow">Mode soirée</span>
              <h2>Tu sors ce soir ? Vois qui est là.</h2>
              <p>Dans un bar ou une soirée partenaire, tu scannes le QR code à l'entrée. Zola te montre les personnes présentes, dans la même salle que toi.</p>
              <p>Tu likes, tu matches, et tu vas dire bonjour.</p>
              <div className="actions"><a className="btn dark" href="#telecharger">Télécharger Zola</a></div>
            </div>
            <figure className="media shot"><img src="/img/scene-soiree-928.webp" srcSet="/img/scene-soiree-560.webp 560w, /img/scene-soiree-928.webp 928w" sizes="(max-width: 960px) 92vw, 540px" width="928" height="1160" loading="lazy" decoding="async" alt="Trois amies rient ensemble à une table de bar, le soir" /></figure>
          </div>
        </section>
        {/* Comment ça marche : trois cartes */}
        <section className="band tint" id="comment">
          <div className="wrap">
            <h2>3 secondes pour comprendre</h2>
            <div className="cards3">
              <div className="step">
                <span className="tag">1. Ton profil</span>
                <div className="art">
                  <svg viewBox="0 0 24 24" fill="none" stroke="#fd267a" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="8" r="4" />
                    <path d="M4 21a8 8 0 0116 0" />
                  </svg>
                </div>
                <h3>Crée ton profil</h3>
                <p>Tes photos et ce que tu cherches. C'est tout.</p>
              </div>
              <div className="step">
                <span className="tag">2. Les profils</span>
                <div className="art">
                  <svg viewBox="0 0 24 24" fill="none" stroke="#fd267a" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="7" y="3" width="12" height="16" rx="2" />
                    <path d="M4 7v11a3 3 0 003 3h9" />
                  </svg>
                </div>
                <h3>Découvre des profils</h3>
                <p>Des gens vérifiés, près de chez toi.</p>
              </div>
              <div className="step">
                <span className="tag">3. Le match</span>
                <div className="art">
                  <svg viewBox="0 0 24 24" fill="none" stroke="#fd267a" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 21s-6-4.35-9-8.5C1.5 9.5 3 5.5 6.5 5c1.9-.3 3.6.7 5.5 2.7 1.9-2 3.6-3 5.5-2.7 3.5.5 5 4.5 3.5 7.5-3 4.15-9 8.5-9 8.5z" />
                  </svg>
                </div>
                <h3>Matche et discute</h3>
                <p>Un like de chaque côté, et la conversation s'ouvre. Le reste, c'est toi.</p>
              </div>
            </div>
            <div className="below"><a className="more" href="/faq">Toutes les questions sur Zola</a> <a className="btn line" href="#telecharger">Télécharger Zola</a></div>
          </div>
        </section>
        {/* Sécurité */}
        <section className="band">
          <div className="wrap split reverse">
            <div className="copy">
              <span className="eyebrow">Sécurité</span>
              <h2>Ta sécurité passe avant tout.</h2>
              <p>Tu bloques et tu signales en deux gestes. Notre équipe lit chaque signalement, et les comptes de mineurs sont suspendus dans l'heure.</p>
              <div className="actions"><a className="btn line" href="/conseils">Nos conseils de sécurité</a></div>
            </div>
            <div className="media panel soft" aria-hidden="true">
              <div className="shield">
                <div className="big">
                  <svg viewBox="0 0 24 24" fill="none" stroke="#fd267a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 3l7 3v5.5c0 4.3-3 8.2-7 9.5-4-1.3-7-5.2-7-9.5V6z" />
                    <path d="m9 12 2 2 4-4" />
                  </svg>
                </div>
                <div className="row">
                  <i>
                    <svg viewBox="0 0 24 24" fill="none" stroke="#fd267a" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 12l5 5 9-10" />
                    </svg>
                  </i>
                  Badge vérifié par selfie
                </div>
                <div className="row">
                  <i>
                    <svg viewBox="0 0 24 24" fill="none" stroke="#fd267a" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 12l5 5 9-10" />
                    </svg>
                  </i>
                  Signalement en deux gestes
                </div>
                <div className="row">
                  <i>
                    <svg viewBox="0 0 24 24" fill="none" stroke="#fd267a" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 12l5 5 9-10" />
                    </svg>
                  </i>
                  Réservé aux plus de 18 ans
                </div>
              </div>
            </div>
          </div>
        </section>
        {/* Partenaires */}
        <section className="band tint" id="partenaires">
          <div className="wrap split">
            <div className="copy">
              <span className="eyebrow">Organisateurs</span>
              <h2>Tu organises des soirées ? Zola remplit la salle.</h2>
              <p>Bar, restaurant, afterwork de marque. Tu poses notre affiche à l'entrée, tes invités se rencontrent, et tu suis les entrées et les matchs en direct.</p>
              <div className="actions"><a className="btn dark" href="/partenaires" target="_blank" rel="noopener">Devenir partenaire</a></div>
            </div>
            <figure className="media shot"><img src="/img/scene-affiche-928.webp" srcSet="/img/scene-affiche-560.webp 560w, /img/scene-affiche-928.webp 928w" sizes="(max-width: 960px) 92vw, 540px" width="928" height="1160" loading="lazy" decoding="async" alt="Une cliente au comptoir d'un bar chaleureux" /></figure>
          </div>
        </section>
        {/* Confiance : les chiffres */}
        <section className="trust">
          <div className="wrap split">
            <div className="copy">
              <h2>Zola, des deux côtés du fleuve.</h2>
              <p>Des gens vrais, de Kinshasa à Brazzaville, de Lubumbashi à Pointe-Noire, qui veulent se rencontrer autrement.</p>
            </div>
            <div className="figures">
              <Counter initial={counter} />
              <div className="figure"><b>2</b><span>pays, la RDC et le Congo-Brazzaville</span></div>
              <div className="figure"><b>18+</b><span>la communauté des vrais adultes</span></div>
            </div>
          </div>
        </section>
        {/* Téléchargement */}
        <section id="telecharger" className="band dl">
          <div className="wrap">
            <h2>Télécharge Zola.</h2>
            <p>Ton profil en deux minutes, et les premières rencontres juste après.</p>
            <StoreBadges />
            <p className="soon">{storeNote()}</p>
          </div>
        </section>
      </main>
      <footer className="site-foot">
        <div className="wrap">
          <div className="foot-grid">
            <div>
              <a className="brand" href="/">zola</a>
              <p className="about">Des rencontres qui comptent, en RDC et au Congo-Brazzaville.</p>
            </div>
            <div>
              <h4>Zola</h4>
              <ul>
                <li><a href="/blog">Blog</a></li>
                <li><a href="/faq">Questions</a></li>
                <li><a href="/contact">Contact</a></li>
                <li><a href="/partenaires#connexion" target="_blank" rel="noopener">Espace partenaire</a></li>
              </ul>
            </div>
            <div>
              <h4>Sécurité et règles</h4>
              <ul>
                <li><a href="/conseils">Conseils de sécurité</a></li>
                <li><a href="/securite-enfants">Sécurité des enfants</a></li>
                <li><a href="/conditions">Conditions générales</a></li>
                <li><a href="/confidentialite">Confidentialité</a></li>
                <li><a href="/mentions-legales">Mentions légales</a></li>
              </ul>
            </div>
            <div>
              <h4>Télécharger</h4>
              <StoreBadges />
              <p className="about">{storeNote()}</p>
            </div>
          </div>
          <div className="foot-bottom"><Copyright /></div>
        </div>
      </footer>
      <Analytics />
    </>
  );
}
