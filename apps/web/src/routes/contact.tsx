
import { Copyright } from '../components/Copyright';
import { useEffect, useRef, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { SUPABASE_URL, SUPABASE_KEY } from '../lib/supabase-public.js';
import { ICON_AND_FONT_LINKS } from '../lib/head';
import Analytics from '../components/Analytics';
import css0 from '../styles/pages/contact.css?raw';

export const Route = createFileRoute('/contact')({
  head: () => ({
    meta: [
      { title: "Contact | Zola, l'app de rencontre des deux Congo" },
      { property: "og:site_name", content: "Zola" },
      { property: "og:locale", content: "fr_CD" },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://zola-rdc.com/contact" },
      { property: "og:title", content: "Contact | Zola" },
      { property: "og:description", content: "Contacter l'équipe Zola. Partenariats et soirées, support, signalements, sécurité des enfants, données personnelles." },
      { property: "og:image", content: "https://zola-rdc.com/og-image.jpg" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "description", content: "Contacter l'équipe Zola. Partenariats et soirées pour les bars, restaurants et marques, support, signalements, sécurité des enfants, données personnelles." },
      { name: "theme-color", content: "#ffffff" },
    ],
    links: [
      { rel: "canonical", href: "https://zola-rdc.com/contact" },
      ...ICON_AND_FONT_LINKS,
      { rel: "stylesheet", href: "/theme.css" },
      { rel: "stylesheet", href: "/legal.css" },
    ],
    styles: [{ children: css0 }],
    scripts: [
      { type: "application/ld+json", children: "{\n    \"@context\": \"https://schema.org\",\n    \"@type\": \"ContactPage\",\n    \"url\": \"https://zola-rdc.com/contact\",\n    \"name\": \"Contacter l'équipe Zola\",\n    \"inLanguage\": \"fr\",\n    \"about\": {\n      \"@type\": \"Organization\",\n      \"@id\": \"https://zola-rdc.com/#organization\",\n      \"name\": \"Zola\",\n      \"legalName\": \"GOBLAIRE GROUP SAS\",\n      \"url\": \"https://zola-rdc.com/\",\n      \"contactPoint\": [\n        { \"@type\": \"ContactPoint\", \"contactType\": \"customer support\", \"email\": \"support@zola-rdc.com\", \"availableLanguage\": \"fr\", \"areaServed\": [\"CD\", \"CG\"] },\n        { \"@type\": \"ContactPoint\", \"contactType\": \"sales\", \"email\": \"partenaires@zola-rdc.com\", \"availableLanguage\": \"fr\", \"areaServed\": [\"CD\", \"CG\"] },\n        { \"@type\": \"ContactPoint\", \"contactType\": \"emergency\", \"name\": \"Sécurité des enfants\", \"email\": \"securite@zola-rdc.com\", \"availableLanguage\": \"fr\" },\n        { \"@type\": \"ContactPoint\", \"contactType\": \"public relations\", \"email\": \"contact@zola-rdc.com\", \"availableLanguage\": \"fr\" }\n      ]\n    }\n  }" },
    ],
  }),
  component: Page,
});

const PLACEHOLDER = {
  partenariat: "Parlez-nous du lieu, du public attendu et de ce que vous imaginez pour la soirée.",
  support: "Décrivez ce qui se passe, ce que vous avez essayé, et depuis quand.",
  signalement: "Ce qui s'est passé, quand, et dans quelle conversation si vous le savez.",
  securite: "Ce que vous avez vu, quand, et tout détail utile pour retrouver le profil.",
  donnees: "Précisez votre demande. Nous répondons sous un mois.",
  presse: "Votre sujet, votre angle et votre date de bouclage.",
  autre: "Votre question ou votre idée.",
};

// Arrivée par un lien précis : le besoin est déjà choisi.
const FROM_HASH = { '#partenaires': 'partenariat', '#securite-enfants': 'securite', '#contact': 'autre' };

function Page() {
  const formRef = useRef<HTMLFormElement>(null);
  const [topic, setTopic] = useState<string | null>(null);
  const [bad, setBad] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState({ text: '', tone: '' });
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const say = (text: string, tone = '') => setMsg({ text, tone });

  // N'affiche que les champs du besoin choisi. Avant tout choix, rien n'est
  // masqué : c'est le bloc entier (.cf-rest) qui l'est.
  const shown = (forTopics: string) => {
    if (!topic) return {};
    const on = forTopics.split(' ').includes(topic);
    return { hidden: !on, style: on ? undefined : { display: 'none' } };
  };
  const field = (key: string) => (bad.has(key) ? 'field bad' : 'field');

  function choose(t: string) {
    setTopic(t);
    say('');
  }

  useEffect(() => {
    const preset = FROM_HASH[location.hash];
    const radio = preset && formRef.current?.querySelector<HTMLInputElement>(`input[name=topic][value=${preset}]`);
    if (radio) { radio.checked = true; choose(preset); }
  }, []);

  function onChange(e: React.ChangeEvent<HTMLFormElement>) {
    const el = e.target as unknown as HTMLInputElement;
    if (el.name === 'topic') choose(el.value);
  }

  async function onSubmit(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const form = ev.currentTarget;
    if (!topic) { say('Choisissez votre besoin.', 'err'); return; }

    const wrong = new Set<string>();
    let first: HTMLElement | null = null;
    const need = (key: string, el: HTMLElement, ok: boolean) => {
      if (!ok) { wrong.add(key); first ??= el; }
    };

    const details: Record<string, string> = {};
    form.querySelectorAll<HTMLInputElement>('[data-detail]').forEach((el) => {
      if (el.closest('[hidden]')) return; // champ d'un autre besoin
      const key = el.getAttribute('data-detail');
      const v = (el.value || '').trim();
      if (el.hasAttribute('data-required')) need(key, el, !!v);
      if (v) details[key] = v;
    });

    const els = form.elements as unknown as Record<string, HTMLInputElement>;
    const name = els.name.value.trim();
    const email = els.email.value.trim();
    const text = els.message.value.trim();
    need('name', els.name, name.length >= 2);
    need('email', els.email, /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email));
    need('message', els.message, text.length >= 10);
    setBad(wrong);
    if (first) {
      say(text.length && text.length < 10 && first === els.message
        ? 'Votre message est un peu court.'
        : 'Il manque une information, elle est en rouge.', 'err');
      first.focus();
      return;
    }

    setSending(true);
    say('Envoi en cours...');
    try {
      const res = await fetch(SUPABASE_URL + '/rest/v1/rpc/submit_contact_form', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY },
        body: JSON.stringify({
          p_topic: topic,
          p_name: name,
          p_email: email,
          p_message: text,
          p_phone: els.phone.value.trim() || null,
          p_details: details,
          p_website: els.website.value,
        }),
      });
      if (!res.ok) throw new Error('http ' + res.status);
      const status = await res.json();
      if (status === 'ok') {
        setSent(true);
        say('Merci, votre message est bien arrivé. On vous répond sous 48 h ouvrées, à ' + email + '.', 'ok');
      } else if (status === 'too_many') {
        say("Vous nous avez déjà écrit plusieurs fois dans l'heure. On lit tout, merci de patienter un peu.", 'err');
      } else if (status === 'invalid_email') {
        setBad(new Set(['email']));
        say('Cette adresse e-mail ne semble pas valide.', 'err');
      } else {
        say('Il manque une information, vérifiez le formulaire.', 'err');
      }
    } catch {
      say("L'envoi n'a pas abouti. Vérifiez votre connexion et réessayez.", 'err');
    } finally {
      setSending(false);
    }
  }
  return (
    <>
      <nav className="topbar"><a className="brand" href="/">ZOLA</a> <a className="back" href="/">Accueil</a></nav>
      <div className="hero">
        <div className="hero-inner">
          <span className="kicker">On vous écoute</span>
          <h1>Contacter l'équipe Zola</h1>
          <p className="updated">Choisissez votre besoin, votre message arrive directement à la bonne personne. Réponse sous 48 h ouvrées, en français.</p>
        </div>
      </div>
      <main>
        <section className="cf-wrap" id="partenaires" aria-labelledby="cf-title">
          <h2 id="cf-title" className="cf-title">Écrivez-nous</h2>
          <form id="cf" className={sent ? 'cf sent' : 'cf'} noValidate ref={formRef} onChange={onChange} onSubmit={onSubmit}>
            <fieldset className="topics">
              <legend>Votre besoin</legend>
              <label className="topic"><input type="radio" name="topic" defaultValue="partenariat" required /> <span><b>Organiser une soirée</b><small>Bar, restaurant, marque, opérateur</small></span></label>
              {' '}
              <label className="topic"><input type="radio" name="topic" defaultValue="support" /> <span><b>Souci avec mon compte</b><small>Connexion, profil, entrée en soirée</small></span></label>
              {' '}
              <label className="topic"><input type="radio" name="topic" defaultValue="signalement" /> <span><b>Signaler un membre</b><small>Faux profil, arnaque, harcèlement</small></span></label>
              {' '}
              <label className="topic"><input type="radio" name="topic" defaultValue="securite" /> <span><b>Sécurité d'un enfant</b><small>Un mineur, ou un enfant en danger</small></span></label>
              {' '}
              <label className="topic"><input type="radio" name="topic" defaultValue="donnees" /> <span><b>Mes données personnelles</b><small>Accès, correction, effacement</small></span></label>
              {' '}
              <label className="topic"><input type="radio" name="topic" defaultValue="presse" /> <span><b>Presse et médias</b><small>Interview, article, reportage</small></span></label>
              {' '}
              <label className="topic"><input type="radio" name="topic" defaultValue="autre" /> <span><b>Une question, une idée</b><small>Tout le reste</small></span></label>
            </fieldset>
            <div className="cf-rest" hidden={!topic}>
              <div className="cf-note warn" {...shown("securite")}>Ces messages passent avant tout le reste et sont lus par le responsable sécurité en personne. Décrivez ce que vous avez vu, sans joindre d'image.</div>
              <div className="cf-note notice" {...shown("signalement")}>Depuis l'application, le plus rapide reste le bouton Signaler sur le profil ou dans la conversation. Ce formulaire sert si vous n'y avez plus accès.</div>
              <div className="grid2">
                <label className={field("Lieu ou marque")} {...shown("partenariat")}>Lieu ou marque <input type="text" data-detail="Lieu ou marque" data-required="" maxLength="120" placeholder="Le Bar Matonge, Vodacom..." /></label>
                {' '}
                <label className={field("Ville")} {...shown("partenariat")}>Ville <input type="text" data-detail="Ville" data-required="" maxLength="80" placeholder="Kinshasa, Brazzaville..." /></label>
                {' '}
                <label className={field("Date envisagée")} {...shown("partenariat")}>Date envisagée <input type="text" data-detail="Date envisagée" maxLength="80" placeholder="Samedi 12 décembre" /></label>
                {' '}
                <label className="field" {...shown("partenariat")}>Personnes attendues <input type="text" inputMode="numeric" data-detail="Personnes attendues" maxLength="20" placeholder="150" /></label>
                {' '}
                <label className="field" {...shown("support")}>
                  Votre téléphone{' '}
                  <select data-detail="Appareil">
                    <option value="">Choisir</option>
                    <option>iPhone</option>
                    <option>Android</option>
                  </select>
                </label>
                {' '}
                <label className={field("Prénom du profil")} {...shown("signalement securite")}>Prénom du profil concerné <input type="text" data-detail="Prénom du profil" maxLength="80" /></label>
                {' '}
                <label className={field("Ville du profil")} {...shown("signalement securite")}>Ville du profil <input type="text" data-detail="Ville du profil" maxLength="80" /></label>
                {' '}
                <label className={field("Demande")} {...shown("donnees")}>
                  Votre demande{' '}
                  <select data-detail="Demande" data-required="">
                    <option value="">Choisir</option>
                    <option>Accéder à mes données</option>
                    <option>Corriger mes données</option>
                    <option>Effacer mes données</option>
                    <option>Autre question</option>
                  </select>
                </label>
                {' '}
                <label className={field("Média")} {...shown("presse")}>Média <input type="text" data-detail="Média" data-required="" maxLength="120" placeholder="Nom du journal, de la radio, de la chaîne" /></label>
              </div>
              <div className="grid2"><label className={field("name")}>Votre nom <input type="text" name="name" autoComplete="name" required maxLength="120" /> </label> <label className={field("email")}>Votre e-mail <input type="email" name="email" autoComplete="email" required maxLength="254" /> <small className="help" {...shown("support donnees")}>Celui de votre compte Zola, on vous retrouve plus vite.</small> </label> <label className="field">Téléphone ou WhatsApp <span className="opt">facultatif</span> <input type="tel" name="phone" autoComplete="tel" maxLength="40" placeholder="+243 ou +242" /> </label></div>
              <label className={field("message")}>
                Votre message{' '}
                <textarea name="message" rows="6" required minLength="10" maxLength="4000" placeholder={topic ? PLACEHOLDER[topic] || '' : undefined} />
              </label>
              {/* Piège à robots : invisible pour un humain, rempli par un robot. */}
              <div className="hp" aria-hidden="true"><label>Site web <input type="text" name="website" tabIndex="-1" autoComplete="off" /></label></div>
              <div className="cf-foot">
                <button className="btn lg" type="submit" id="cf-btn" disabled={sending}>Envoyer le message</button>
                <p className={msg.tone ? `cf-msg ${msg.tone}` : 'cf-msg'} id="cf-msg" role="status" aria-live="polite">{msg.text}</p>
              </div>
              <p className="cf-legal">Votre message sert uniquement à vous répondre. Plus de détails dans la <a href="/confidentialite">politique de confidentialité</a>.</p>
            </div>
          </form>
        </section>
        <h2 className="direct-title">Vous préférez l'e-mail ?</h2>
        <div className="cards">
          <div className="card" id="partenariats">
            <h2>Partenariats et soirées</h2>
            <p>Vous tenez un bar, un restaurant, une salle, ou vous organisez des événements pour une marque ou un opérateur ? Une soirée Zola, c'est du monde qui vient pour se rencontrer et qui reste sur place. Nous créons votre soirée, vous recevez le code QR à afficher à l'entrée, vous fixez l'heure de fin et le prix d'entrée si vous en voulez un, et vous recevez un bilan chiffré à la fin.</p>
            <p>Le plus simple : créez votre compte sur l'<a href="/partenaires">espace partenaire</a> et déposez votre dossier, vous y suivrez ensuite vos soirées et leurs chiffres. Vous pouvez aussi nous écrire avec le nom du lieu ou de la marque, la ville, et la date que vous avez en tête. On vous rappelle sous 48 h ouvrées.</p>
            <a className="mail" href="mailto:partenaires@zola-rdc.com?subject=Organiser%20une%20soir%C3%A9e%20Zola">partenaires@zola-rdc.com</a>
          </div>
          <div className="card" id="contact">
            <h2>Nous écrire</h2>
            <p>Une question sur Zola, une idée, une demande de la presse, une proposition de collaboration qui n'est pas une soirée, ou simplement envie de nous dire quelque chose ? C'est ici. On lit tout, et on répond.</p>
            <a className="mail" href="mailto:contact@zola-rdc.com">contact@zola-rdc.com</a>
          </div>
          <div className="card">
            <h2>Support</h2>
            <p>Un souci avec votre compte, une connexion qui ne passe pas, une entrée en soirée qui n'est pas reconnue. Écrivez-nous depuis l'adresse e-mail de votre compte, on vous retrouve plus vite.</p>
            <p>Pour une soirée, indiquez le nom de la soirée et l'heure de votre scan.</p>
            <a className="mail" href="mailto:support@zola-rdc.com">support@zola-rdc.com</a>
          </div>
          <div className="card">
            <h2>Signaler un membre</h2>
            <p>Le plus rapide reste le bouton Signaler présent sur chaque profil et dans chaque conversation. Le signalement arrive directement à notre équipe de modération, avec le contexte.</p>
            <p>Si vous n'avez plus accès à l'application, écrivez au support en précisant le prénom et la ville du profil concerné.</p>
          </div>
          <div className="card" id="securite-enfants">
            <h2>Sécurité des enfants</h2>
            <p>Vous pensez qu'un mineur est sur Zola, ou qu'un membre s'en prend à un enfant ? Écrivez à l'adresse ci-dessous. Ces messages passent avant tout le reste, ils sont lus par le responsable sécurité en personne, et le compte visé est suspendu le temps de vérifier.</p>
            <p>Décrivez ce que vous avez vu, avec le prénom et la ville du profil si vous les avez. Ne joignez aucune image, la description suffit. Les autorités et les organismes de protection de l'enfance peuvent utiliser cette même adresse.</p>
            <a className="mail" href="mailto:securite@zola-rdc.com">securite@zola-rdc.com</a>
            <p style={{ marginTop: "12px" }}>Le référent est Martin Bitha, responsable sécurité et conformité de GOBLAIRE GROUP SAS. La procédure complète est sur la page <a href="/securite-enfants">sécurité des enfants</a>.</p>
          </div>
          <div className="card">
            <h2>Données personnelles</h2>
            <p>Accès, rectification, effacement, ou question sur la <a href="/confidentialite">politique de confidentialité</a>. Écrivez au support avec « Données personnelles » en objet. Nous répondons sous un mois.</p>
          </div>
          <div className="card">
            <h2>Éditeur du service</h2>
            <p>Zola est un service de GOBLAIRE GROUP SAS, société établie en République démocratique du Congo. Détail sur la page <a href="/mentions-legales">mentions légales</a>.</p>
            <address className="addr">GOBLAIRE GROUP SAS<br /> 11ᵉ niveau, immeuble Equity BCDC<br /> 15 boulevard du 30 Juin<br /> Kinshasa, RDC</address>
          </div>
        </div>
      </main>
      <footer>
        <nav className="foot-nav"><a href="/blog">Blog</a> <a href="/faq">F.A.Q</a> <a href="/conditions">Conditions générales</a> <a href="/confidentialite">Confidentialité</a> <a href="/conseils">Conseils et sécurité</a> <a href="/securite-enfants">Sécurité des enfants</a> <a href="/mentions-legales">Mentions légales</a> <a href="/contact">Contact</a></nav>
        <p className="foot-copy"><Copyright /></p>
      </footer>
      <Analytics />
    </>
  );
}
