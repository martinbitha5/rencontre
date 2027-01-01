import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';

import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Keyboard,
  Linking,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { KeyboardAvoidingView } from '@/components/keyboard';
import Animated, { Easing, FadeInLeft, FadeInRight } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  deletePhoto,
  getCities,
  getMyPhotos,
  redeemReferralCode,
  updateMyProfile,
  uploadPhoto,
} from '@/services/api';
import { HeightSlider } from './OnboardingKit';
import {
  ChoiceGrid,
  ChoiceRow,
  FlameButton,
  FocusLine,
  InterestPill,
  OnboardingHeader,
  PersonTile,
} from './OnboardingParts';
import { OnboardingWelcome } from './OnboardingWelcome';
import { useAuth } from '@/providers/auth';
import { CITY_CATALOG } from '@/utils/cityCatalog';
import { detectCity, type DetectedPlace } from '@/utils/cityGeo';
import { COUNTRIES, COUNTRY_CODES } from '@/utils/countries';
import { haptic } from '@/utils/haptics';
import { pickPhotoMessage, pickProfilePhoto, type PhotoSource } from '@/services/photoPicker';
import { PhotoSourceSheet } from '@/components/PhotoSourceSheet';
import {
  AGE_MAX,
  AGE_MIN,
  EDUCATION_OPTIONS,
  FREQUENCY_OPTIONS,
  GOAL_OPTIONS,
  goalHint,
  goalIcon,
  HAS_CHILDREN_OPTIONS,
  INTEREST_GROUPS,
  interestIcon,
  languageOptionsFor,
  religionOptionsFor,
  WANTS_CHILDREN_OPTIONS,
} from '@/profileOptions';
import { colors, keyboardAppearance, onLight, spacing } from '@/theme';
import type { City, CountryCode, Gender, MyPhoto } from '@/types';
import { PHOTO_GAP, styles } from './Onboarding.styles';
import { onIntroDone } from '@/utils/introState';
import type { InputHandle } from '@/utils/useFocusWhenShown';
import { Photo } from '@/components/Photo';
import { CityAutocomplete } from '@/components/CityAutocomplete';
import { track } from '@/services/analytics';
import {
  clearOnboardingDraft,
  loadOnboardingDraft,
  saveOnboardingDraft,
  type OnboardingDraft,
} from '@/utils/onboardingDraft';

// Ce qu'on dit quand la position ne permet pas (encore) de choisir sa ville.
function placeMessage(place: DetectedPlace, chosen: CountryCode | null): string | null {
  switch (place.status) {
    case 'ok':
    case 'unlocated':
      return null;
    case 'denied':
      return 'Pour te présenter des personnes près de chez toi, Zola doit savoir dans quelle ville tu es. Autorise la localisation pour continuer.';
    case 'blocked':
      return 'La localisation est coupée pour Zola. Active-la dans les réglages de ton téléphone, puis reviens ici.';
    case 'unavailable':
      return 'Active la localisation de ton téléphone pour confirmer ta ville.';
    case 'wrong_country':
      return `Tu sembles être ${
        place.country ? COUNTRIES[place.country].where : 'dans un autre pays'
      } et non ${chosen ? COUNTRIES[chosen].where : 'dans ce pays'}. Choisis le pays où tu vis.`;
    case 'outside':
      return 'Zola est disponible en RDC et au Congo-Brazzaville. Tu sembles être en dehors de ces deux pays pour le moment.';
  }
}

// Une question par écran. D'abord ce qui est indispensable pour exister dans
// le deck (jusqu'aux photos), ensuite ce qui remplit la fiche « Plus d'infos ».
// Les étapes de la seconde moitié se passent d'un geste (« Ignorer ») :
// personne ne doit être bloqué, mais un profil vide n'intéresse personne.
const STEPS = [
  'name',
  'birthdate',
  'gender',
  'lookingFor',
  'goal',
  'country',
  'city',
  'photos',
  'height',
  'job',
  'education',
  // Tabac et alcool sur un même écran : deux questions courtes.
  'habits',
  'wantsChildren',
  'hasChildren',
  'religion',
  'languages',
  'interests',
  'bio',
  // Dernière étape, facultative : le code d'un ami qui nous a invités. Qui
  // la passe peut encore saisir le code plus tard (Paramètres > Parrainage).
  'referral',
] as const;
type Step = (typeof STEPS)[number];

// Étapes que l'on peut sauter. Les centres d'intérêt n'en font PAS partie :
// ce sont eux qui lancent les conversations.
const OPTIONAL_STEPS: Step[] = [
  'height',
  'job',
  'education',
  'habits',
  'wantsChildren',
  'hasChildren',
  'religion',
  'languages',
  'bio',
  'referral',
];

// Nombre minimum de centres d'intérêt à choisir pour continuer.
const MIN_INTERESTS = 5;
// Plafond posé par la base (profiles_interests_check) et par l'écran
// Modifier le profil. Sans lui, l'inscription laissait en cocher plus, et
// l'enregistrement final était refusé au dernier écran.
const MAX_INTERESTS = 10;

// Chaque étape a son titre et sa ligne d'explication.
const STEP_META: Record<
  Step,
  {
    title: string;
    subtitle: string;
    // Petite étiquette au-dessus du titre : dit de qui parle la question
    // (toi, ou les personnes que tu veux rencontrer).
    eyebrow?: string;
  }
> = {
  name: {
    title: "Comment tu t'appelles ?",
    subtitle: "C'est le prénom que les autres verront sur ton profil.",
  },
  birthdate: {
    title: 'Quelle est ta date de naissance ?',
    subtitle: 'On affiche seulement ton âge, jamais la date.',
  },
  // Genre et profils à voir étaient confondus (18/12/2026) : deux écrans qui
  // se ressemblaient, « Quel genre… » puis « Quels profils… ». Chacun dit
  // maintenant de qui il parle : TOI, puis TES RENCONTRES, avec un récap.
  gender: {
    eyebrow: 'À propos de toi',
    title: 'Tu es…',
    subtitle: 'C’est ce qui s’affichera sur ton profil.',
  },
  lookingFor: {
    eyebrow: 'Tes rencontres',
    title: 'Qui veux-tu rencontrer ?',
    subtitle: 'Ce sont ces personnes qui apparaîtront dans Rencontres.',
  },
  goal: {
    title: 'Quel type de relation cherches-tu ?',
    subtitle: 'Sois honnête, ça aide à croiser des personnes du même avis. Tu pourras changer à tout moment.',
  },
  country: {
    title: 'Dans quel pays vis-tu ?',
    subtitle: 'Zola est ouvert en RDC et au Congo-Brazzaville. Tu rencontres les personnes de ton pays.',
  },
  city: {
    title: 'Où vis-tu ?',
    subtitle: 'On te montre les personnes près de chez toi. Ta position exacte reste privée.',
  },
  photos: {
    title: 'Choisis tes photos',
    subtitle: 'Ajoute au moins trois photos. Ce sont elles qu’on regarde en premier.',
  },
  height: {
    title: 'Combien mesures-tu ?',
    subtitle: 'Affiché sur ta fiche, sous tes photos.',
  },
  job: {
    title: 'Que fais-tu dans la vie ?',
    subtitle: 'Ton métier, ou ce qui occupe tes journées.',
  },
  education: {
    title: "Quel est ton niveau d'études ?",
    subtitle: 'Une info de plus pour faire connaissance.',
  },
  habits: {
    title: 'Tes habitudes',
    subtitle: 'Une réponse claire évite bien des malentendus.',
  },
  wantsChildren: {
    title: 'Veux-tu des enfants ?',
    subtitle: 'Un sujet qui compte pour beaucoup de monde.',
  },
  hasChildren: {
    title: 'As-tu déjà des enfants ?',
    subtitle: 'Affiché sur ta fiche, si tu le souhaites.',
  },
  religion: {
    title: 'As-tu une religion ?',
    subtitle: 'Pour croiser des personnes qui partagent tes valeurs.',
  },
  languages: {
    title: 'Quelles langues\nparles-tu ?',
    subtitle: 'Choisis-en autant que tu veux.',
  },
  interests: {
    title: 'Qu’est-ce que tu aimes ?',
    subtitle: `Choisis-en de ${MIN_INTERESTS} à ${MAX_INTERESTS}. Ce sont souvent eux qui lancent la conversation.`,
  },
  bio: {
    title: 'Ce qui te rend unique',
    subtitle: 'Quelques mots sur toi, qui donnent envie de répondre.',
  },
  referral: {
    title: 'Un ami t’a invité ?',
    subtitle:
      'Entre son code de parrainage. Pas de code ? Laisse vide, tu pourras l’ajouter plus tard dans les paramètres.',
  },
};


// Libellés des réponses fermées, à la première personne comme sur la fiche.
const WANTS_CHILDREN_LABELS: Record<string, string> = {
  oui: "J'aimerais en avoir un jour",
  non: "Je ne veux pas d'enfants",
  peut_etre: 'Je ne sais pas encore',
};
const HAS_CHILDREN_LABELS: Record<string, string> = {
  oui: "Oui, j'ai des enfants",
  non: "Non, je n'en ai pas",
};

// Une icône par réponse : on les distingue avant de les lire.
type IconName = keyof typeof Ionicons.glyphMap;
const EDUCATION_ICONS: Record<string, IconName> = {
  secondaire: 'book-outline',
  universitaire: 'library-outline',
  licence: 'school-outline',
  master: 'ribbon-outline',
  doctorat: 'trophy-outline',
  autre: 'ellipsis-horizontal',
};
const WANTS_CHILDREN_ICONS: Record<string, IconName> = {
  oui: 'heart-outline',
  non: 'close-circle-outline',
  peut_etre: 'help-circle-outline',
};
const HAS_CHILDREN_ICONS: Record<string, IconName> = {
  oui: 'people-outline',
  non: 'person-outline',
};

const BIO_MAX = 500;
const MAX_PHOTOS = 6;
// Au moins trois photos pour finir l'inscription (20/12/2026) : un profil
// à une seule photo inspire peu confiance et reçoit peu de likes, et la
// carte de Rencontres montre une facette du profil par photo.
const MIN_PHOTOS = 3;
const MIN_AGE = AGE_MIN;
const MAX_AGE = AGE_MAX;
const HEIGHT_MIN = 100;
const HEIGHT_MAX = 250;

// Les trois cases de la date de naissance.
const DATE_FIELDS = [
  { key: 'day', label: 'Jour', placeholder: 'JJ', max: 2 },
  { key: 'month', label: 'Mois', placeholder: 'MM', max: 2 },
  { key: 'year', label: 'Année', placeholder: 'AAAA', max: 4 },
] as const;

function profileSaveError(e: unknown): string {
  const err = e as { message?: string } | null;
  const msg = err?.message ?? '';
  if (/relationship_goal/.test(msg)) {
    return "Cette intention n'est pas acceptée par le serveur. Choisis-en une autre.";
  }
  if (/birth_date/.test(msg)) return 'Zola est réservé aux 18 ans et plus.';
  if (/display_name/.test(msg)) return 'Ce prénom ne convient pas (1 à 50 caractères).';
  if (/city_id|cities/.test(msg)) return 'Cette ville est introuvable. Tape son nom et choisis-la dans les suggestions.';
  if (/bio/.test(msg)) return 'Ta bio dépasse 500 caractères.';
  if (/interests/.test(msg)) {
    return `Garde ${MAX_INTERESTS} centres d'intérêt au maximum. Reviens à l'étape des centres d'intérêt pour en retirer.`;
  }
  if (/network|fetch|timeout/i.test(msg)) {
    return 'Connexion perdue. Vérifie ton réseau et réessaie.';
  }
  return msg ? `Enregistrement refusé : ${msg}` : "Impossible d'enregistrer le profil. Réessaie.";
}

export default function Onboarding() {
  const { refreshProfile, signOut, session } = useAuth();
  const userId = session?.user.id ?? null;
  const [stepIndex, setStepIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  // Prénom : le clavier s'ouvre une fois l'écran posé et l'intro terminée,
  // pas au montage (sur Android, il sortait puis se refermait).
  const nameRef = useRef<InputHandle>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // 'form' : le parcours. 'done' : profil enregistré, place à la célébration.
  // La bascule vers l'app ne part que du bouton « Découvrir » de la page de
  // bienvenue : c'est refreshProfile qui fait naviguer la garde de _layout.
  const [phase, setPhase] = useState<'form' | 'done'>('form');

  const [name, setName] = useState('');
  // Date de naissance saisie en trois cases (jour, mois, année), au clavier
  // numérique. Le passage d'une case à la suivante est automatique.
  const [bDay, setBDay] = useState('');
  const [bMonth, setBMonth] = useState('');
  const [bYear, setBYear] = useState('');
  const monthRef = useRef<ComponentRef<typeof TextInput>>(null);
  const yearRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [gender, setGender] = useState<Gender | null>(null);
  const [lookingFor, setLookingFor] = useState<Gender | null>(null);
  const [goal, setGoal] = useState<string | null>(null);
  // Le pays d'abord : il décide des seules villes chargées et proposées.
  const [country, setCountry] = useState<CountryCode | null>(null);
  // Liste déroulante des pays, ouverte ou fermée.
  const [countryOpen, setCountryOpen] = useState(false);
  // Villes du pays : celles embarquées dans l'app tout de suite, puis celles
  // de la base dès qu'elles arrivent.
  const [dbCities, setDbCities] = useState<{ country: CountryCode; list: City[] } | null>(null);
  const cities = useMemo<City[]>(() => {
    if (!country) return [];
    return dbCities?.country === country ? dbCities.list : CITY_CATALOG[country];
  }, [country, dbCities]);
  // Une ville de l'autre Congo reste trouvable : la choisir change de pays.
  const otherCities = useMemo<City[]>(
    () => COUNTRY_CODES.filter((c) => c !== country).flatMap((c) => CITY_CATALOG[c]),
    [country],
  );
  const [cityId, setCityId] = useState<number | null>(null);
  // Vérification de position, obligatoire pour passer l'étape de la ville.
  // null tant qu'elle n'a pas répondu.
  const [place, setPlace] = useState<DetectedPlace | null>(null);
  // « Continuer » touché avant la réponse de la position : le bouton patiente.
  const [checkingCity, setCheckingCity] = useState(false);
  const [photos, setPhotos] = useState<MyPhoto[]>([]);
  const [uploading, setUploading] = useState(false);
  const [bio, setBio] = useState('');
  const [referralCode, setReferralCode] = useState('');
  // Champs de la fiche détaillée : ils remplissent la section « Plus d'infos »
  // que voyaient vide les nouveaux inscrits.
  const [height, setHeight] = useState('');
  const [job, setJob] = useState('');
  const [education, setEducation] = useState<string | null>(null);
  const [smoking, setSmoking] = useState<string | null>(null);
  const [drinking, setDrinking] = useState<string | null>(null);
  const [hasChildren, setHasChildren] = useState<string | null>(null);
  const [wantsChildren, setWantsChildren] = useState<string | null>(null);
  const [religion, setReligion] = useState<string | null>(null);
  const [languages, setLanguages] = useState<string[]>([]);
  const [interests, setInterests] = useState<string[]>([]);
  const detectionStarted = useRef(false);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  const step: Step = STEPS[stepIndex];

  useEffect(() => {
    if (step !== 'name') return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = onIntroDone(() => {
      timer = setTimeout(() => nameRef.current?.focus(), 450);
    });
    return () => {
      stop();
      if (timer) clearTimeout(timer);
    };
  }, [step]);
  const meta = STEP_META[step];

  // Reprise de l'inscription (21/12/2026) : le brouillon gardé sur le
  // téléphone remet les réponses et l'étape atteinte. On ne reprend jamais
  // au-delà de la première étape obligatoire restée incomplète (photos
  // supprimées entre-temps, brouillon d'une version plus ancienne…).
  // Tant que le brouillon n'est pas relu, rien n'est réécrit par-dessus.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    let alive = true;
    (async () => {
      const [draft, mine] = await Promise.all([
        userId ? loadOnboardingDraft(userId) : Promise.resolve(null),
        getMyPhotos().catch(() => null),
      ]);
      if (!alive) return;
      if (mine) setPhotos(mine);
      if (draft) {
        setName(draft.name);
        setBDay(draft.bDay);
        setBMonth(draft.bMonth);
        setBYear(draft.bYear);
        setGender(draft.gender as Gender | null);
        setLookingFor(draft.lookingFor as Gender | null);
        setGoal(draft.goal);
        const savedCountry =
          draft.country && (COUNTRY_CODES as readonly string[]).includes(draft.country)
            ? (draft.country as CountryCode)
            : null;
        setCountry(savedCountry);
        setCityId(savedCountry ? draft.cityId : null);
        setBio(draft.bio);
        setReferralCode(draft.referralCode);
        setHeight(draft.height);
        setJob(draft.job);
        setEducation(draft.education);
        setSmoking(draft.smoking);
        setDrinking(draft.drinking);
        setHasChildren(draft.hasChildren);
        setWantsChildren(draft.wantsChildren);
        setReligion(draft.religion);
        setLanguages(draft.languages ?? []);
        setInterests(draft.interests ?? []);
        const required: [Step, boolean][] = [
          ['name', draft.name.trim().length >= 2],
          ['birthdate', !!draft.bDay && !!draft.bMonth && draft.bYear.length === 4],
          ['gender', !!draft.gender],
          ['lookingFor', !!draft.lookingFor],
          ['goal', !!draft.goal],
          ['country', !!savedCountry],
          ['city', !!savedCountry && draft.cityId != null],
          ['photos', (mine?.length ?? 0) >= MIN_PHOTOS],
        ];
        const missing = required.find(([, ok]) => !ok)?.[0];
        // Brouillon d'avant le 01/01/2027 : tabac et alcool avaient chacun leur étape.
        const savedStep = ['smoking', 'drinking'].includes(draft.step) ? 'habits' : draft.step;
        const saved = STEPS.indexOf(savedStep as Step);
        const limit = missing ? STEPS.indexOf(missing) : STEPS.length - 1;
        const resume = Math.max(0, Math.min(saved < 0 ? 0 : saved, limit));
        if (resume > 0) {
          setStepIndex(resume);
          track('onboarding_resumed', { step: STEPS[resume] });
        }
      }
      setHydrated(true);
    })();
    return () => {
      alive = false;
    };
  }, [userId]);

  // Chaque réponse est gardée aussitôt (à 400 ms près) avec l'étape en cours.
  useEffect(() => {
    if (!hydrated || !userId || phase !== 'form') return;
    const draft: OnboardingDraft = {
      v: 1,
      step,
      name,
      bDay,
      bMonth,
      bYear,
      gender,
      lookingFor,
      goal,
      country,
      cityId,
      bio,
      referralCode,
      height,
      job,
      education,
      smoking,
      drinking,
      hasChildren,
      wantsChildren,
      religion,
      languages,
      interests,
    };
    const t = setTimeout(() => saveOnboardingDraft(userId, draft), 400);
    return () => clearTimeout(t);
  }, [
    hydrated, userId, phase, step, name, bDay, bMonth, bYear, gender, lookingFor, goal,
    country, cityId, bio, referralCode, height, job, education, smoking, drinking,
    hasChildren, wantsChildren, religion, languages, interests,
  ]);

  // Changer de pays repart de zéro côté ville : nouvelle liste, nouvelle
  // vérification par la position.
  const chooseCountry = (code: CountryCode) => {
    if (code === country) return;
    setCityId(null);
    setPlace(null);
    locateRun.current = null;
    detectionStarted.current = false;
    setCountry(code);
  };

  useEffect(() => {
    if (!country) return;
    let alive = true;
    getCities(country)
      .then((list) => alive && list.length > 0 && setDbCities({ country, list }))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [country]);

  // Vérifie la position, sans rien montrer : la personne tape sa ville
  // pendant ce temps. Une seule lecture à la fois ; qui en demande une autre
  // reçoit la réponse de celle en cours.
  const locateRun = useRef<Promise<DetectedPlace> | null>(null);
  const locate = (quiet = false): Promise<DetectedPlace> => {
    if (locateRun.current) return locateRun.current;
    const run = detectCity(cities, quiet).then((p) => {
      // Pays changé entre-temps : cette réponse ne vaut plus rien.
      if (locateRun.current === run) {
        locateRun.current = null;
        setPlace(p);
      }
      return p;
    });
    locateRun.current = run;
    return run;
  };

  useEffect(() => {
    if (step !== 'city' || !cities.length || detectionStarted.current) return;
    detectionStarted.current = true;
    void locate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, cities]);

  // Localisation coupée ou position introuvable : on relit de soi-même, au
  // retour dans l'app et, si la position tarde seulement, toutes les quelques
  // secondes. Aucun bouton « Réessayer » à toucher.
  useEffect(() => {
    if (step !== 'city' || (place?.status !== 'blocked' && place?.status !== 'unavailable')) return;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void locate(true);
    });
    const timer = place.status === 'unavailable' ? setTimeout(() => void locate(true), 4000) : null;
    return () => {
      sub.remove();
      if (timer) clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, place]);

  // Date valide seulement si les trois cases forment un vrai jour du
  // calendrier (le 31 février est refusé).
  const birthDate = useMemo(() => {
    if (bYear.length !== 4 || !bDay || !bMonth) return null;
    const d = Number(bDay);
    const m = Number(bMonth);
    const y = Number(bYear);
    const date = new Date(y, m - 1, d);
    if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null;
    return date;
  }, [bDay, bMonth, bYear]);


  // La ville où se trouve vraiment le téléphone : la plus proche de la
  // position, dans le pays choisi. Seule celle-là est acceptée. Un téléphone qui
  // n'arrive pas à se situer (unlocated) laisse passer la ville choisie.
  const positionCity = place?.status === 'ok' ? place.allowed[0] : null;
  const chosenCity = cities.find((c) => c.id === cityId) ?? null;
  // En développement (simulateur, émulateur, téléphone de test hors des deux
  // Congo), toute ville du pays passe pour pouvoir tester l'inscription ;
  // jamais dans l'app publiée.
  const devBypass = __DEV__ && !!place && place.status !== 'ok';
  const cityMatches = (p: DetectedPlace, id: number | null): boolean =>
    id != null && (p.status === 'ok' ? p.allowed[0]?.id === id : p.status === 'unlocated' || __DEV__);
  const cityAllowed = !!place && cityMatches(place, cityId);
  // Dernières valeurs, lues après l'attente de la position (voir next).
  const latest = useRef({ step, cityId, country });
  useEffect(() => {
    latest.current = { step, cityId, country };
  }, [step, cityId, country]);

  const age = useMemo(() => {
    if (!birthDate) return null;
    const now = new Date();
    let a = now.getFullYear() - birthDate.getFullYear();
    const mm = now.getMonth() - birthDate.getMonth();
    if (mm < 0 || (mm === 0 && now.getDate() < birthDate.getDate())) a--;
    return a;
  }, [birthDate]);

  const validateStep = (): string | null => {
    switch (step) {
      case 'name':
        return name.trim().length >= 2 ? null : 'Entre ton prénom (2 caractères minimum).';
      case 'birthdate':
        if (!birthDate) return 'Entre une date de naissance valide.';
        if (age !== null && age < MIN_AGE) return 'Zola est réservé aux 18 ans et plus.';
        if (age !== null && age > MAX_AGE) return `Zola est ouvert de ${MIN_AGE} à ${MAX_AGE} ans.`;
        return null;
      case 'gender':
        return gender ? null : 'Choisis ton genre.';
      case 'lookingFor':
        return lookingFor ? null : 'Choisis les profils que tu veux voir.';
      case 'goal':
        return goal ? null : 'Choisis ce que tu recherches.';
      case 'country':
        return country ? null : 'Choisis ton pays.';
      case 'city':
        // Sans position vérifiée, on ne passe pas l'étape, et seule la ville
        // où l'on se trouve vraiment est acceptée. Position pas encore lue :
        // c'est next() qui l'attend.
        if (!chosenCity) return 'Tape le nom de ta ville et choisis-la.';
        if (!place || cityAllowed) return null;
        return positionCity
          ? `Tu sembles être à ${positionCity.name} en ce moment. Choisis cette ville pour continuer.`
          : placeMessage(place, country);
      case 'photos':
        if (photos.length >= MIN_PHOTOS) return null;
        return MIN_PHOTOS - photos.length === 1
          ? 'Encore une photo pour continuer.'
          : `Ajoute encore ${MIN_PHOTOS - photos.length} photos pour continuer.`;
      case 'height': {
        if (height === '') return null;
        const h = Number(height);
        return Number.isFinite(h) && h >= HEIGHT_MIN && h <= HEIGHT_MAX
          ? null
          : 'Indique ta taille en centimètres (100 à 250).';
      }
      case 'interests': {
        if (interests.length > MAX_INTERESTS) {
          return `Garde ${MAX_INTERESTS} centres d'intérêt au maximum.`;
        }
        const left = MIN_INTERESTS - interests.length;
        return left <= 0
          ? null
          : `Choisis encore ${left} centre${left > 1 ? 's' : ''} d'intérêt.`;
      }
      default:
        // Étapes de complétion : rien n'est exigé.
        return null;
    }
  };

  // Étape facultative encore vide : « Continuer » reste gris, et c'est
  // « Ignorer » qui passe. La dernière étape fait exception, elle se termine
  // avec ou sans code.
  const isLast = stepIndex === STEPS.length - 1;
  const answered: Partial<Record<Step, boolean>> = {
    height: height !== '',
    job: job.trim().length > 0,
    education: !!education,
    habits: !!smoking || !!drinking,
    wantsChildren: !!wantsChildren,
    hasChildren: !!hasChildren,
    religion: !!religion,
    languages: languages.length > 0,
    bio: bio.trim().length > 0,
  };
  const canSkip = OPTIONAL_STEPS.includes(step) && !isLast;
  const unanswered = canSkip && !answered[step];

  const goTo = (index: number) => {
    // Le sens du glissement suit le sens de la marche : on avance, la
    // question suivante arrive de la droite ; on revient, de la gauche.
    setDirection(index >= stepIndex ? 1 : -1);
    setStepIndex(index);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  const next = async () => {
    // Ville choisie mais position pas confirmée : on attend sa réponse (durée
    // bornée, voir detectCity), puis on passe tout seul si elle concorde.
    if (step === 'city' && chosenCity && place?.status !== 'ok' && !cityAllowed) {
      if (checkingCity) return;
      setError(null);
      setCheckingCity(true);
      const p = await locate().finally(() => setCheckingCity(false));
      const now = latest.current;
      if (now.step !== 'city' || now.country !== country) return;
      if (!cityMatches(p, now.cityId)) {
        // L'écran dit déjà pourquoi, sous le champ.
        haptic.warning();
        return;
      }
      Keyboard.dismiss();
      haptic.tap();
      goTo(stepIndex + 1);
      return;
    }

    const err =
      validateStep() ??
      (unanswered ? 'Réponds, ou touche « Ignorer » en haut.' : null);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    Keyboard.dismiss();

    if (stepIndex < STEPS.length - 1) {
      haptic.tap();
      goTo(stepIndex + 1);
      return;
    }

    setSaving(true);
    try {
      // Code de parrainage, s'il a été saisi. Il est vérifié côté serveur
      // (redeem_referral_code) : un code inconnu arrête l'envoi ici pour
      // que la personne le corrige ou vide le champ.
      const code = referralCode.trim().toUpperCase();
      if (code) {
        const res = await redeemReferralCode(code);
        if (res.status === 'unknown_code' || res.status === 'self_referral') {
          setError(
            res.status === 'unknown_code'
              ? 'Ce code n’existe pas. Vérifie-le, ou laisse le champ vide.'
              : 'Tu ne peux pas utiliser ton propre code.',
          );
          return;
        }
        if (res.status === 'ok') track('referral_code_redeemed', { source: 'onboarding' });
      }
      await updateMyProfile({
        display_name: name.trim(),
        birth_date: `${birthDate!.getFullYear()}-${String(birthDate!.getMonth() + 1).padStart(2, '0')}-${String(birthDate!.getDate()).padStart(2, '0')}`,
        gender,
        looking_for: lookingFor,
        relationship_goal: goal,
        city_id: cityId,
        bio: bio.trim(),
        // Champs de la fiche détaillée : ce qui est resté vide part en null,
        // la fiche masque d'elle-même les lignes sans valeur.
        height_cm: height === '' ? null : Number(height),
        job_title: job.trim() || null,
        education,
        smoking,
        drinking,
        has_children: hasChildren,
        wants_children: wantsChildren,
        religion,
        languages,
        interests,
        is_onboarded: true,
      });
      track('onboarding_completed', { photos: photos.length, has_bio: bio.trim().length > 0 });
      if (userId) clearOnboardingDraft(userId);
      // Le profil est enregistré : place à la célébration. refreshProfile ne
      // part qu'au « Découvrir » de la page de bienvenue, sinon la garde de
      // navigation nous arracherait l'écran des mains.
      setPhase('done');
    } catch (e) {
      setError(profileSaveError(e));
    } finally {
      setSaving(false);
    }
  };

  const back = () => {
    if (stepIndex > 0) {
      setError(null);
      goTo(stepIndex - 1);
      return;
    }
    // Premier écran : l'inscription reprend ici à chaque ouverture tant
    // qu'elle n'est pas finie. Le retour est la seule sortie, pour changer de
    // compte (mauvaise adresse, compte d'un proche...).
    Alert.alert(
      'Changer de compte ?',
      'Ton inscription est gardée : en te reconnectant avec cette adresse, tu la reprendras là où tu l’as laissée.',
      [
        { text: 'Continuer mon inscription', style: 'cancel' },
        { text: 'Changer de compte', style: 'destructive', onPress: () => signOut() },
      ],
    );
  };

  // Ajout d'une photo : chaque issue a désormais son message, plus aucune
  // sortie muette.
  // Toucher une case vide ouvre d'abord le choix : galerie ou appareil photo.
  const [sourceOpen, setSourceOpen] = useState(false);
  const openPhotoSource = () => {
    if (photos.length >= MAX_PHOTOS || uploading) return;
    setSourceOpen(true);
  };

  const addPhoto = async (source: PhotoSource) => {
    if (photos.length >= MAX_PHOTOS || uploading) return;
    setError(null);
    const picked = await pickProfilePhoto(source);
    if (picked.status !== 'ok') {
      const message = pickPhotoMessage(picked);
      if (message) setError(message);
      return;
    }
    setUploading(true);
    try {
      const uploaded = await uploadPhoto(picked.base64, photos.length, picked.thumbBase64);
      setPhotos((p) => [...p, uploaded]);
      haptic.tap();
    } catch (e) {
      const detail = (e as { message?: string })?.message ?? '';
      setError(
        /size|large|exceed/i.test(detail)
          ? 'Cette photo est trop lourde. Choisis-en une autre.'
          : `Envoi impossible${detail ? ` : ${detail}` : '. Réessaie.'}`,
      );
    } finally {
      setUploading(false);
    }
  };

  const removePhoto = (photo: MyPhoto) => {
    Alert.alert('Retirer cette photo ?', undefined, [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Retirer',
        style: 'destructive',
        onPress: async () => {
          setPhotos((p) => p.filter((x) => x.id !== photo.id));
          await deletePhoto(photo).catch(() => {});
        },
      },
    ]);
  };

  const toggleInterest = (o: string) => {
    if (interests.includes(o)) {
      setError(null);
      setInterests((prev) => prev.filter((x) => x !== o));
      return;
    }
    // Déjà 10 : on n'en ajoute pas, et on dit pourquoi.
    if (interests.length >= MAX_INTERESTS) {
      haptic.warning();
      setError(`${MAX_INTERESTS} au maximum. Retires-en un pour changer.`);
      return;
    }
    setInterests((prev) => [...prev, o]);
  };

  // Ce qui reste à faire se lit sur le bouton lui-même.
  const interestsLeft = MIN_INTERESTS - interests.length;
  const photosLeft = MIN_PHOTOS - photos.length;
  const nextTitle = isLast
    ? 'Terminer'
    : step === 'interests' && interestsLeft > 0
      ? `Encore ${interestsLeft} à choisir`
      : 'Continuer';

  // Cases photo mesurées en points, jamais en pourcentage ni en proportion :
  // sur Android, `width: '31%'` avec `aspectRatio` écrasait les cases et
  // laissait un grand vide dessous.
  const { width: screenW } = useWindowDimensions();
  const cellW = Math.floor((Math.min(screenW, 560) - 2 * spacing.lg - 2 * PHOTO_GAP) / 3);
  const cellH = Math.round(cellW * 1.22);

  const photoCell = (i: number) => {
    const size =
      i === 0
        ? { width: cellW * 2 + PHOTO_GAP, height: cellH * 2 + PHOTO_GAP }
        : { width: cellW, height: cellH };
    const photo = photos[i];
    if (photo) {
      return (
        <View key={photo.id} style={[styles.photoCell, size]}>
          <Photo
            path={photo.storage_path}
            variant={i === 0 ? 'full' : 'thumb'}
            style={styles.photoImg}
            contentFit="cover"
          />
          {i === 0 && (
            <View style={styles.mainTag}>
              <Ionicons name="star" size={11} color={colors.textOnPrimary} />
              <Text style={styles.mainTagText}>Principale</Text>
            </View>
          )}
          <Pressable
            style={styles.photoRemove}
            onPress={() => removePhoto(photo)}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Retirer cette photo"
          >
            <Ionicons name="close" size={16} color={onLight.ink} />
          </Pressable>
        </View>
      );
    }
    // La case à remplir maintenant est en rose. Toutes ouvrent le choix : la
    // photo se range de toute façon à la première place libre.
    const isNext = i === photos.length;
    return (
      <Pressable
        key={`empty-${i}`}
        style={({ pressed }) => [
          styles.photoCell,
          styles.photoEmpty,
          isNext && styles.photoEmptyNext,
          size,
          pressed && { opacity: 0.7 },
        ]}
        onPress={openPhotoSource}
        disabled={uploading}
        accessibilityRole="button"
        accessibilityLabel={i === 0 ? 'Ajouter ta photo principale' : 'Ajouter une photo'}
      >
        {isNext && uploading ? (
          <ActivityIndicator color={colors.primary} />
        ) : i === 0 ? (
          <>
            <View style={[styles.photoPlus, styles.photoPlusMain]}>
              <Ionicons name="camera" size={26} color={colors.textOnPrimary} />
            </View>
            <Text style={styles.photoMainLabel}>Photo principale</Text>
          </>
        ) : (
          <View style={[styles.photoPlus, isNext && styles.photoPlusNext]}>
            <Ionicons
              name="add"
              size={20}
              color={isNext ? colors.textOnPrimary : colors.textMuted}
            />
          </View>
        )}
      </Pressable>
    );
  };

  // ------------------------------------------------------------------
  // Profil enregistré : la page de bienvenue prend tout l'écran.
  // ------------------------------------------------------------------
  if (phase === 'done') {
    return (
      <OnboardingWelcome
        name={name.trim()}
        age={age}
        city={chosenCity?.name}
        goal={GOAL_OPTIONS.find((o) => o.value === goal)?.label}
        photoPath={photos[0]?.storage_path}
        onEnter={refreshProfile}
      />
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.container}
      >
        <OnboardingHeader
          step={stepIndex + 1}
          total={STEPS.length}
          onBack={back}
          onSkip={
            canSkip
              ? () => {
                  setError(null);
                  Keyboard.dismiss();
                  goTo(stepIndex + 1);
                }
              : undefined
          }
        />

        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Animated.View
            key={step}
            entering={(direction === 1 ? FadeInRight : FadeInLeft).duration(260).easing(Easing.out(Easing.cubic))}
          >
            <View style={styles.titleBlock}>
              {!!meta.eyebrow && <Text style={styles.eyebrow}>{meta.eyebrow}</Text>}
              <Text style={styles.title}>
                {/* Espace insécable : jamais un « ? » seul à la ligne. */}
                {meta.title.replace(/ \?$/, '\u00a0?')}
              </Text>
              <Text style={styles.subtitle}>{meta.subtitle}</Text>
            </View>

            <View style={styles.body}>
              {step === 'name' && (
                <View style={styles.nameBlock}>
                  <TextInput
                    keyboardAppearance={keyboardAppearance}
                    style={styles.nameField}
                    placeholder="Ton prénom"
                    placeholderTextColor={colors.textMuted}
                    value={name}
                    onChangeText={setName}
                    maxLength={50}
                    ref={nameRef}
                    autoCapitalize="words"
                    autoCorrect={false}
                    returnKeyType="next"
                    onSubmitEditing={next}
                  />
                  <FocusLine active={name.trim().length >= 2} />
                </View>
              )}

              {step === 'birthdate' && (
                <>
                  <View style={styles.dateRow}>
                    {DATE_FIELDS.map((f) => {
                      const value = f.key === 'day' ? bDay : f.key === 'month' ? bMonth : bYear;
                      const set = f.key === 'day' ? setBDay : f.key === 'month' ? setBMonth : setBYear;
                      const ref = f.key === 'month' ? monthRef : f.key === 'year' ? yearRef : undefined;
                      const nextRef = f.key === 'day' ? monthRef : f.key === 'month' ? yearRef : undefined;
                      return (
                        <View key={f.key} style={[styles.dateCol, f.max === 4 && styles.dateColWide]}>
                          <Text style={styles.dateLabel}>{f.label}</Text>
                          <TextInput
                            ref={ref}
                            keyboardAppearance={keyboardAppearance}
                            style={[styles.dateBox, value.length > 0 && styles.dateBoxOn]}
                            value={value}
                            placeholder={f.placeholder}
                            placeholderTextColor={colors.textMuted}
                            keyboardType="number-pad"
                            maxLength={f.max}
                            autoFocus={f.key === 'day'}
                            onChangeText={(t) => {
                              const digits = t.replace(/[^0-9]/g, '');
                              set(digits);
                              if (digits.length === f.max) nextRef?.current?.focus();
                            }}
                          />
                        </View>
                      );
                    })}
                  </View>
                  {birthDate && age !== null && age >= MIN_AGE && age <= MAX_AGE && (
                    <Text style={styles.ageHint}>Tu as {age} ans. On affichera seulement ton âge.</Text>
                  )}
                </>
              )}

              {step === 'gender' && (
                <View style={styles.tileRow}>
                  <PersonTile
                    icon="man"
                    label="Un homme"
                    selected={gender === 'homme'}
                    onPress={() => setGender('homme')}
                  />
                  <PersonTile
                    icon="woman"
                    label="Une femme"
                    selected={gender === 'femme'}
                    onPress={() => setGender('femme')}
                  />
                </View>
              )}

              {step === 'lookingFor' && (
                <View style={styles.tileRow}>
                  <PersonTile
                    icon="man"
                    label="Des hommes"
                    selected={lookingFor === 'homme'}
                    onPress={() => setLookingFor('homme')}
                  />
                  <PersonTile
                    icon="woman"
                    label="Des femmes"
                    selected={lookingFor === 'femme'}
                    onPress={() => setLookingFor('femme')}
                  />
                </View>
              )}

              {step === 'goal' && (
                <View style={styles.cardStack}>
                  {GOAL_OPTIONS.map((o) => (
                    <ChoiceRow
                      key={o.value}
                      icon={goalIcon(o.value)}
                      label={o.label}
                      hint={goalHint(o.value)}
                      selected={goal === o.value}
                      onPress={() => setGoal(o.value)}
                    />
                  ))}
                </View>
              )}

              {step === 'country' && (
                <>
                  {/* Sélecteur : fermé, il montre le pays choisi ; ouvert, la
                      liste des pays servis apparaît juste dessous. */}
                  <Pressable
                    style={({ pressed }) => [styles.countryField, pressed && { opacity: 0.8 }]}
                    onPress={() => setCountryOpen((o) => !o)}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: countryOpen }}
                    accessibilityLabel={
                      country ? `Pays, ${COUNTRIES[country].name}. Changer` : 'Choisir ton pays'
                    }
                  >
                    {country ? (
                      <Text style={styles.countryFlag}>{COUNTRIES[country].flag}</Text>
                    ) : (
                      <Ionicons name="earth" size={18} color={colors.textMuted} />
                    )}
                    <Text
                      style={[styles.countryValue, !country && { color: colors.textMuted, fontWeight: '400' }]}
                      numberOfLines={2}
                    >
                      {country ? COUNTRIES[country].name : 'Choisis ton pays'}
                    </Text>
                    <Ionicons
                      name={countryOpen ? 'chevron-up' : 'chevron-down'}
                      size={18}
                      color={colors.textMuted}
                    />
                  </Pressable>

                  {countryOpen && (
                    <View style={styles.cardStack}>
                      {COUNTRY_CODES.map((code) => (
                        <ChoiceRow
                          key={code}
                          emoji={COUNTRIES[code].flag}
                          label={COUNTRIES[code].name}
                          selected={country === code}
                          onPress={() => {
                            chooseCountry(code);
                            setCountryOpen(false);
                          }}
                        />
                      ))}
                    </View>
                  )}
                </>
              )}

              {step === 'city' && (
                <>
                  {/* On tape sa ville, les suggestions s'affichent dessous, on
                      touche la bonne. La position vérifie le choix : seule la
                      ville où l'on se trouve vraiment est acceptée. */}
                  <CityAutocomplete
                    cities={cities}
                    otherCities={otherCities}
                    value={chosenCity}
                    onChange={(c) => {
                      if (c?.country) chooseCountry(c.country);
                      setCityId(c ? c.id : null);
                    }}
                    placeholder="Tape le nom de ta ville"
                    valueTone={positionCity && !cityAllowed ? 'warn' : 'ok'}
                    valueHint={
                      !cityAllowed && positionCity
                        ? `Tu sembles être à ${positionCity.name} en ce moment.`
                        : undefined
                    }
                    notFoundText="Cette ville n'est pas encore dans la liste. Choisis la grande ville la plus proche de toi."
                  />

                  {/* La position se vérifie en silence. On ne dit quelque chose
                      que si elle empêche de continuer. */}
                  {!!place && place.status !== 'ok' && place.status !== 'unlocated' && (
                    <>
                      <Text style={styles.note}>{placeMessage(place, country)}</Text>
                      {place.status === 'wrong_country' && place.country ? (
                        <ChoiceRow
                          emoji={COUNTRIES[place.country].flag}
                          label={`Je suis ${COUNTRIES[place.country].where}`}
                          hint="Tes villes seront celles de ce pays."
                          onPress={() => place.country && chooseCountry(place.country)}
                        />
                      ) : place.status === 'blocked' ? (
                        <ChoiceRow
                          icon="settings"
                          label="Ouvrir les réglages"
                          hint="Active la localisation pour Zola, puis reviens ici."
                          onPress={() => Linking.openSettings().catch(() => {})}
                        />
                      ) : place.status === 'denied' ? (
                        <ChoiceRow
                          icon="navigate"
                          label="Autoriser la localisation"
                          onPress={() => void locate()}
                        />
                      ) : null}
                      {devBypass && (
                        <Text style={styles.note}>
                          Mode développement, toutes les villes du pays sont acceptées pour tester.
                        </Text>
                      )}
                    </>
                  )}
                </>
              )}

              {step === 'photos' && (
                <>
                  <View style={styles.photoGrid}>
                    <View style={styles.photoRow}>
                      {photoCell(0)}
                      <View style={styles.photoCol}>{[1, 2].map(photoCell)}</View>
                    </View>
                    <View style={styles.photoRow}>{[3, 4, 5].map(photoCell)}</View>
                  </View>
                  <View style={styles.photoTip}>
                    <Ionicons name="sunny-outline" size={20} color={colors.primary} />
                    <Text style={styles.photoTipText}>
                      Visage bien visible, lumière du jour, sans lunettes noires.
                    </Text>
                  </View>
                </>
              )}

              {step === 'height' && (
                <View style={styles.heightBlock}>
                  <View style={styles.heightReadout}>
                    <Text style={height === '' ? styles.heightEmpty : styles.heightValue}>{height === '' ? 'Fais glisser le curseur' : `${height} cm`}</Text>
                    {height !== '' && (
                      <Pressable hitSlop={10} onPress={() => setHeight('')}>
                        <Text style={styles.heightClearText}>Effacer</Text>
                      </Pressable>
                    )}
                  </View>
                  <HeightSlider
                    tint={colors.primary}
                    min={HEIGHT_MIN}
                    max={HEIGHT_MAX}
                    value={height === '' ? null : Number(height)}
                    onChange={(v) => setHeight(String(v))}
                  />
                </View>
              )}

              {step === 'job' && (
                <View style={styles.nameBlock}>
                  <TextInput
                    keyboardAppearance={keyboardAppearance}
                    style={styles.lineField}
                    placeholder="Ton métier"
                    placeholderTextColor={colors.textMuted}
                    value={job}
                    onChangeText={setJob}
                    maxLength={80}
                    autoFocus
                    returnKeyType="next"
                    onSubmitEditing={next}
                  />
                  <FocusLine active={job.trim().length > 0} />
                </View>
              )}

              {step === 'education' && (
                <View style={styles.cardStack}>
                  {EDUCATION_OPTIONS.map((o) => (
                    <ChoiceRow
                      key={o.value}
                      icon={EDUCATION_ICONS[o.value]}
                      label={o.label}
                      selected={education === o.value}
                      onPress={() => setEducation(education === o.value ? null : o.value)}
                    />
                  ))}
                </View>
              )}

              {step === 'habits' && (
                <View style={styles.questionStack}>
                  <View style={styles.question}>
                    <View style={styles.questionHead}>
                      <MaterialCommunityIcons name="smoking" size={22} color={colors.text} />
                      <Text style={styles.questionTitle}>Est-ce que tu fumes ?</Text>
                    </View>
                    <ChoiceGrid
                      columns={3}
                      options={FREQUENCY_OPTIONS}
                      isOn={(v) => smoking === v}
                      onPress={(v) => setSmoking(smoking === v ? null : v)}
                    />
                  </View>
                  <View style={styles.question}>
                    <View style={styles.questionHead}>
                      <Ionicons name="wine-outline" size={22} color={colors.text} />
                      <Text style={styles.questionTitle}>Est-ce que tu bois ?</Text>
                    </View>
                    <ChoiceGrid
                      columns={3}
                      options={FREQUENCY_OPTIONS}
                      isOn={(v) => drinking === v}
                      onPress={(v) => setDrinking(drinking === v ? null : v)}
                    />
                  </View>
                </View>
              )}

              {step === 'wantsChildren' && (
                <View style={styles.cardStack}>
                  {WANTS_CHILDREN_OPTIONS.map((o) => (
                    <ChoiceRow
                      key={o.value}
                      icon={WANTS_CHILDREN_ICONS[o.value]}
                      label={WANTS_CHILDREN_LABELS[o.value] ?? o.label}
                      selected={wantsChildren === o.value}
                      onPress={() => setWantsChildren(wantsChildren === o.value ? null : o.value)}
                    />
                  ))}
                </View>
              )}

              {step === 'hasChildren' && (
                <View style={styles.cardStack}>
                  {HAS_CHILDREN_OPTIONS.map((o) => (
                    <ChoiceRow
                      key={o.value}
                      icon={HAS_CHILDREN_ICONS[o.value]}
                      label={HAS_CHILDREN_LABELS[o.value] ?? o.label}
                      selected={hasChildren === o.value}
                      onPress={() => setHasChildren(hasChildren === o.value ? null : o.value)}
                    />
                  ))}
                </View>
              )}

              {step === 'religion' && (
                <ChoiceGrid
                  columns={2}
                  options={religionOptionsFor(country, [religion]).map((r) => ({
                    value: r,
                    label: r,
                  }))}
                  isOn={(r) => religion === r}
                  onPress={(r) => setReligion(religion === r ? null : r)}
                />
              )}

              {step === 'languages' && (
                <ChoiceGrid
                  multi
                  columns={2}
                  options={languageOptionsFor(country, languages).map((l) => ({
                    value: l,
                    label: l,
                  }))}
                  isOn={(l) => languages.includes(l)}
                  onPress={(l) =>
                    setLanguages((prev) =>
                      prev.includes(l) ? prev.filter((x) => x !== l) : [...prev, l],
                    )
                  }
                />
              )}

              {step === 'interests' &&
                INTEREST_GROUPS.map((g) => (
                  <View key={g.title} style={styles.interestGroup}>
                    <Text style={styles.interestTitle}>{g.title}</Text>
                    <View style={styles.chipWrap}>
                      {g.items.map((o) => (
                        <InterestPill
                          key={o}
                          label={o}
                          icon={interestIcon(o)}
                          active={interests.includes(o)}
                          onPress={() => toggleInterest(o)}
                        />
                      ))}
                    </View>
                  </View>
                ))}

              {step === 'referral' && (
                <View style={styles.nameBlock}>
                  <TextInput
                    keyboardAppearance={keyboardAppearance}
                    style={styles.nameField}
                    placeholder="Code de parrainage"
                    placeholderTextColor={colors.textMuted}
                    value={referralCode}
                    onChangeText={(t) => setReferralCode(t.replace(/\s/g, '').toUpperCase())}
                    maxLength={16}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    returnKeyType="done"
                    onSubmitEditing={next}
                  />
                  <FocusLine active={referralCode.trim().length > 0} />
                </View>
              )}

              {step === 'bio' && (
                <View style={styles.nameBlock}>
                  <TextInput
                    keyboardAppearance={keyboardAppearance}
                    style={styles.bioField}
                    placeholder="Dis-le avec tes propres mots…"
                    placeholderTextColor={colors.textMuted}
                    value={bio}
                    onChangeText={setBio}
                    maxLength={BIO_MAX}
                    multiline
                    textAlignVertical="top"
                  />
                  <FocusLine active={bio.trim().length > 0} />
                  <Text style={styles.bioCount}>
                    {BIO_MAX - bio.length} caractère{BIO_MAX - bio.length > 1 ? 's' : ''} restant
                    {BIO_MAX - bio.length > 1 ? 's' : ''}
                  </Text>
                </View>
              )}
            </View>
          </Animated.View>
        </ScrollView>

        <View style={styles.footer}>
          {/* Le message d'une étape incomplète s'efface de lui-même dès que
              l'étape est remplie ; une erreur d'enregistrement (dernière
              étape) et le maximum d'intérêts restent affichés. */}
          {!!error &&
            (isLast ||
              unanswered ||
              validateStep() !== null ||
              (step === 'interests' && interests.length >= MAX_INTERESTS)) && (
              <Text style={styles.error}>{error}</Text>
            )}
          {/* Moins de trois photos : le bouton principal en ajoute une, on
              ne peut pas continuer avant. */}
          {step === 'photos' && photosLeft > 0 ? (
            <FlameButton
              title={
                photos.length === 0
                  ? 'Ajouter des photos'
                  : `Encore ${photosLeft} photo${photosLeft > 1 ? 's' : ''} à ajouter`
              }
              icon="images"
              onPress={openPhotoSource}
              loading={uploading}
            />
          ) : (
            <FlameButton
              title={nextTitle}
              onPress={next}
              loading={saving || checkingCity}
              // Gris tant que l'étape est incomplète, mais jamais bloqué : le
              // premier appui passe toujours, et s'il manque quelque chose,
              // next() l'affiche au-dessus du bouton.
              dimmed={unanswered || validateStep() !== null}
            />
          )}
        </View>
      </KeyboardAvoidingView>

      <PhotoSourceSheet
        visible={sourceOpen}
        onClose={() => setSourceOpen(false)}
        onPick={(source) => void addPhoto(source)}
      />
    </SafeAreaView>
  );
}
