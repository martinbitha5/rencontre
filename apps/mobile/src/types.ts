export type Gender = 'homme' | 'femme';

// Pays servis par l'app (colonne cities.country, migration 071).
export type CountryCode = 'CD' | 'CG';

// Zone du fil Rencontres : ma ville, tout mon pays, ou les deux Congo.
export type SearchScope = 'city' | 'country' | 'both';

export interface City {
  id: number;
  name: string;
  province: string;
  country: CountryCode;
}

// Champs de profil détaillés, partagés entre mon profil et les profils du feed.
export interface ProfileDetails {
  height_cm: number | null;
  job_title: string | null;
  education: string | null;
  relationship_goal: string | null;
  has_children: string | null;
  wants_children: string | null;
  smoking: string | null;
  drinking: string | null;
  religion: string | null;
  commune: string | null;
  languages: string[];
  interests: string[];
}

export interface Profile extends ProfileDetails {
  user_id: string;
  display_name: string | null;
  birth_date: string | null;
  gender: Gender | null;
  looking_for: Gender | null;
  city_id: number | null;
  bio: string | null;
  age_min: number;
  age_max: number;
  is_onboarded: boolean;
  incognito: boolean;
  // État du compte (migration 120). Absent sur un profil lu avant elle : actif.
  account_status?: 'active' | 'paused' | 'deleting';
  // Date d'effacement définitif, quand la suppression a été demandée.
  purge_at?: string | null;
  last_active_at: string;
  // Date d'inscription. Absente d'un profil mis en cache avant son ajout.
  created_at?: string | null;
  // Badge posé par l'équipe après vérification du selfie (migration 024).
  is_verified: boolean;
  // Filtres de recherche avancés (migration 017). null = pas de préférence.
  search_whole_country: boolean;
  // Zone du fil Rencontres dans mon pays (migration 083) : ma ville ou tout
  // le pays. Absent sur un profil lu avant la migration.
  search_scope?: SearchScope;
  // L'autre Congo (migration 084) : activé ou non, et la ville choisie
  // là-bas (null = toutes ses villes).
  other_congo_enabled?: boolean;
  other_congo_city_id?: number | null;
  // Ville où chercher dans Rencontres (migration 093). null = ma ville.
  search_city_id?: number | null;
  filter_goals: string[] | null;
  filter_religions: string[] | null;
  // Langues recherchées (migration 101). null = toutes. Absent sur un profil
  // lu avant la migration.
  filter_languages?: string[] | null;
  filter_has_children: 'oui' | 'non' | null;
  filter_smoking: 'oui' | 'non' | null;
  filter_online_only: boolean;
  filter_dm_strict: boolean;
  // Montrer aux autres mon statut en ligne (migration 066). Vrai par défaut.
  show_online?: boolean;
  // Ne montrer que les profils au badge bleu (migration 046). Gratuit.
  filter_verified_only: boolean;
}

export interface PhotoRef {
  id: string;
  path: string;
}

export interface FeedProfile extends ProfileDetails {
  user_id: string;
  // Pays du profil (migration 083) : la carte le précise quand il diffère
  // du mien, avec la zone « les deux Congo ».
  country?: CountryCode;
  display_name: string;
  birth_date: string;
  gender: Gender;
  city_name: string;
  bio: string;
  photos: PhotoRef[];
  last_active_at: string;
  is_verified: boolean;
  // Date d'inscription, ajoutée par l'app après le fil (voir withJoinDates).
  created_at?: string | null;
}

// Nouveau membre : inscrit depuis moins de 7 jours. La pastille « Vient de
// s'inscrire » ne s'affiche que pendant cette semaine, puis disparaît seule.
export const NEW_MEMBER_DAYS = 7;
export function isNewMember(createdAt: string | null | undefined): boolean {
  if (!createdAt) return false;
  return Date.now() - new Date(createdAt).getTime() < NEW_MEMBER_DAYS * 86400000;
}

// Statut de ma demande de vérification (RPC get_my_verification).
export interface VerificationState {
  is_verified: boolean;
  has_photo: boolean;
  status: 'pending' | 'approved' | 'rejected' | null;
  gesture: string | null;
  created_at: string | null;
  reviewed_at: string | null;
  reject_reason: string | null;
}

// Profil affichable dans la vue détaillée : identique au feed, mais la ville
// peut manquer (get_likers / get_passed_profiles font un left join sur cities).
export type ViewableProfile = Omit<FeedProfile, 'city_name'> & {
  city_name: string | null;
};

export interface Liker extends ViewableProfile {
  liked_at: string;
}

export interface PassedProfile extends ViewableProfile {
  swiped_at: string;
}

export interface FavoriteProfile extends ViewableProfile {
  favorited_at: string;
}

// Quelqu'un qui a ouvert mon profil dans les dernières 24 h.
export interface ProfileView extends ViewableProfile {
  viewed_at: string;
}

export type FavoriteResult = { status: 'ok' } | { status: 'limit_reached' };

// `limit` : le quota appliqué par le serveur, renvoyé avec le refus pour que le
// message affiché ne puisse pas contredire la règle réellement en vigueur.
export type SwipeResult =
  | { status: 'ok' }
  // kind 'like_back' : limite des likes EN RETOUR atteinte (migration 115).
  | { status: 'limit_reached'; limit: number; kind?: 'like_back' }
  | { status: 'match'; match_id: string }
  // Profil déjà liké : rien n'est refait côté serveur, aucun like décompté.
  | { status: 'already_liked'; match_id: string | null };

// ---------- Économie de coins ----------

export interface Wallet {
  // Solde total. expiring_balance en est la part périssable (pack DIAMOND),
  // dépensée en premier et perdue à expiring_at.
  balance: number;
  expiring_balance: number;
  expiring_at: string | null;
  free_dms_used: number;
  free_dm_quota: number;
  like_back_cost: number;
  dm_cost: number;
  // Liker un profil recalé depuis l'historique (migration 106). 0 en mode
  // gratuit ; absent tant que 106 n'est pas en base.
  rewind_cost?: number;
  incognito_cost: number;
  // Échéance de l'abonnement Incognito, null si aucun.
  incognito_until: string | null;
  filter_online_cost: number;
  filter_goals_cost: number;
  filter_dm_cost: number;
  // Quota de likes du jour (migration 102) : 25 pour un compte non vérifié,
  // 200 pour un compte vérifié. likes_unlimited ne vaut vrai que si la limite
  // est coupée côté serveur ; daily_like_limit et likes_left sont alors null.
  likes_unlimited: boolean;
  daily_like_limit: number | null;
  likes_left: number | null;
  // Limite d'un compte vérifié, pour dire à un non vérifié ce qu'il gagnerait.
  // Absente avant la migration 102, null si les vérifiés n'ont pas de limite.
  verified_daily_like_limit?: number | null;
  // Likes EN RETOUR du jour (migration 115) : 5 pour un compte non vérifié,
  // 10 pour un compte vérifié. Absents avant la migration 115.
  like_backs_unlimited?: boolean;
  daily_like_back_limit?: number | null;
  like_backs_left?: number | null;
  verified_daily_like_back_limit?: number | null;
}

export type SetIncognitoResult =
  | { status: 'ok'; incognito: boolean; incognito_until: string | null }
  | { status: 'subscription_required' };

// Récompenses en pièces. 'referral' n'est jamais réclamable à la main :
// le serveur la crédite quand un filleul fait vérifier son compte.
export type RewardKind = 'referral' | 'share_app' | 'verify_account';

export interface Reward {
  kind: RewardKind;
  amount: number;
  claimed: boolean;
}

export interface RewardsState {
  balance: number;
  referral_code: string;
  has_sponsor: boolean;
  is_verified: boolean;
  referrals_paid: number;
  // Bonus crédité au FILLEUL à la vérification de son compte (migration 048).
  referred_bonus: number;
  rewards: Reward[];
}

export type ClaimRewardResult =
  | { status: 'granted'; amount: number; balance: number }
  | { status: 'already_claimed' }
  | { status: 'not_eligible' }
  | { status: 'unavailable' };

export type RedeemReferralResult = {
  status: 'ok' | 'already_referred' | 'unknown_code' | 'self_referral' | 'too_late';
};

export type SearchFiltersResult =
  | { status: 'ok'; charged: number; balance: number }
  | { status: 'insufficient_coins'; cost: number; balance: number };

export interface CoinTransaction {
  id: number;
  user_id: string;
  amount: number;
  kind:
    | 'welcome'
    | 'recharge'
    | 'like_back'
    | 'dm'
    | 'event'
    | 'admin'
    | 'filter'
    | 'filter_online'
    | 'filter_goals'
    | 'filter_dm'
    | 'reward'
    | 'expire'
    | 'rewind';
  ref_user_id: string | null;
  created_at: string;
}

export type LikeBackResult =
  | { status: 'match'; match_id: string; balance?: number }
  | { status: 'insufficient_coins'; cost: number; balance: number };

export type DirectMessageResult =
  | {
      status: 'sent';
      match_id: string;
      balance: number;
      free_dms_left: number;
      charged: boolean;
      // true : la conversation existait déjà (match actif), le message est
      // parti dedans au lieu de créer une invitation DM en attente.
      already_matched?: boolean;
    }
  | { status: 'insufficient_coins'; cost: number; balance: number }
  // Un DM initial est déjà parti vers cette personne et attend sa réponse. Le
  // droit acheté est consommé : le serveur refuse le second message au lieu de
  // l'offrir (migration 050). Rien n'est débité, rien n'est inséré.
  | { status: 'already_sent'; match_id: string; balance: number };

export type HistoryLikeResult =
  | { status: 'ok' }
  | { status: 'limit_reached'; limit: number; kind?: 'like_back' }
  | { status: 'insufficient_coins'; cost: number; balance: number }
  | { status: 'match'; match_id: string };

export interface MatchSummary {
  match_id: string;
  // Badge bleu de l'autre personne, posé sur son avatar (migration 047).
  is_verified: boolean;
  // Mon dernier message envoyé dans ce match a-t-il été lu ? null si je n'ai
  // encore rien envoyé. Alimente « Message reçu / lu » des DMs envoyés.
  sent_read: boolean | null;
  other_user_id: string;
  display_name: string;
  photo_path: string | null;
  last_message: string | null;
  last_message_at: string | null;
  last_sender_id: string | null;
  unread_count: number;
  matched_at: string;
  status: 'pending' | 'active';
  initiated_by: string | null;
  is_archived: boolean;
}

export interface Message {
  id: number;
  match_id: string;
  sender_id: string;
  content: string;
  // 'call' : trace d'un appel, écrite par le serveur seul (migration 110).
  // media_path vaut alors call/<id>/<audio|video>/<statut>/<secondes>.
  kind: 'text' | 'audio' | 'image' | 'video' | 'call';
  media_path: string | null;
  created_at: string;
  read_at: string | null;
  // Message cité par cette réponse (migration 087), null sinon.
  reply_to_id?: number | null;
  // Texte modifié par son auteur, et quand (migration 091).
  edited_at?: string | null;
  // Supprimé par son auteur : la ligne reste comme trace, contenu vidé.
  deleted_at?: string | null;
  // Vrai uniquement côté client, le temps que le serveur confirme l'envoi :
  // la bulle apparaît sous le doigt avec une petite horloge, puis la ligne
  // serveur la remplace. Jamais présent sur une ligne venue de la base.
  pending?: boolean;
}

// ---------- Soirées ----------

export interface EventSummary {
  event_id: string;
  name: string;
  ends_at: string | null;
  joined_at: string;
}

// Verdict de scan_event(). L'entrée se paie en francs sur le portail web, pas
// en pièces : la fonction ne débite rien, elle valide le QR et annonce le prix.
//   invalid          : aucune soirée ouverte derrière ce code
//   ok               : accès acquis (déjà sur la liste, ou entrée libre)
//   payment_required : il reste à payer, prix fixé au backoffice
// Devise du prix d'entrée : CDF (RDC) ou XAF (Congo-Brazzaville). price_cdf
// porte le montant dans cette devise malgré son nom (migration 075).
export type EventCurrency = 'CDF' | 'XAF';

// Pastilles des onglets (migration 080). messages pour Discussions ;
// requests, likes et views pour Activité.
export interface Badges {
  messages: number;
  requests: number;
  likes: number;
  views: number;
}

export type ScanEventResult =
  | { status: 'invalid' }
  | {
      status: 'ok';
      already: boolean;
      event_id: string;
      name: string;
      price_cdf: number;
      currency?: EventCurrency;
    }
  | {
      status: 'payment_required';
      event_id: string;
      name: string;
      price_cdf: number;
      currency?: EventCurrency;
      // Ville de la soirée (migration 076), absente pour une ancienne soirée.
      city?: string | null;
    };

export interface Reaction {
  message_id: number;
  match_id: string;
  user_id: string;
  emoji: string;
  created_at: string;
}

export interface MyPhoto {
  id: string;
  user_id: string;
  storage_path: string;
  position: number;
}

export function timeAgo(iso: string | null): string {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "à l'instant";
  if (mins < 60) return `il y a ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `il y a ${hours} h`;
  const days = Math.floor(hours / 24);
  return `il y a ${days} j`;
}

// Statut de présence à partir de last_active_at.
export function activeLabel(iso: string | null): string | null {
  if (!iso) return null;
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 15) return 'En ligne';
  if (mins < 60) return `En ligne il y a ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `En ligne il y a ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days <= 7) return `En ligne il y a ${days} j`;
  return null;
}

// Statut court des cartes du deck : « En ligne » dans les 15 dernières
// minutes, « Récemment » dans les 24 dernières heures, rien au-delà (un profil
// absent depuis plusieurs jours ne doit pas paraître actif).
export function presenceOf(iso: string | null | undefined): 'En ligne' | 'Récemment' | null {
  if (!iso) return null;
  const mins = (Date.now() - new Date(iso).getTime()) / 60000;
  if (mins < 15) return 'En ligne';
  if (mins < 24 * 60) return 'Récemment';
  return null;
}

export function ageFromBirthDate(birthDate: string): number {
  const birth = new Date(birthDate);
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const m = now.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age--;
  return age;
}
