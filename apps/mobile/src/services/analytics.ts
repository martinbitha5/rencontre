// Mesure d'audience (PostHog), branchée le 08/12/2026.
//
// À quoi ça sert : voir où les gens décrochent (inscription → profil → like →
// match → message), qui revient d'une semaine sur l'autre, et où le paiement
// des soirées échoue. Rien de plus.
//
// RÈGLES DE CONFIDENTIALITÉ — une app de rencontre, donc à ne jamais assouplir :
// - aucun contenu : ni texte de message, ni photo, ni bio, ni nom, ni e-mail,
//   ni numéro de téléphone ;
// - aucun identifiant d'une AUTRE personne (profil liké, match, conversation) :
//   on compte des actions, on ne trace pas qui parle à qui ;
// - pas d'orientation (`looking_for`) ni de religion dans les propriétés ;
// - l'âge part en tranche, jamais la date de naissance ;
// - pas d'enregistrement de sessions (session replay), pas de capture des
//   touchers ni de la console : ils emporteraient des conversations à l'écran ;
// - les écrans sont nommés par leur modèle de route (« /chat/[matchId] »),
//   jamais par l'adresse réelle qui contient l'identifiant.
//
// Le seul identifiant envoyé est l'UUID Supabase du compte connecté.
//
// Sans clé (EXPO_PUBLIC_POSTHOG_KEY absente) ou en développement, tout est
// inerte : chaque fonction ci-dessous devient une opération vide. Pour tester
// la mesure depuis un build de dev, mettre EXPO_PUBLIC_POSTHOG_DEBUG=1.
import PostHog from 'posthog-react-native';

const KEY = process.env.EXPO_PUBLIC_POSTHOG_KEY;
const HOST = process.env.EXPO_PUBLIC_POSTHOG_HOST || 'https://eu.i.posthog.com';
const DEBUG = process.env.EXPO_PUBLIC_POSTHOG_DEBUG === '1';

const client: PostHog | null = KEY
  ? new PostHog(KEY, {
      host: HOST,
      disabled: __DEV__ && !DEBUG,
      // Ouvertures et mises en arrière-plan de l'app : la base de la rétention.
      captureAppLifecycleEvents: true,
      enableSessionReplay: false,
      // Plantages JS uniquement. La console reste hors champ : des messages
      // d'erreur y citent parfois des données de l'utilisateur.
      errorTracking: {
        autocapture: { uncaughtExceptions: true, unhandledRejections: true, console: false },
      },
      // Pas de feature flags pour l'instant : aucune requête au démarrage.
      preloadFeatureFlags: false,
      // Réseau mobile cher en RDC : envois groupés, file conservée hors ligne.
      flushAt: 20,
      flushInterval: 30_000,
      maxQueueSize: 1000,
    })
  : null;

// ---------- Catalogue des événements ----------
//
// Toute mesure passe par ce type : un événement absent d'ici ne peut pas être
// envoyé. Ajouter une ligne ici, c'est relire les règles du haut de fichier.

export type SwipeOutcome = 'ok' | 'match' | 'limit_reached' | 'already_liked';
export type LikeSource = 'discover' | 'event' | 'history' | 'event_history' | 'like_back';
export type ScanOutcome = 'invalid' | 'free' | 'already' | 'payment_required' | 'error';
export type EventPaymentOutcome =
  | 'success'
  | 'cancelled'
  | 'failed'
  | 'pending'
  | 'dismissed'
  | 'unavailable'
  | 'error';

interface AnalyticsEvents {
  auth_code_requested: { flow: 'signup' | 'login' };
  auth_oauth_completed: { provider: 'google' | 'apple' };
  onboarding_completed: { photos: number; has_bio: boolean };
  onboarding_resumed: { step: string };
  referral_code_redeemed: { source: 'onboarding' | 'settings' };
  profile_swiped: { source: 'discover' | 'event'; liked: boolean; outcome: SwipeOutcome };
  history_liked: { source: 'history' | 'event_history'; outcome: 'ok' | 'match' | 'limit_reached' | 'insufficient_coins' };
  like_back_sent: { outcome: 'match' | 'insufficient_coins' };
  match_created: { source: LikeSource };
  like_limit_reached: { source: LikeSource; limit: number };
  direct_message_sent: { charged: boolean; existing_match: boolean };
  message_sent: { kind: 'text' | 'audio' | 'image' | 'video'; is_reply: boolean };
  favorite_added: Record<string, never>;
  call_started: { video: boolean; outcome: 'ok' | 'busy' | 'not_allowed' | 'rate_limited' | 'error' };
  call_answered: { video: boolean; accepted: boolean };
  // Qualité mesurée par Agora pendant l'appel (18/12/2026), pour savoir si
  // les appels saccadés viennent du réseau, et de quel côté.
  call_finished: {
    video: boolean;
    status: string;
    seconds: number;
    network?: string;
    worst_quality?: number;
    weak_seconds?: number;
    max_loss_pct?: number;
    avg_rtt_ms?: number;
    audio_frozen_pct?: number;
    video_frozen_pct?: number;
  };
  event_scanned: { outcome: ScanOutcome; price?: number; currency?: string };
  event_payment_started: { price: number; currency: string };
  event_payment_finished: { outcome: EventPaymentOutcome; price: number; currency: string };
  verification_submitted: Record<string, never>;
  match_unmatched: Record<string, never>;
  user_blocked: Record<string, never>;
  user_reported: { reason: string; from_chat: boolean };
  app_feedback_sent: { topic: string };
  account_deleted: Record<string, never>;
}

export type AnalyticsEvent = keyof AnalyticsEvents;

export function track<E extends AnalyticsEvent>(
  event: E,
  ...props: AnalyticsEvents[E] extends Record<string, never> ? [] : [AnalyticsEvents[E]]
): void {
  if (!client) return;
  try {
    client.capture(event, props[0] as Record<string, string | number | boolean> | undefined);
  } catch {
    // La mesure ne doit jamais casser un parcours.
  }
}

// ---------- Écrans ----------

// « /(tabs)/profile/wallet » → « /profile/wallet » ; les groupes de routes
// n'apportent rien à la lecture. Les segments dynamiques restent sous leur
// nom de modèle (« [matchId] »), sans la valeur.
export function trackScreen(segments: readonly string[]): void {
  if (!client) return;
  const name = '/' + segments.filter((s) => !(s.startsWith('(') && s.endsWith(')'))).join('/');
  client.screen(name).catch(() => {});
}

// ---------- Identité ----------

export interface AnalyticsPerson {
  userId: string;
  gender: string | null;
  birthDate: string | null;
  cityId: number | null;
  country: string | null;
  isVerified: boolean;
}

function ageBracket(birthDate: string | null): string | null {
  if (!birthDate) return null;
  const born = new Date(birthDate);
  if (Number.isNaN(born.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - born.getFullYear();
  const m = now.getMonth() - born.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < born.getDate())) age--;
  if (age < 18) return null;
  if (age <= 24) return '18-24';
  if (age <= 29) return '25-29';
  if (age <= 34) return '30-34';
  if (age <= 44) return '35-44';
  return '45+';
}

let lastIdentity: string | null = null;

export function identifyUser(person: AnalyticsPerson): void {
  if (!client) return;
  const props = {
    gender: person.gender,
    age_bracket: ageBracket(person.birthDate),
    city_id: person.cityId,
    country: person.country,
    is_verified: person.isVerified,
  };
  // Le profil est relu souvent (retour au premier plan, rafraîchissements) :
  // on n'envoie l'identification que si quelque chose a changé.
  const signature = JSON.stringify([person.userId, props]);
  if (signature === lastIdentity) return;
  lastIdentity = signature;
  try {
    client.identify(person.userId, { $set: props });
  } catch {
    // sans effet
  }
}

// Déconnexion ou suppression du compte : le téléphone redevient anonyme, le
// compte suivant ne récupère pas l'identité du précédent.
export function resetAnalytics(): void {
  if (!client) return;
  lastIdentity = null;
  try {
    client.reset();
  } catch {
    // sans effet
  }
}

// ---------- Choix du membre (Profil → Confidentialité) ----------
//
// « Statistiques d'utilisation » : un interrupteur, allumé par défaut. Éteint,
// le SDK n'envoie plus rien (écrans, événements, plantages). Le choix est
// enregistré par PostHog sur le téléphone et survit au redémarrage de l'app ;
// il vaut pour ce téléphone, pas pour le compte. Les mesures déjà envoyées
// restent dans PostHog : leur effacement se demande au support.

export function isAnalyticsAvailable(): boolean {
  return client !== null;
}

export async function getAnalyticsEnabled(): Promise<boolean> {
  if (!client) return false;
  try {
    await client.ready();
    return !client.optedOut;
  } catch {
    return true;
  }
}

export async function setAnalyticsEnabled(enabled: boolean): Promise<void> {
  if (!client) return;
  if (enabled) {
    await client.optIn();
  } else {
    // Envoyer le refus lui-même n'aurait aucun sens : on coupe, sans trace.
    await client.optOut();
  }
}
