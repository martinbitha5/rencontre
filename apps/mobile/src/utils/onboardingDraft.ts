import AsyncStorage from '@react-native-async-storage/async-storage';

// Brouillon de l'inscription (21/12/2026).
//
// Une inscription laissée en plan (app fermée, téléphone éteint, appel
// entrant) reprenait au premier écran, champs vides : il fallait tout
// ressaisir. Les réponses et l'étape atteinte sont maintenant gardées sur
// le téléphone, par compte, et l'onboarding reprend là où il s'était arrêté.
// Les photos n'y figurent pas : elles sont déjà sur le serveur dès l'envoi.
// Le brouillon est effacé quand le profil est enregistré.

export interface OnboardingDraft {
  v: 1;
  step: string;
  name: string;
  bDay: string;
  bMonth: string;
  bYear: string;
  gender: string | null;
  lookingFor: string | null;
  goal: string | null;
  country: string | null;
  cityId: number | null;
  bio: string;
  referralCode: string;
  height: string;
  job: string;
  education: string | null;
  smoking: string | null;
  drinking: string | null;
  hasChildren: string | null;
  wantsChildren: string | null;
  religion: string | null;
  languages: string[];
  interests: string[];
}

const keyFor = (userId: string) => `onboarding-draft:${userId}`;

export async function loadOnboardingDraft(userId: string): Promise<OnboardingDraft | null> {
  try {
    const raw = await AsyncStorage.getItem(keyFor(userId));
    if (!raw) return null;
    const d = JSON.parse(raw) as OnboardingDraft;
    return d && d.v === 1 ? d : null;
  } catch {
    return null;
  }
}

export function saveOnboardingDraft(userId: string, draft: OnboardingDraft): void {
  AsyncStorage.setItem(keyFor(userId), JSON.stringify(draft)).catch(() => {});
}

export function clearOnboardingDraft(userId: string): void {
  AsyncStorage.removeItem(keyFor(userId)).catch(() => {});
}
