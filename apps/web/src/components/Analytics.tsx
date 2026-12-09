// Mesure d'audience du site public (PostHog, même projet que l'app mobile).
//
// SANS COOKIE : `cookieless_mode: 'always'`. Rien n'est écrit sur l'appareil
// (ni cookie, ni localStorage, ni sessionStorage) ; PostHog compte les
// visiteurs uniques à partir d'une empreinte calculée sur ses serveurs, qui
// change chaque jour. Pas de bandeau de consentement nécessaire pour cela.
// Le réglage « Cookieless tracking » du projet PostHog doit rester activé,
// sinon les événements sont jetés à l'arrivée.
//
// Ce qui est mesuré : pages vues, temps passé (page quittée), clics
// (autocapture, sans le contenu des champs de formulaire), Web Vitals,
// clics sur les badges App Store / Google Play (`store_badge_clicked`).
// Ce qui ne l'est pas : enregistrement des sessions, sondages, feature flags.
//
// Inclus dans les pages publiques seulement. Jamais dans le backoffice
// (/admin) ni dans payer.html / paiement-retour.html (paiement).
//
// Le SDK est chargé après l'affichage, quand le navigateur est au repos :
// il ne retarde jamais la page, même sur une connexion mobile lente. Il ne
// tourne que sur le domaine de production (pas en local ni en préversion).
import { useEffect } from 'react';

const KEY = 'phc_wKDeDCEx4AfTiu895s69TiidyvoaXL9wdhvPRxx28Tay';
const PROD_HOSTS = ['zola-rdc.com', 'www.zola-rdc.com'];
let started = false;

async function start() {
  const { default: posthog } = await import('posthog-js');
  posthog.init(KEY, {
    api_host: 'https://eu.i.posthog.com',
    defaults: '2026-08-30' as never,
    cookieless_mode: 'always',
    disable_session_recording: true,
    disable_surveys: true,
    advanced_disable_flags: true,
    capture_pageleave: true,
  });

  // Badge de store cliqué : l'intention de télécharger, la vraie
  // conversion du site. Un badge « bientôt disponible » (pas de lien)
  // compte aussi, avec available: false.
  document.addEventListener(
    'click',
    (e) => {
      const badge = (e.target as Element | null)?.closest?.('.store-badge');
      if (!badge) return;
      posthog.capture('store_badge_clicked', {
        store: badge.getAttribute('data-store'),
        available: badge.tagName === 'A',
        page: location.pathname,
      }, {
        // Le badge mène vers le store : envoyer tout de suite, par
        // sendBeacon, pour que l'événement survive au départ de la page.
        send_instantly: true,
        transport: 'sendBeacon',
      });
    },
    { capture: true },
  );
}

export default function Analytics() {
  useEffect(() => {
    if (started || !PROD_HOSTS.includes(location.hostname)) return;
    started = true;
    const idle = (cb: () => void) =>
      'requestIdleCallback' in window
        ? window.requestIdleCallback(cb, { timeout: 4000 })
        : setTimeout(cb, 1500);
    const boot = () => idle(() => void start().catch(() => {}));
    if (document.readyState === 'complete') boot();
    else window.addEventListener('load', boot, { once: true });
  }, []);
  return null;
}
