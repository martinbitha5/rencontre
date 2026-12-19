import { Platform } from 'react-native';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { THUMB_EDGE, THUMB_QUALITY } from '@/services/api';
import * as ImagePicker from 'expo-image-picker';

// Choix d'une photo puis préparation pour l'envoi.
//
// Le base64 demandé directement à ImagePicker n'est PAS fiable sur les photos
// pleine résolution des téléphones récents : sur une image de plusieurs
// dizaines de mégapixels il revient parfois vide, et le code appelant se
// contentait de sortir en silence — d'où le « ça ne marche pas » sans le
// moindre message. On lit donc l'image choisie, on la redimensionne, et c'est
// le manipulateur qui produit le base64.
//
// Le redimensionnement ne recadre RIEN : seules les proportions d'origine
// sont conservées, on borne la plus grande dimension. Cela garantit aussi un
// vrai JPEG (les iPhone livrent du HEIC) et un fichier largement sous la
// limite de 5 Mo du bucket.
//
// Qualité (19/12/2026) : la photo s'affiche bord à bord sur la carte, et un
// téléphone récent a 1170 à 1440 pixels de large. On bornait avant la plus
// GRANDE dimension à 1080 pixels avec une compression à 0,75 : un portrait
// partait en 810 x 1080, étiré d'une fois et demie à l'écran, donc flou à
// côté des autres applis de rencontre. On borne maintenant la plus PETITE
// dimension à 1440 pixels (un portrait 3:4 part en 1440 x 1920), la plus
// grande à 2560 pour les panoramas, et on compresse à 0,88. Une photo pèse
// autour de 300 à 500 Ko. La miniature de 400 pixels reste inchangée, pour
// les vignettes et les listes : c'est elle qui fait l'économie de données.
const SHORT_EDGE = 1440;
const LONG_EDGE = 2560;
const QUALITY = 0.88;

// Dimensions finales : jamais d'agrandissement, proportions conservées.
function targetSize(w: number, h: number): { width: number; height: number } | null {
  if (!w || !h) return null;
  const scale = Math.min(1, SHORT_EDGE / Math.min(w, h), LONG_EDGE / Math.max(w, h));
  if (scale >= 1) return null;
  return { width: Math.round(w * scale), height: Math.round(h * scale) };
}

export type PickPhotoResult =
  | { status: 'ok'; base64: string; thumbBase64?: string }
  | { status: 'cancelled' }
  | { status: 'denied' }
  | { status: 'camera_denied' }
  | { status: 'error'; message: string };

// D'où vient la photo : la galerie du téléphone ou l'appareil photo.
export type PhotoSource = 'library' | 'camera';

export async function pickProfilePhoto(source: PhotoSource = 'library'): Promise<PickPhotoResult> {
  // Permission explicite : sans elle, la galerie (ou la caméra) se referme
  // aussitôt et l'utilisateur croit que le bouton est mort.
  // Sur Android, la galerie passe par le sélecteur de photos du système, qui
  // ne demande aucune permission : Zola ne déclare plus READ_MEDIA_IMAGES
  // (refusée par Google Play pour une appli de rencontre, 04/12/2026, voir
  // android.blockedPermissions dans app.json). Seul iOS demande l'accès.
  const needsPermission = source === 'camera' || Platform.OS === 'ios';
  if (needsPermission) {
    const perm =
      source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return { status: source === 'camera' ? 'camera_denied' : 'denied' };
  }

  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    quality: 1,
    // Pas de base64 ici : c'est justement lui qui échouait.
    base64: false,
  };
  let picked: ImagePicker.ImagePickerResult;
  try {
    picked =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync({ ...options, cameraType: ImagePicker.CameraType.front })
        : await ImagePicker.launchImageLibraryAsync(options);
  } catch (e) {
    // Simulateur sans caméra, appareil photo occupé : on le dit au lieu de
    // laisser le bouton sans effet.
    const detail = (e as { message?: string })?.message ?? '';
    return {
      status: 'error',
      message: source === 'camera' ? "L'appareil photo n'est pas disponible." : detail || 'Galerie indisponible.',
    };
  }
  if (picked.canceled) return { status: 'cancelled' };

  const asset = picked.assets?.[0];
  if (!asset?.uri) return { status: 'error', message: 'Photo illisible.' };

  try {
    const context = ImageManipulator.manipulate(asset.uri);

    // On ne borne que si l'image dépasse : jamais d'agrandissement.
    const size = targetSize(asset.width ?? 0, asset.height ?? 0);
    if (size) context.resize(size);
    const rendered = await context.renderAsync();
    const out = await rendered.saveAsync({
      format: SaveFormat.JPEG,
      compress: QUALITY,
      base64: true,
    });
    if (!out.base64) {
      return { status: 'error', message: 'La photo est trop lourde à préparer.' };
    }
    // Miniature : best effort, la photo part même si elle échoue.
    let thumbBase64: string | undefined;
    try {
      const small = ImageManipulator.manipulate(asset.uri);
      const portrait = (asset.height ?? 0) >= (asset.width ?? 0);
      small.resize(portrait ? { width: THUMB_EDGE } : { height: THUMB_EDGE });
      const t = await (await small.renderAsync()).saveAsync({
        format: SaveFormat.JPEG,
        compress: THUMB_QUALITY,
        base64: true,
      });
      thumbBase64 = t.base64 ?? undefined;
    } catch {
      thumbBase64 = undefined;
    }
    return { status: 'ok', base64: out.base64, thumbBase64 };
  } catch (e) {
    const detail = (e as { message?: string })?.message ?? '';
    return { status: 'error', message: detail || 'Préparation de la photo impossible.' };
  }
}

// Message prêt à afficher pour les cas qui ne sont pas un succès.
export function pickPhotoMessage(res: Exclude<PickPhotoResult, { status: 'ok' }>): string | null {
  if (res.status === 'cancelled') return null;
  if (res.status === 'denied') {
    return "Autorise l'accès à tes photos dans les réglages pour en ajouter.";
  }
  if (res.status === 'camera_denied') {
    return "Autorise l'accès à l'appareil photo dans les réglages pour prendre une photo.";
  }
  return res.message;
}
