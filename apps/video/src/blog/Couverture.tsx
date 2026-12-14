import { AbsoluteFill, Img, staticFile } from "remotion";
import { Empreinte } from "../pub/components/Empreinte";
import { montserrat } from "../playstore/police";

// Couverture d'un guide du blog, 1600 x 1000 (16:10, le cadrage du blog).
//
// À gauche, l'étiquette et un titre court, comme les visuels de la fiche
// Play Store. À droite, un à trois téléphones qui montrent de VRAIES
// captures de l'app (dossier public/, prises sur iPhone en 1170 x 2532).
// Une « loupe » optionnelle agrandit une zone précise d'une capture, pour
// montrer la fonction dont parle le guide (la carte Zola en soirée, le
// badge Vérifié...).

export type Loupe = {
  capture: string;
  // Bande verticale de la capture à montrer, en pixels de la capture.
  y0: number;
  y1: number;
};

export type CouvertureProps = {
  etiquette: string;
  titre: string;
  accent?: string;
  fond: "flamme" | "clair" | "sombre";
  captures: string[];
  loupe?: Loupe;
  // Petite image ronde posée sur la loupe ou le téléphone (un geste...).
  pastille?: string;
};

const ROSE = "#fd267a";
const ORANGE = "#ff6036";
const NOIR = "#101113";
const W = 1600;
const H = 1000;
const CAP_W = 1170;
const CAP_H = 2532;

const Telephone: React.FC<{ capture: string; largeur: number; left: number; top: number; clair: boolean }> = ({
  capture,
  largeur,
  left,
  top,
  clair,
}) => {
  const bezel = Math.round(largeur * 0.028);
  const ecranW = largeur - bezel * 2;
  const ecranH = Math.round((ecranW * CAP_H) / CAP_W);
  return (
    <div
      style={{
        position: "absolute",
        left,
        top,
        width: largeur,
        height: ecranH + bezel * 2,
        borderRadius: largeur * 0.13,
        backgroundColor: "#0b0b0c",
        padding: bezel,
        boxShadow: clair
          ? "0 30px 70px rgba(16,17,19,0.22), 0 0 0 2px rgba(16,17,19,0.06)"
          : "0 30px 80px rgba(0,0,0,0.45)",
      }}
    >
      <div
        style={{
          width: ecranW,
          height: ecranH,
          borderRadius: largeur * 0.11,
          overflow: "hidden",
          position: "relative",
          backgroundColor: "#ffffff",
        }}
      >
        <Img src={staticFile(capture)} style={{ width: ecranW, height: ecranH, display: "block" }} />
        <div
          style={{
            position: "absolute",
            top: ecranW * 0.026,
            left: ecranW / 2 - ecranW * 0.021,
            width: ecranW * 0.042,
            height: ecranW * 0.042,
            borderRadius: 999,
            backgroundColor: "#0b0b0c",
          }}
        />
      </div>
    </div>
  );
};

export const Couverture: React.FC<CouvertureProps> = ({ etiquette, titre, accent, fond, captures, loupe, pastille }) => {
  const clair = fond === "clair";
  const encre = clair ? NOIR : "#ffffff";
  const morceaux = accent && titre.includes(accent) ? titre.split(accent) : [titre];

  // Téléphones : un grand, deux décalés ou trois en éventail, à droite.
  const n = captures.length;
  const largeur = n === 1 ? 420 : n === 2 ? 390 : 330;
  const positions =
    n === 1
      ? [{ left: 1020, top: 90 }]
      : n === 2
        ? [
            { left: 830, top: 150 },
            { left: 1160, top: 70 },
          ]
        : [
            { left: 760, top: 170 },
            { left: 1005, top: 90 },
            { left: 1250, top: 170 },
          ];

  const loupeW = 560;
  const echelle = loupeW / CAP_W;

  return (
    <AbsoluteFill style={{ fontFamily: montserrat, overflow: "hidden" }}>
      {fond === "flamme" && (
        <AbsoluteFill style={{ background: `linear-gradient(135deg, ${ROSE} 0%, ${ORANGE} 100%)` }} />
      )}
      {fond === "clair" && (
        <AbsoluteFill style={{ background: "linear-gradient(160deg, #fff1f5 0%, #ffffff 75%)" }} />
      )}
      {fond === "sombre" && (
        <AbsoluteFill style={{ backgroundColor: NOIR }}>
          <div
            style={{
              position: "absolute",
              width: 1200,
              height: 1200,
              borderRadius: 600,
              top: -100,
              left: 600,
              background: "radial-gradient(circle, rgba(253,38,122,0.5) 0%, rgba(253,38,122,0) 65%)",
            }}
          />
        </AbsoluteFill>
      )}

      <div style={{ position: "absolute", top: -160, left: -200, opacity: clair ? 0.05 : 0.1 }}>
        <Empreinte taille={700} couleur={clair ? ROSE : "#ffffff"} epaisseur={1.6} />
      </div>

      {/* Étiquette et titre */}
      <div
        style={{
          position: "absolute",
          left: 90,
          width: 620,
          top: loupe ? 110 : 0,
          bottom: loupe ? undefined : 0,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "flex-start",
          gap: 28,
        }}
      >
        <div
          style={{
            fontSize: 24,
            fontWeight: 800,
            letterSpacing: 5,
            color: clair ? ROSE : "rgba(255,255,255,0.92)",
            padding: "10px 22px",
            borderRadius: 999,
            backgroundColor: clair ? "#ffe1ea" : "rgba(255,255,255,0.16)",
          }}
        >
          {etiquette}
        </div>
        <div style={{ fontSize: 66, lineHeight: 1.08, fontWeight: 900, letterSpacing: -1.5, color: encre }}>
          {morceaux.length === 2 ? (
            <>
              {morceaux[0]}
              <span style={{ color: fond === "flamme" ? NOIR : ROSE }}>{accent}</span>
              {morceaux[1]}
            </>
          ) : (
            titre
          )}
        </div>
      </div>

      {captures.map((c, i) => (
        <Telephone key={c + i} capture={c} largeur={largeur} {...positions[i]} clair={clair} />
      ))}

      {/* Loupe : une zone de capture agrandie, posée en bas à gauche. */}
      {loupe && (
        <div
          style={{
            position: "absolute",
            left: 90,
            bottom: 70,
            width: loupeW,
            height: (loupe.y1 - loupe.y0) * echelle,
            borderRadius: 34,
            overflow: "hidden",
            backgroundColor: "#ffffff",
            boxShadow: clair
              ? "0 24px 60px rgba(16,17,19,0.20), 0 0 0 2px rgba(253,38,122,0.25)"
              : "0 24px 70px rgba(0,0,0,0.5)",
          }}
        >
          <Img
            src={staticFile(loupe.capture)}
            style={{ width: loupeW, height: CAP_H * echelle, marginTop: -loupe.y0 * echelle, display: "block" }}
          />
        </div>
      )}

      {pastille && (
        <div
          style={{
            position: "absolute",
            left: loupe ? 90 + loupeW - 70 : 960,
            bottom: loupe ? 70 + (loupe.y1 - loupe.y0) * echelle - 80 : 160,
            width: 150,
            height: 150,
            borderRadius: 75,
            backgroundColor: "#ffffff",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "0 18px 40px rgba(0,0,0,0.3)",
            border: `5px solid ${ROSE}`,
          }}
        >
          <Img src={staticFile(pastille)} style={{ width: 100, height: 100, objectFit: "contain" }} />
        </div>
      )}
    </AbsoluteFill>
  );
};
