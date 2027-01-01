// Mention de droits du pied de page, année en cours seule.
//
// Les pages sont pré-rendues : le HTML porte l'année de la construction
// (__BUILD_YEAR__), puis le navigateur pose la sienne. Le changement d'année
// se fait donc sans remettre le site en ligne.
import { useEffect, useState } from 'react';

declare const __BUILD_YEAR__: number;

export function Copyright() {
  const [annee, setAnnee] = useState(__BUILD_YEAR__);
  // Jamais avant l'année de construction, même si l'horloge du visiteur est fausse.
  useEffect(() => setAnnee(Math.max(__BUILD_YEAR__, new Date().getFullYear())), []);
  return <>{`© ${annee} GOBLAIRE GROUP SAS. Tous droits réservés.`}</>;
}
