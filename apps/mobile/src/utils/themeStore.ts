import { Platform } from 'react-native';

// Préférence de thème lue de façon SYNCHRONE, au chargement de theme.ts.
//
// Avant, la préférence vivait dans AsyncStorage (asynchrone) : theme.ts ne
// pouvait pas la lire et figeait la palette sur le réglage du téléphone. Un
// téléphone en mode sombre ouvrait donc l'app en sombre, puis un rechargement
// du bundle tentait de corriger derrière l'écran de chargement, ce qui
// laissait des écrans sombres et d'autres clairs selon le moment.
//
// Le magasin clé-valeur d'expo-sqlite offre une lecture synchrone : la palette
// est juste dès la première image, sans rechargement au démarrage.
//
// Ce module ne doit rien importer de theme.ts (theme.ts l'importe).

export type ThemePref = 'system' | 'light' | 'dark';

const KEY = 'zola-theme-pref';

// Thème par défaut d'une première installation : clair partout.
export const DEFAULT_THEME_PREF: ThemePref = 'light';

type SyncStore = {
  getItemSync(key: string): string | null;
  setItemSync(key: string, value: string): void;
};

let store: SyncStore | null | undefined;

function getStore(): SyncStore | null {
  if (store !== undefined) return store;
  store = null;
  if (Platform.OS === 'web') return store;
  try {
    // require plutôt qu'import : un module natif absent (vieux build) ne doit
    // pas faire tomber tout le thème, on retombe alors sur le défaut.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-sqlite/kv-store') as { Storage: SyncStore };
    store = mod.Storage;
  } catch {
    store = null;
  }
  return store;
}

function parse(v: string | null): ThemePref | null {
  return v === 'light' || v === 'dark' || v === 'system' ? v : null;
}

// Préférence enregistrée, ou null si rien n'a jamais été choisi sur ce
// téléphone avec ce magasin (première installation, ou mise à jour depuis une
// version qui n'écrivait que dans AsyncStorage).
export function readStoredThemePrefSync(): ThemePref | null {
  try {
    return parse(getStore()?.getItemSync(KEY) ?? null);
  } catch {
    return null;
  }
}

export function readThemePrefSync(): ThemePref {
  return readStoredThemePrefSync() ?? DEFAULT_THEME_PREF;
}

export function writeThemePrefSync(pref: ThemePref): void {
  try {
    getStore()?.setItemSync(KEY, pref);
  } catch {}
}
