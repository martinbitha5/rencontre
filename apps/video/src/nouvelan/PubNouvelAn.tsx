import type { CSSProperties, FC, ReactNode } from "react";
import { AbsoluteFill, Audio, Easing, Img, interpolate, random, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Annote, Capture, ROSE } from "../explicative/Annote";
import { montserrat } from "../playstore/police";
import { Empreinte } from "../pub/components/Empreinte";
import { Feux } from "./Feux";

// Pub « Bonne année 2027 », 1080x1920. Les scènes tombent sur les mesures de
// la musique (104 à la minute). Les instants de la voix sont dans
// son/mixer-nouvel-an.sh.

const MESURE = 240 / 104;
const TEMPS = MESURE / 4;
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const OR = "#ffc94d";
const PALE = "#ff9cc2";
const useT = () => useCurrentFrame() / useVideoConfig().fps;

const pop = (t: number, d: number, rebond = 1.7): CSSProperties => ({
  opacity: interpolate(t, [d, d + 0.12], [0, 1], clamp),
  transform: `scale(${interpolate(t, [d, d + 0.4], [0.55, 1], { ...clamp, easing: Easing.out(Easing.back(rebond)) })})`,
});

const Nuit: FC = () => {
  const t = useT();
  return (
    <AbsoluteFill style={{ background: "radial-gradient(120% 70% at 50% 100%, #8c1149 0%, #3b0a2c 48%, #13060f 100%)" }}>
      <svg width={1080} height={1920}>
        {Array.from({ length: 70 }, (_, i) => (
          <circle
            key={i}
            cx={random(`x${i}`) * 1080}
            cy={random(`y${i}`) * 1500}
            r={1.5 + random(`r${i}`) * 2.5}
            fill="#fff"
            opacity={0.25 + 0.3 * (1 + Math.sin(t * 3 + i * 2)) * random(`o${i}`)}
          />
        ))}
      </svg>
    </AbsoluteFill>
  );
};

const Centre: FC<{ children: ReactNode; style?: CSSProperties }> = ({ children, style }) => (
  <AbsoluteFill
    style={{ alignItems: "center", justifyContent: "center", textAlign: "center", color: "#fff", paddingBottom: 180, ...style }}
  >
    {children}
  </AbsoluteFill>
);

const Rebours: FC = () => {
  const t = useT();
  const i = Math.min(3, Math.floor(t / TEMPS));
  const d = t - i * TEMPS;
  return (
    <AbsoluteFill>
      <Nuit />
      <Centre>
        <svg width={760} height={760} style={{ position: "absolute", top: 490, rotate: "-90deg" }}>
          <circle cx={380} cy={380} r={350} fill="none" stroke="rgba(255,255,255,.16)" strokeWidth={22} />
          <circle
            cx={380}
            cy={380}
            r={350}
            fill="none"
            stroke={ROSE}
            strokeWidth={22}
            strokeLinecap="round"
            pathLength={1}
            strokeDasharray={1}
            strokeDashoffset={1 - Math.min(1, t / MESURE)}
          />
        </svg>
        <div
          style={{
            fontSize: i === 0 ? 220 : 480,
            fontWeight: 900,
            letterSpacing: -8,
            lineHeight: 1,
            transform: `scale(${interpolate(d, [0, 0.3], [i === 0 ? 1 : 1.5, 1], { ...clamp, easing: Easing.out(Easing.cubic) })})`,
          }}
        >
          {["2026", "3", "2", "1"][i]}
        </div>
      </Centre>
    </AbsoluteFill>
  );
};

const Bonne: FC = () => {
  const t = useT();
  return (
    <AbsoluteFill>
      <Nuit />
      <Feux
        feux={[
          { t: 0, x: 540, y: 560, r: 560, c: OR },
          { t: TEMPS * 2, x: 230, y: 420, r: 340, c: ROSE },
          { t: TEMPS * 3, x: 860, y: 380, r: 360, c: PALE },
          { t: TEMPS * 4, x: 560, y: 330, r: 420, c: OR },
          { t: TEMPS * 5.5, x: 250, y: 1480, r: 340, c: PALE },
          { t: TEMPS * 6, x: 850, y: 1440, r: 380, c: ROSE },
        ]}
      />
      <Centre>
        <div style={{ ...pop(t, 0.05), fontSize: 128, fontWeight: 900, letterSpacing: -4, lineHeight: 1 }}>Bonne année</div>
        <div
          style={{
            ...pop(t, TEMPS / 2, 2.2),
            fontSize: 350,
            fontWeight: 900,
            letterSpacing: -14,
            lineHeight: 1.05,
            color: OR,
            textShadow: "0 12px 50px rgba(255,140,60,.55)",
          }}
        >
          2027
        </div>
        <div style={{ ...pop(t, MESURE), marginTop: 50, display: "flex", alignItems: "center", gap: 30, fontSize: 64, fontWeight: 800 }}>
          <Img src={staticFile("zola-icon.png")} style={{ width: 120, height: 120, borderRadius: 30 }} />
          Zola Rencontres
        </div>
      </Centre>
    </AbsoluteFill>
  );
};

const Coeur: FC<{ taille: number; style?: CSSProperties }> = ({ taille, style }) => (
  <svg width={taille} height={taille} viewBox="0 0 24 24" fill={ROSE} style={style}>
    <path d="M12 21.2C5.3 15.9 2 12.6 2 8.6 2 5.6 4.3 3.3 7.2 3.3c1.9 0 3.7 1 4.8 2.6 1.1-1.6 2.9-2.6 4.8-2.6 2.9 0 5.2 2.3 5.2 5.3 0 4-3.3 7.3-10 12.6Z" />
  </svg>
);

const Question: FC = () => {
  const t = useT();
  const k = interpolate(t, [0, 0.55], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  const bat = TEMPS * 3;
  const photo = (cote: 1 | -1, nom: string, pos: string) => (
    <div
      style={{
        position: "absolute",
        top: 190,
        left: 540 + cote * (232 + (1 - k) * 700) - 250,
        width: 500,
        height: 700,
        borderRadius: 56,
        overflow: "hidden",
        border: "12px solid #fff",
        rotate: `${cote * (5 + (1 - k) * 12)}deg`,
        boxShadow: "0 40px 90px rgba(0,0,0,.5)",
      }}
    >
      <Img
        src={staticFile(`explicative/personnes/${nom}.jpg`)}
        style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: pos, scale: `${1.08 + t * 0.015}` }}
      />
    </div>
  );
  return (
    <AbsoluteFill>
      <Nuit />
      {photo(-1, "yannick", "50% 20%")}
      {photo(1, "grace", "50% 30%")}
      <div
        style={{
          position: "absolute",
          left: 430,
          top: 700,
          width: 220,
          height: 220,
          borderRadius: 110,
          background: "#fff",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          boxShadow: "0 20px 50px rgba(0,0,0,.4)",
          ...pop(t, 0.5, 2.4),
        }}
      >
        <Coeur taille={130} style={{ scale: `${1 + 0.1 * Math.max(0, Math.sin((t / TEMPS) * Math.PI * 2))}`, marginTop: 8 }} />
      </div>
      <div
        style={{ position: "absolute", top: 1010, left: 70, right: 70, textAlign: "center", color: "#fff", fontWeight: 900, letterSpacing: -3, lineHeight: 1.08 }}
      >
        <div style={{ ...pop(t, TEMPS), fontSize: 96 }}>Et si 2027 était<br />l’année</div>
        <div style={{ ...pop(t, bat), fontSize: 104, color: OR, marginTop: 14 }}>de ta rencontre ?</div>
      </div>
    </AbsoluteFill>
  );
};

const Titre: FC<{ children: ReactNode }> = ({ children }) => {
  const t = useT();
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", inset: "0 0 auto", height: 500, background: "linear-gradient(180deg, #13060f 74%, rgba(19,6,15,0))" }} />
      <div
        style={{
          ...pop(t, 0.05, 1.2),
          position: "absolute",
          top: 180,
          left: 80,
          right: 80,
          textAlign: "center",
          fontSize: 82,
          lineHeight: 1.08,
          fontWeight: 900,
          letterSpacing: -2.5,
          color: "#fff",
          textWrap: "balance",
        }}
      >
        {children}
      </div>
    </AbsoluteFill>
  );
};

// La voix : « Découvre des profils près de chez toi. Tu aimes ? Mets un cœur. »
const AIME = 2.6;
const Profils: FC = () => {
  const t = useT();
  const part = interpolate(t, [AIME + 1.15, AIME + 1.75], [0, 1], { ...clamp, easing: Easing.in(Easing.quad) });
  return (
    <AbsoluteFill>
      <Nuit />
      <Annote
        plans={[
          { t: 0, x: 195, y: 420, zoom: 1.62 },
          { t: AIME - 0.3, x: 195, y: 480, zoom: 1.8 },
        ]}
        notes={[
          { t: 0.8, fin: AIME - 0.1, zone: { x: 75, y: 622, l: 140, h: 34 }, texte: "Près de chez toi", a: { x: 640, y: 1010 } },
          { t: AIME + 0.3, fin: AIME + 1.3, zone: { x: 276, y: 714, l: 84, h: 84 }, texte: "J’aime", a: { x: 820, y: 1080 } },
        ]}
      >
        <Capture nom="deck2" />
        <AbsoluteFill style={{ transform: `translateX(${part * 118}%) rotate(${part * 14}deg)` }}>
          <Capture nom="deck" />
        </AbsoluteFill>
      </Annote>
      <Titre>Découvre des profils près de chez toi</Titre>
    </AbsoluteFill>
  );
};

const Bulle: FC<{ d: number; moi?: boolean; children: ReactNode }> = ({ d, moi, children }) => {
  const t = useT();
  return (
    <div
      style={{
        ...pop(t, d, 1.5),
        transformOrigin: moi ? "100% 100%" : "0 100%",
        alignSelf: moi ? "flex-end" : "flex-start",
        maxWidth: 800,
        padding: "34px 46px",
        borderRadius: 54,
        [moi ? "borderBottomRightRadius" : "borderBottomLeftRadius"]: 14,
        background: moi ? `linear-gradient(135deg, ${ROSE}, #ff6036)` : "#fff",
        color: moi ? "#fff" : "#101113",
        fontSize: 56,
        fontWeight: 700,
        lineHeight: 1.22,
        textAlign: "left",
        boxShadow: "0 18px 44px rgba(0,0,0,.35)",
      }}
    >
      {children}
    </div>
  );
};

const Match: FC = () => {
  const t = useT();
  const disc = TEMPS * 3;
  const k = interpolate(t, [disc, disc + 0.4], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const carte = (nom: string, cote: 1 | -1, pos: string) => (
    <Img
      src={staticFile(`explicative/personnes/${nom}.jpg`)}
      style={{
        width: 330,
        height: 430,
        objectFit: "cover",
        objectPosition: pos,
        borderRadius: 44,
        border: "10px solid #fff",
        rotate: `${cote * 7}deg`,
        margin: "0 -26px",
        boxShadow: "0 30px 70px rgba(0,0,0,.5)",
      }}
    />
  );
  return (
    <AbsoluteFill>
      <Nuit />
      <Feux
        feux={[
          { t: 0.1, x: 260, y: 420, r: 420, c: ROSE },
          { t: 0.35, x: 830, y: 480, r: 420, c: OR },
          { t: MESURE * 1.4, x: 540, y: 300, r: 420, c: PALE },
        ]}
      />
      <div style={{ position: "absolute", left: 0, right: 0, top: 560 - 370 * k, display: "flex", flexDirection: "column", alignItems: "center", scale: `${1 - 0.22 * k}` }}>
        <div style={{ ...pop(t, 0), display: "flex" }}>
          {carte("yannick", -1, "50% 20%")}
          {carte("grace", 1, "50% 30%")}
        </div>
        <div style={{ ...pop(t, 0.15), marginTop: 50, fontSize: 112, fontWeight: 900, letterSpacing: -4, color: "#fff" }}>C’est un match !</div>
      </div>
      <div style={{ position: "absolute", top: 900, left: 70, right: 70, display: "flex", flexDirection: "column", gap: 34 }}>
        <Bulle d={disc + 0.35} moi>
          Bonne année Grâce ! 🎉
        </Bulle>
        <Bulle d={disc + 0.35 + TEMPS * 2}>Bonne année Yannick ! Mon vœu, c’est un café avec toi 😊</Bulle>
      </div>
    </AbsoluteFill>
  );
};

const Voeux: FC = () => {
  const t = useT();
  return (
    <AbsoluteFill>
      <Nuit />
      <Feux
        feux={[
          { t: 0, x: 860, y: 420, r: 340, c: PALE },
          { t: TEMPS * 2, x: 220, y: 520, r: 360, c: OR },
          { t: TEMPS * 4, x: 820, y: 1420, r: 420, c: ROSE },
        ]}
      />
      <Centre style={{ fontWeight: 900, letterSpacing: -4, lineHeight: 1.12 }}>
        <div style={{ ...pop(t, 0), fontSize: 60, letterSpacing: -1, fontWeight: 700, marginBottom: 40 }}>On te souhaite</div>
        <div style={{ ...pop(t, 0.1), fontSize: 150 }}>la santé</div>
        <div style={{ ...pop(t, TEMPS * 2), fontSize: 150 }}>la joie</div>
        <div style={{ ...pop(t, TEMPS * 4), fontSize: 142, color: OR }}>
          et une belle
          <br />
          rencontre
        </div>
      </Centre>
    </AbsoluteFill>
  );
};

// La voix : « Zola Rencontres. C'est gratuit, à Kinshasa comme à Brazzaville.
// Télécharge Zola sur Google Play ! »
const Appel: FC = () => {
  const t = useT();
  const dl = 4.75;
  const pulse = t > dl + 0.5 ? 1 + 0.035 * Math.sin((t - dl - 0.5) * 7) : 1;
  return (
    <AbsoluteFill style={{ background: `linear-gradient(160deg, ${ROSE} 0%, #ff6036 100%)` }}>
      <Feux
        feux={[
          { t: 0, x: 180, y: 300, r: 330, c: "#ffe9b8" },
          { t: TEMPS * 2, x: 900, y: 380, r: 330, c: "#fff" },
          { t: dl, x: 170, y: 620, r: 360, c: "#ffe9b8" },
          { t: dl + 0.5, x: 920, y: 560, r: 360, c: "#fff" },
          { t: dl + 1.3, x: 540, y: 260, r: 380, c: "#ffe9b8" },
        ]}
      />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 250, color: "#fff", textAlign: "center" }}>
        <div style={pop(t, 0)}>
          <Empreinte taille={230} couleur="#fff" epaisseur={2.1} />
        </div>
        <div style={{ ...pop(t, 0.2), marginTop: 30, fontWeight: 900, fontSize: 120, lineHeight: 1, letterSpacing: -3 }}>
          Zola
          <br />
          Rencontres
        </div>
        <div style={{ ...pop(t, 1.35), marginTop: 54, background: "#fff", color: ROSE, fontWeight: 900, fontSize: 76, padding: "18px 60px", borderRadius: 999 }}>
          C’est gratuit
        </div>
        <div style={{ ...pop(t, 2.7), marginTop: 40, fontWeight: 800, fontSize: 54 }}>Kinshasa · Brazzaville</div>
        <div style={{ ...pop(t, dl), marginTop: 40 }}>
          <Img src={staticFile("badges/google-play.png")} style={{ height: 210, display: "block", transform: `scale(${pulse})` }} />
        </div>
        <div style={{ ...pop(t, dl + 0.3), marginTop: 26, fontWeight: 900, fontSize: 62 }}>Bonne année 2027 !</div>
        <div style={{ marginTop: 34, color: "rgba(255,255,255,.92)", fontWeight: 700, fontSize: 32 }}>Réservé aux personnes majeures (18 ans et plus)</div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// Début de chaque scène, en mesures.
const SCENES: [FC, number][] = [
  [Rebours, 0],
  [Bonne, 1],
  [Question, 3],
  [Profils, 4.5],
  [Match, 6.5],
  [Voeux, 8.5],
  [Appel, 10],
];
export const DUREE_NOUVEL_AN = 31.2;

export const PubNouvelAn: FC<{ son: string }> = ({ son }) => {
  const { fps } = useVideoConfig();
  const a = (m: number) => Math.round(m * MESURE * fps);
  return (
    <AbsoluteFill style={{ fontFamily: montserrat, backgroundColor: "#13060f" }}>
      {SCENES.map(([Scene, m], i) => {
        const fin = SCENES[i + 1] ? a(SCENES[i + 1][1]) : Math.round(DUREE_NOUVEL_AN * fps);
        return (
          <Sequence key={m} from={a(m)} durationInFrames={fin - a(m)} name={Scene.name}>
            <Scene />
          </Sequence>
        );
      })}
      {son && <Audio src={staticFile(son)} />}
    </AbsoluteFill>
  );
};
