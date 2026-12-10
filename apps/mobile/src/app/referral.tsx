import Referral from '@/screens/Referral/Referral';

// Le parrainage reste ouvert pendant la gratuité (demande du 10/12/2026) :
// ton code, et la saisie du code d'un ami pour qui a sauté l'étape de
// l'inscription. Avec PAYMENTS_ENABLED à false, l'écran masque lui-même les
// montants en pièces. Voir CLAUDE.md.
export default function ReferralRoute() {
  return <Referral />;
}
