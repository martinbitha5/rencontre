import { StyleSheet } from 'react-native';
import { brandSurface, onLight, radius, spacing } from '@/theme';

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: brandSurface },
  safe: { flex: 1, justifyContent: 'space-between', padding: spacing.lg },
  backBtn: { alignSelf: 'flex-start', padding: 2 },
  hero: { flex: 1, alignItems: 'center', justifyContent: 'flex-start', paddingTop: spacing.md },
  logo: { marginBottom: spacing.lg },
  title: { color: '#ffffff', fontSize: 30, fontWeight: '800' },
  tagline: {
    color: 'rgba(255,255,255,.92)',
    fontSize: 15,
    textAlign: 'center',
    marginTop: spacing.sm,
    lineHeight: 22,
    maxWidth: 300,
  },
  actions: { gap: spacing.sm + 4 },
  btn: {
    height: 54,
    borderRadius: radius.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnIcon: { marginRight: spacing.sm },
  // Bouton Google : blanc imposé par la charte du fournisseur. Encre fixe,
  // sinon le libellé passait en blanc sur blanc en thème sombre.
  btnWhite: { backgroundColor: '#fff' },
  btnWhiteText: { fontSize: 16, fontWeight: '700', color: onLight.ink },
  btnBlack: { backgroundColor: '#000' },
  btnBlackText: { fontSize: 16, fontWeight: '700', color: '#fff' },
  // Bouton e-mail : pilule noire posée sur la photo, liseré clair pour s'en
  // détacher. Fixe dans les deux thèmes (la photo reste sombre).
  btnLime: {
    backgroundColor: onLight.ink,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
  },
  // Bouton mot de passe : contour seul, en retrait de Google et de l'e-mail.
  btnOutline: {
    backgroundColor: 'rgba(16, 17, 19, 0.45)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.85)',
  },
  btnLimeText: { fontSize: 16, fontWeight: '700', color: '#ffffff' },
});
