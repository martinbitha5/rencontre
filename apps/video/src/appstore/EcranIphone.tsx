import { AbsoluteFill, Img, staticFile } from "remotion";
import { Empreinte } from "../pub/components/Empreinte";
import { montserrat } from "../playstore/police";

// Une capture d'écran de la fiche App Store : un titre, puis un iPhone qui
// montre l'app. Les captures de public/appstore/ viennent du vrai code de
// l'app (version de janvier 2027), rendu avec des profils fictifs.

type Fond = "flamme" | "clair" | "sombre";
export type EcranApple = {
  capture: string;
  titre: string;
  accent: string;
  fond: Fond;
  // Couleur de l'heure et des icônes système, selon le haut de l'écran.
  barre: "#ffffff" | "#101113";
};

export const ECRANS_APPLE: EcranApple[] = [
  { capture: "rencontres", titre: "Des Congolais qui cherchent la même chose que toi", accent: "la même chose", fond: "flamme", barre: "#ffffff" },
  { capture: "fiche", titre: "Découvre la personne avant de liker", accent: "la personne", fond: "clair", barre: "#101113" },
  { capture: "likes", titre: "Vois qui a craqué pour toi", accent: "craqué", fond: "sombre", barre: "#101113" },
  { capture: "chat", titre: "Discute en toute confiance", accent: "confiance", fond: "flamme", barre: "#101113" },
  { capture: "dm", titre: "Ose écrire le premier mot", accent: "premier mot", fond: "clair", barre: "#ffffff" },
  { capture: "intention", titre: "Dis clairement ce que tu cherches", accent: "clairement", fond: "sombre", barre: "#101113" },
  { capture: "preferences", titre: "Ne vois que des profils vérifiés", accent: "vérifiés", fond: "flamme", barre: "#101113" },
];

// Tailles demandées par App Store Connect : iPhone avec Dynamic Island
// (écran moyen), et iPhone Duo.
export const TAILLES_APPLE = [
  { nom: "Iphone", width: 1206, height: 2622 },
  { nom: "Duo", width: 2007, height: 2853 },
] as const;

const ROSE = "#fd267a";
const ORANGE = "#ff6036";
const NOIR = "#101113";

export const EcranIphone: React.FC<EcranApple & { width: number; height: number }> = ({
  capture,
  titre,
  accent,
  fond,
  barre,
  width,
  height,
}) => {
  const clair = fond === "clair";
  const [avant, apres] = titre.split(accent);
  // Le téléphone occupe le bas ; sa taille suit la hauteur de l'image.
  const ecranH = height * 0.76;
  const ecranW = (ecranH * 402) / 874;
  const u = ecranW / 402; // un point d'iPhone
  const bord = 9 * u;

  return (
    <AbsoluteFill style={{ fontFamily: montserrat, overflow: "hidden", backgroundColor: NOIR }}>
      <AbsoluteFill
        style={{
          background:
            fond === "flamme"
              ? `linear-gradient(160deg, ${ROSE}, ${ORANGE})`
              : clair
                ? "linear-gradient(180deg, #ffe6ee 0%, #ffffff 75%)"
                : "radial-gradient(circle at 50% 60%, rgba(253,38,122,0.6) 0%, rgba(253,38,122,0) 60%)",
        }}
      />
      <div style={{ position: "absolute", top: -height * 0.05, right: -height * 0.07, opacity: clair ? 0.06 : 0.1 }}>
        <Empreinte taille={height * 0.3} couleur={clair ? ROSE : "#ffffff"} epaisseur={1.6} />
      </div>

      <div
        style={{
          position: "absolute",
          top: 0,
          height: height - ecranH - bord * 2 - height * 0.035,
          left: width / 2 - 540,
          width: 1080,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            fontSize: 92,
            lineHeight: 1.1,
            fontWeight: 900,
            letterSpacing: -2,
            textAlign: "center",
            textWrap: "balance",
            color: clair ? NOIR : "#ffffff",
          }}
        >
          {avant}
          <span style={{ color: fond === "flamme" ? NOIR : ROSE }}>{accent}</span>
          {apres}
        </div>
      </div>

      <div
        style={{
          position: "absolute",
          left: (width - ecranW) / 2 - bord,
          bottom: height * 0.035,
          padding: bord,
          borderRadius: 64 * u,
          backgroundColor: "#0b0b0c",
          boxShadow: `0 ${30 * u}px ${70 * u}px rgba(16,17,19,0.35), 0 0 0 ${1.5 * u}px #3a3a3d`,
        }}
      >
        <div style={{ position: "relative", width: ecranW, height: ecranH, borderRadius: 55 * u, overflow: "hidden" }}>
          <Img src={staticFile(`appstore/${capture}.png`)} style={{ width: ecranW, height: ecranH, display: "block" }} />
          <div style={{ position: "absolute", top: 14 * u, left: (ecranW - 122 * u) / 2, width: 122 * u, height: 36 * u, borderRadius: 18 * u, backgroundColor: "#000000" }} />
          <div style={{ position: "absolute", top: 21 * u, left: 0, width: 140 * u, textAlign: "center", fontSize: 17 * u, lineHeight: `${22 * u}px`, fontWeight: 700, color: barre }}>
            9:41
          </div>
          <svg
            viewBox="0 0 78 14"
            width={78 * u}
            height={14 * u}
            style={{ position: "absolute", top: 25 * u, right: 31 * u }}
            fill={barre}
          >
            <rect x="0" y="8" width="3.2" height="5" rx="1" />
            <rect x="5" y="6" width="3.2" height="7" rx="1" />
            <rect x="10" y="3.5" width="3.2" height="9.5" rx="1" />
            <rect x="15" y="1" width="3.2" height="12" rx="1" />
            <path d="M25 5.2a11 11 0 0 1 15 0M27.8 8.2a7 7 0 0 1 9.4 0" fill="none" stroke={barre} strokeWidth="2" strokeLinecap="round" />
            <circle cx="32.5" cy="11.4" r="1.7" />
            <rect x="48.5" y="1" width="24" height="12" rx="3.8" fill="none" stroke={barre} strokeOpacity="0.4" />
            <rect x="50.3" y="2.8" width="20.4" height="8.4" rx="2.3" />
            <path d="M74.3 5.2v3.8c1.2-.4 1.2-3.4 0-3.8z" fillOpacity="0.5" />
          </svg>
          <div style={{ position: "absolute", bottom: 8 * u, left: (ecranW - 140 * u) / 2, width: 140 * u, height: 5 * u, borderRadius: 3 * u, backgroundColor: ["rencontres", "dm"].includes(capture) ? "#ffffff" : "#000000" }} />
        </div>
      </div>
    </AbsoluteFill>
  );
};
