import { AbsoluteFill, Img, staticFile } from "remotion";
import { Empreinte } from "../pub/components/Empreinte";

// Images « En-tête » et « Résultats de recherche » de la fiche App Store.
//
// Apple recadre ces images selon l'appareil : tout l'essentiel (les deux
// visages) reste au centre, dans la zone de sécurité. Aucun texte, l'App Store
// affiche déjà le nom et l'icône. La photo (Unsplash, la même que le visuel
// principal Play Store) se fond dans un fond de la couleur de son propre
// décor, puis les bords prennent le dégradé flamme de la marque.

type Props = {
  // Agrandissement de la photo d'origine (1170 x 1755).
  echelle: number;
  width: number;
  height: number;
};

const PHOTO = { w: 1170, h: 1755 };
// Milieu des deux visages dans la photo d'origine.
const VISAGES = { x: 640, y: 640 };

export const FORMATS_APPLE = [
  { id: "AppStore-EnTete", width: 3840, height: 1646, echelle: 1.34 },
  { id: "AppStore-Universel", width: 5244, height: 2950, echelle: 2 },
  { id: "AppStore-Recherche", width: 3840, height: 2560, echelle: 1.9 },
] as const;

export const EnTete: React.FC<Props> = ({ echelle, width, height }) => {
  const fonduBords =
    "linear-gradient(90deg, transparent 0%, #000 16%, #000 84%, transparent 100%)";
  const fonduHaut = "linear-gradient(180deg, transparent 0%, #000 16%)";
  return (
    <AbsoluteFill style={{ backgroundColor: "#54474b", overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          background:
            "radial-gradient(ellipse 45% 75% at 50% 45%, #75676a 0%, rgba(84,71,75,0) 100%)",
        }}
      />
      <Img
        src={staticFile("playstore/couple.jpg")}
        style={{
          position: "absolute",
          width: PHOTO.w * echelle,
          height: PHOTO.h * echelle,
          left: width / 2 - VISAGES.x * echelle,
          top: height / 2 - VISAGES.y * echelle,
          maskImage: `${fonduBords}, ${fonduHaut}`,
          maskComposite: "intersect",
        }}
      />
      <AbsoluteFill
        style={{
          background:
            "linear-gradient(90deg, #fd267a 0%, rgba(253,38,122,0.92) 16%, rgba(253,38,122,0) 43%, rgba(255,96,54,0) 57%, rgba(255,96,54,0.92) 84%, #ff6036 100%)",
        }}
      />
      <div style={{ position: "absolute", left: width * 0.02, top: height * 0.5 - width * 0.1, opacity: 0.16 }}>
        <Empreinte taille={width * 0.2} couleur="#ffffff" epaisseur={1.6} />
      </div>
      <div style={{ position: "absolute", right: width * 0.02, top: height * 0.5 - width * 0.1, opacity: 0.16 }}>
        <Empreinte taille={width * 0.2} couleur="#ffffff" epaisseur={1.6} />
      </div>
    </AbsoluteFill>
  );
};
