import { StyleSheet } from 'react-native';
import { brandSurface, onDark, onLight, radius, spacing } from '@/theme';

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: brandSurface },
  overlay: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,.35)' },
  safe: { flex: 1, justifyContent: 'space-between', padding: spacing.lg },
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  logo: { marginBottom: spacing.lg },
  // Texte posé sur la vidéo : rose clair, pas magenta. Voir onDark.
  title: { color: onDark.brand, fontSize: 44, fontWeight: '800', letterSpacing: 10 },
  tagline: {
    color: 'rgba(255,255,255,.92)',
    fontSize: 16,
    textAlign: 'center',
    marginTop: spacing.md,
    lineHeight: 24,
    maxWidth: 320,
  },
  actions: { gap: spacing.sm + 4 },
  btn: {
    height: 54,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Posés sur la vidéo, fixes dans les deux thèmes : « Connexion » en
  // pilule blanche à l'encre sombre, « Créer un compte » en contour blanc.
  btnLime: { backgroundColor: '#ffffff' },
  btnLimeText: { fontSize: 16, fontWeight: '700', color: onLight.ink },
  btnWhite: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: '#ffffff' },
  btnWhiteText: { fontSize: 16, fontWeight: '700', color: '#ffffff' },
  legal: {
    color: 'rgba(255,255,255,.65)',
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 17,
    marginTop: spacing.xs,
  },
  legalLink: {
    color: onDark.brand,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
});
