import type { City, CountryCode } from '@/types';

// Copie de la table cities, embarquée dans l'app (31/12/2026). À
// l'inscription, la recherche de ville et la vérification de la position
// marchent ainsi tout de suite, même sur un réseau faible. La table reste la
// référence : elle est relue en arrière-plan et remplace cette copie. Une
// ville ajoutée en base est donc proposée sans nouvelle version de l'app.
const rows = (country: CountryCode, list: [number, string, string][]): City[] =>
  list.map(([id, name, province]) => ({ id, name, province, country }));

export const CITY_CATALOG: Record<CountryCode, City[]> = {
  CD: rows('CD', [
    [19, 'Bandundu', 'Kwilu'],
    [35, 'Beni', 'Nord-Kivu'],
    [28, 'Boende', 'Tshuapa'],
    [39, 'Boma', 'Kongo-Central'],
    [6, 'Bukavu', 'Sud-Kivu'],
    [17, 'Bunia', 'Ituri'],
    [30, 'Buta', 'Bas-Uélé'],
    [34, 'Butembo', 'Nord-Kivu'],
    [26, 'Gbadolite', 'Nord-Ubangi'],
    [23, 'Gemena', 'Sud-Ubangi'],
    [7, 'Goma', 'Nord-Kivu'],
    [27, 'Inongo', 'Maï-Ndombe'],
    [22, 'Isiro', 'Haut-Uélé'],
    [24, 'Kabinda', 'Lomami'],
    [20, 'Kalemie', 'Tanganyika'],
    [32, 'Kamina', 'Haut-Lomami'],
    [4, 'Kananga', 'Kasaï-Central'],
    [33, 'Kenge', 'Kwango'],
    [38, 'Kikwit', 'Kwilu'],
    [21, 'Kindu', 'Maniema'],
    [1, 'Kinshasa', 'Kinshasa'],
    [41, 'Kipushi', 'Haut-Katanga'],
    [5, 'Kisangani', 'Tshopo'],
    [9, 'Kolwezi', 'Lualaba'],
    [37, 'Likasi', 'Haut-Katanga'],
    [29, 'Lisala', 'Mongala'],
    [31, 'Lodja', 'Sankuru'],
    [2, 'Lubumbashi', 'Haut-Katanga'],
    [11, 'Matadi', 'Kongo-Central'],
    [12, 'Mbandaka', 'Équateur'],
    [42, 'Mbanza-Ngungu', 'Kongo-Central'],
    [3, 'Mbuji-Mayi', 'Kasaï-Oriental'],
    [40, 'Mwene-Ditu', 'Lomami'],
    [10, 'Tshikapa', 'Kasaï'],
    [36, 'Uvira', 'Sud-Kivu'],
    [43, 'Zongo', 'Sud-Ubangi'],
  ]),
  CG: rows('CG', [
    [50, 'Brazzaville', 'Brazzaville'],
    [60, 'Djambala', 'Plateaux'],
    [52, 'Dolisie', 'Niari'],
    [62, 'Ewo', 'Cuvette-Ouest'],
    [58, 'Impfondo', 'Likouala'],
    [61, 'Kinkala', 'Pool'],
    [54, 'Madingou', 'Bouenza'],
    [63, 'Mossendjo', 'Niari'],
    [53, 'Nkayi', 'Bouenza'],
    [55, 'Ouesso', 'Sangha'],
    [56, 'Owando', 'Cuvette'],
    [57, 'Oyo', 'Cuvette'],
    [51, 'Pointe-Noire', 'Pointe-Noire'],
    [59, 'Sibiti', 'Lékoumou'],
  ]),
};
