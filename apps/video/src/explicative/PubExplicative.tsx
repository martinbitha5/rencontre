import type { CSSProperties, ReactNode } from "react";
import { AbsoluteFill, Audio, Easing, Img, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { montserrat } from "../playstore/police";
import { Empreinte } from "../pub/components/Empreinte";
import { Annote, Capture, HAUTEUR, NOIR, ROSE } from "./Annote";
import { BLOCS, DUREE } from "./minutage";

// Pub explicative, 1080x1920, avec voix off, musique et sous-titres. Chaque
// fonction est montrée sur un vrai écran de l'app et annotée.

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const FLAMME = `linear-gradient(160deg, ${ROSE} 0%, #ff6036 100%)`;

const useT = () => useCurrentFrame() / useVideoConfig().fps;
// Instant d'un sous-titre, relatif au début de sa scène.
const inst = (bloc: number, i: number) => BLOCS[bloc].sousTitres[i].t - BLOCS[bloc].debut;

const Titre: React.FC<{ children: ReactNode; numero: number }> = ({ children, numero }) => {
  const t = useT();
  const k = interpolate(t, [0.05, 0.45], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  return (
    <AbsoluteFill>
      <div
        style={{
          position: "absolute",
          inset: "0 0 auto",
          height: 470,
          background: "linear-gradient(180deg, #fff1f5 78%, rgba(255,241,245,0))",
        }}
      />
      <div
        style={{
          position: "absolute",
          top: 190,
          left: 90,
          right: 90,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 28,
          opacity: k,
          transform: `translateY(${(1 - k) * -40}px)`,
        }}
      >
        <div
          style={{
            flex: "none",
            width: 96,
            height: 96,
            borderRadius: 48,
            background: FLAMME,
            color: "#fff",
            fontSize: 54,
            fontWeight: 900,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {numero}
        </div>
        <div style={{ fontSize: 70, lineHeight: 1.08, fontWeight: 900, letterSpacing: -2, color: NOIR, textWrap: "balance" }}>
          {children}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const FondClair: React.FC = () => <AbsoluteFill style={{ background: "linear-gradient(180deg, #fff1f5 0%, #ffd3e1 100%)" }} />;

const Accroche: React.FC = () => {
  const t = useT();
  const s2 = inst(0, 1);
  // Elle occupe tout l'écran, puis lui laisse la moitié du bas.
  const k = interpolate(t, [s2 - 0.15, s2 + 0.35], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const texte: CSSProperties = {
    position: "absolute",
    left: 80,
    right: 80,
    fontSize: 92,
    lineHeight: 1.05,
    fontWeight: 900,
    letterSpacing: -2.5,
    color: "#fff",
    textShadow: "0 6px 30px rgba(0,0,0,.55)",
  };
  const photo: CSSProperties = { width: "100%", height: "100%", objectFit: "cover" };
  const voile = <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(16,17,19,0) 40%, rgba(16,17,19,.75) 100%)" }} />;
  return (
    <AbsoluteFill style={{ backgroundColor: NOIR }}>
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 960, overflow: "hidden" }}>
        <Img
          src={staticFile("explicative/personnes/yannick.jpg")}
          style={{ ...photo, objectPosition: "50% 8%", transform: `scale(${1 + t * 0.012})` }}
        />
        {voile}
        <div style={{ ...texte, bottom: 150, fontSize: 80 }}>ou juste à rencontrer du monde ?</div>
      </div>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 0,
          height: 1920 - 960 * k,
          overflow: "hidden",
          borderBottom: k > 0 ? "12px solid #fff" : undefined,
        }}
      >
        <Img
          src={staticFile("explicative/personnes/grace.jpg")}
          style={{ ...photo, objectPosition: "50% 30%", transform: `scale(${1.1 - t * 0.02})` }}
        />
        {voile}
        <div style={{ ...texte, bottom: 420 - 340 * k }}>Tu cherches une relation sérieuse,</div>
      </div>
    </AbsoluteFill>
  );
};

const Marque: React.FC = () => {
  const t = useT();
  const k = interpolate(t, [0.35, 0.8], [0, 1], { ...clamp, easing: Easing.out(Easing.back(1.6)) });
  return (
    <AbsoluteFill style={{ background: FLAMME, alignItems: "center", justifyContent: "center", paddingBottom: 200 }}>
      <Empreinte taille={360} couleur="#fff" epaisseur={2} depart={0} dureeTrait={18} decalage={2} />
      <div style={{ marginTop: 40, fontSize: 210, fontWeight: 900, letterSpacing: 10, color: "#fff", transform: `scale(${k})` }}>
        ZOLA
      </div>
      <div
        style={{
          fontSize: 58,
          fontWeight: 700,
          color: "#fff",
          textAlign: "center",
          opacity: interpolate(t, [0.8, 1.2], [0, 1], clamp),
        }}
      >
        L'app de rencontre
        <br />
        des Congolais
      </div>
    </AbsoluteFill>
  );
};

const Tampon: React.FC<{ texte: string; couleur: string; style: CSSProperties }> = ({ texte, couleur, style }) => (
  <div
    style={{
      position: "absolute",
      top: "24%",
      padding: "10px 34px",
      border: `12px solid ${couleur}`,
      borderRadius: 26,
      color: couleur,
      fontSize: 92,
      fontWeight: 900,
      ...style,
    }}
  >
    {texte}
  </div>
);

// Écran qui monte par-dessus le précédent.
const Glisse: React.FC<{ nom: string; de: number }> = ({ nom, de }) => {
  const t = useT();
  const opt = { ...clamp, easing: Easing.inOut(Easing.cubic) };
  const k = interpolate(t, [de, de + 0.35], [0, 1], opt);
  return (
    <AbsoluteFill style={{ transform: `translateY(${(1 - k) * 101}%)` }}>
      <Capture nom={nom} />
    </AbsoluteFill>
  );
};

const Filtres: React.FC = () => {
  const t = useT();
  const ville = inst(2, 1);
  const age = ville + 0.6;
  const but = inst(2, 2);
  const defile = interpolate(t, [but - 0.1, but + 0.35], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  return (
    <AbsoluteFill>
      <FondClair />
      <Annote
        plans={[
          { t: 0, x: 195, y: 180, zoom: 1.75 },
          { t: 0.85, x: 195, y: 290, zoom: 1.95 },
          { t: but - 0.1, x: 195, y: 340, zoom: 2 },
        ]}
        notes={[
          { t: 0.25, fin: 1, zone: { x: 361, y: 27, l: 40, h: 40 }, texte: "Appuie ici", a: { x: 640, y: 830 } },
          { t: ville, fin: but - 0.05, zone: { x: 195, y: 163, l: 364, h: 114, r: 14 }, texte: "Ta ville", a: { x: 320, y: 905 } },
          { t: age, fin: but - 0.05, zone: { x: 195, y: 430, l: 364, h: 104, r: 14 }, texte: "L'âge", a: { x: 780, y: 985 } },
          { t: but + 0.4, zone: { x: 195, y: 371, l: 366, h: 280, r: 14 }, texte: "Ce que tu recherches", a: { x: 540, y: 1390 } },
        ]}
      >
        <Capture nom="deck" />
        <Glisse nom="filtres" de={0.85} />
        {/* Défilement : les deux captures montent ensemble sous l'en-tête. */}
        {defile > 0 && (
          <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, top: `${(56 / HAUTEUR) * 100}%`, overflow: "hidden", backgroundColor: "#fff" }}>
            {(["filtres", "filtres2"] as const).map((nom, i) => (
              <Capture
                key={nom}
                nom={nom}
                style={{
                  inset: "auto 0 0",
                  height: `${(HAUTEUR / (HAUTEUR - 56)) * 100}%`,
                  transform: `translateY(${((i - defile) * 330 * 100) / HAUTEUR}%)`,
                  clipPath: `inset(${(56 / HAUTEUR) * 100}% 0 0)`,
                }}
              />
            ))}
          </div>
        )}
      </Annote>
      <Titre numero={1}>Règle tes filtres</Titre>
    </AbsoluteFill>
  );
};

const Decouvrir: React.FC = () => {
  const t = useT();
  const like = inst(3, 1);
  const passe = inst(3, 2);
  const part = (d: number) => interpolate(t, [d, d + 0.55], [0, 1], { ...clamp, easing: Easing.in(Easing.quad) });
  const a = part(passe - 0.65);
  const b = part(passe + 0.75);
  return (
    <AbsoluteFill>
      <FondClair />
      <Annote
        plans={[
          { t: 0, x: 195, y: 400, zoom: 1.62 },
          { t: like, x: 195, y: 470, zoom: 1.65 },
        ]}
        notes={[
          { t: 0.6, fin: like, zone: { x: 75, y: 622, l: 140, h: 34 }, texte: "Près de chez toi", a: { x: 640, y: 1040 } },
          { t: like + 0.45, fin: passe - 0.6, zone: { x: 276, y: 714, l: 84, h: 84 }, texte: "J'aime", a: { x: 850, y: 1130 } },
          { t: passe - 0.05, fin: passe + 0.95, zone: { x: 109, y: 714, l: 76, h: 76 }, texte: "Je passe", a: { x: 250, y: 1010 } },
        ]}
      >
        <Capture nom="deck3" />
        <AbsoluteFill style={{ transform: `translateX(${-b * 118}%) rotate(${-b * 14}deg)` }}>
          <Capture nom="deck2" />
          <Tampon texte="NON" couleur="#fff" style={{ right: "10%", rotate: "12deg", opacity: Math.min(1, b * 6) }} />
        </AbsoluteFill>
        <AbsoluteFill style={{ transform: `translateX(${a * 118}%) rotate(${a * 14}deg)` }}>
          <Capture nom="deck" />
          <Tampon texte="J'AIME" couleur="#3ddc84" style={{ left: "10%", rotate: "-12deg", opacity: Math.min(1, a * 6) }} />
        </AbsoluteFill>
      </Annote>
      <Titre numero={2}>Découvre des profils</Titre>
    </AbsoluteFill>
  );
};

// Historique : revoir les profils recalés et changer d'avis.
const Historique: React.FC = () => {
  const liste = inst(4, 1) - 0.25;
  const avis = inst(4, 2);
  return (
    <AbsoluteFill>
      <FondClair />
      <Annote
        plans={[
          { t: 0, x: 195, y: 180, zoom: 1.75 },
          { t: liste, x: 195, y: 260, zoom: 2 },
          { t: avis - 0.2, x: 195, y: 650, zoom: 1.9 },
        ]}
        notes={[
          { t: 0.15, fin: liste + 0.05, zone: { x: 325, y: 27, l: 40, h: 40 }, texte: "Reviens en arrière", a: { x: 600, y: 830 } },
          { t: liste + 0.55, fin: avis - 1.05, zone: { x: 195, y: 245, l: 366, h: 236, r: 14 }, texte: "Tes profils recalés", a: { x: 540, y: 1290 } },
          { t: avis - 1, fin: avis - 0.1, zone: { x: 54, y: 345, l: 92, h: 26, r: 8 }, texte: "Gardés 7 jours", a: { x: 540, y: 1290 } },
          { t: avis + 0.3, zone: { x: 234, y: 784, l: 84, h: 84 }, texte: "Finalement, j'aime", a: { x: 540, y: 960 } },
        ]}
      >
        <Capture nom="deck" />
        <Glisse nom="historique" de={liste} />
        <Glisse nom="histprofil" de={avis - 0.2} />
      </Annote>
      <Titre numero={3}>Change d'avis</Titre>
    </AbsoluteFill>
  );
};

const Intention: React.FC = () => (
  <AbsoluteFill>
    <FondClair />
    <Annote
      plans={[
        { t: 0, x: 195, y: 420, zoom: 1.75 },
        { t: 0.05, x: 195, y: 400, zoom: 2.1 },
      ]}
      notes={[
        { t: 0.7, zone: { x: 195, y: 328, l: 372, h: 88, r: 24 }, texte: "Tu choisis, tout le monde le voit", a: { x: 540, y: 565 } },
      ]}
    >
      <Capture nom="intention" />
    </Annote>
    <Titre numero={4}>Dis ce que tu cherches</Titre>
  </AbsoluteFill>
);

const Badge: React.FC = () => (
  <AbsoluteFill>
    <FondClair />
    <Annote
      plans={[
        { t: 0, x: 195, y: 440, zoom: 1.75 },
        { t: 0.1, x: 170, y: 560, zoom: 3 },
      ]}
      notes={[{ t: 0.7, zone: { x: 173, y: 585, l: 36, h: 36 }, texte: "Badge bleu = profil vérifié", a: { x: 540, y: 700 } }]}
    >
      <Capture nom="deck" />
    </Annote>
    <Titre numero={5}>Repère les profils vérifiés</Titre>
  </AbsoluteFill>
);

const Ecrire: React.FC = () => (
  <AbsoluteFill>
    <FondClair />
    <Annote
      plans={[
        { t: 0, x: 195, y: 520, zoom: 1.65 },
        { t: 0.7, x: 195, y: 590, zoom: 1.9 },
      ]}
      notes={[
        { t: 0.1, fin: 0.8, zone: { x: 193, y: 714, l: 72, h: 72 }, texte: "Écris", a: { x: 540, y: 1010 } },
        { t: 1.15, zone: { x: 195, y: 784, l: 362, h: 84, r: 30 }, texte: "Sans attendre le match", a: { x: 540, y: 1060 } },
      ]}
    >
      <Capture nom="deck" />
      <Glisse nom="dm" de={0.7} />
    </Annote>
    <Titre numero={6}>Fais le premier pas</Titre>
  </AbsoluteFill>
);

const Activite: React.FC = () => {
  const t = useT();
  const vues = inst(8, 1);
  return (
    <AbsoluteFill>
      <FondClair />
      <Annote
        plans={[{ t: 0, x: 195, y: 230, zoom: 1.9 }]}
        notes={[
          { t: 0.15, fin: vues - 0.05, zone: { x: 195, y: 268, l: 366, h: 238, r: 14 }, texte: "Ils t'ont liké", a: { x: 540, y: 1330 } },
          { t: vues + 0.1, zone: { x: 195, y: 220, l: 370, h: 160, r: 18 }, texte: "Ils ont vu ton profil", a: { x: 540, y: 1200 } },
        ]}
      >
        <Capture nom="likes" />
        <Capture nom="vues" style={{ opacity: interpolate(t, [vues - 0.1, vues + 0.1], [0, 1], clamp) }} />
      </Annote>
      <Titre numero={7}>Vois qui s'intéresse à toi</Titre>
    </AbsoluteFill>
  );
};

const Discuter: React.FC = () => {
  const t = useT();
  const chat = inst(9, 1) - 0.15;
  const fin = BLOCS[9].fin - BLOCS[9].debut;
  const num = inst(9, 2);
  return (
    <AbsoluteFill>
      <FondClair />
      <Annote
        plans={[
          { t: 0, x: 195, y: 380, zoom: 1.75 },
          { t: chat, x: 195, y: 640, zoom: 2.1 },
        ]}
        notes={[
          { t: chat + 0.75, fin: num, zone: { x: 313, y: 814, l: 44, h: 44 }, texte: "Note vocale", a: { x: 740, y: 1080 } },
          { t: chat + 1.35, fin: num, zone: { x: 27, y: 814, l: 44, h: 44 }, texte: "Photo", a: { x: 270, y: 1080 } },
          { t: num + 0.05, fin: fin + 1, texte: "Ton numéro reste privé", a: { x: 540, y: 880 } },
        ]}
      >
        <Capture nom="match" />
        <Capture nom="chat" style={{ opacity: interpolate(t, [chat, chat + 0.3], [0, 1], clamp) }} />
      </Annote>
      <Titre numero={8}>{t < chat ? "C'est un match !" : "Discute librement"}</Titre>
    </AbsoluteFill>
  );
};

const Soiree: React.FC = () => {
  const scan = inst(10, 1);
  const la = inst(10, 2);
  return (
    <AbsoluteFill>
      <FondClair />
      <Annote
        plans={[
          { t: 0, x: 195, y: 180, zoom: 1.75 },
          { t: 0.3, x: 240, y: 130, zoom: 2 },
          { t: la - 0.15, x: 195, y: 270, zoom: 1.8 },
        ]}
        notes={[
          { t: scan - 0.1, fin: la - 0.05, zone: { x: 311, y: 31, l: 44, h: 44 }, texte: "Scanne le code à l'entrée", a: { x: 540, y: 930 } },
          { t: la + 0.35, zone: { x: 195, y: 84, l: 362, h: 60, r: 16 }, texte: "Les gens présents ce soir", a: { x: 540, y: 790 } },
        ]}
      >
        <Capture nom="profil" />
        <Glisse nom="soiree" de={la - 0.15} />
      </Annote>
      <Titre numero={9}>Rencontre en soirée</Titre>
    </AbsoluteFill>
  );
};

const Prive: React.FC = () => {
  const t = useT();
  const inv = inst(11, 1);
  const code = inst(11, 2) - 0.1;
  const k = interpolate(t, [code, code + 0.35], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  const on = interpolate(t, [inv + 0.75, inv + 0.95], [0, 1], clamp);
  return (
    <AbsoluteFill>
      <FondClair />
      <Annote
        plans={[
          { t: 0, x: 195, y: 380, zoom: 1.75 },
          { t: inv - 0.6, x: 195, y: 290, zoom: 2.3 },
          { t: code, x: 195, y: 330, zoom: 2.1 },
        ]}
        notes={[
          {
            t: inv - 0.05,
            fin: code,
            zone: { x: 195, y: 263, l: 350, h: 104, r: 22 },
            texte: "Ton profil sort de Rencontres",
            a: { x: 540, y: 1200 },
          },
          {
            t: code + 0.2,
            zone: { x: 195, y: 443, l: 362, h: 60 },
            texte: "4 chiffres pour ouvrir Zola",
            a: { x: 540, y: 1400 },
          },
        ]}
      >
        <Capture nom="prive" />
        {/* L'interrupteur du mode Invisible, qui s'allume. */}
        <svg viewBox="0 0 390 844" style={{ position: "absolute", inset: 0, opacity: Math.min(1, on * 8) }}>
          <rect x={312} y={253} width={45} height={24} fill="#fff" />
          <rect x={314} y={257} width={40} height={16} rx={8} fill={ROSE} />
          <circle cx={324 + on * 20} cy={265} r={10} fill="#fff" stroke="rgba(0,0,0,.18)" />
        </svg>
        <AbsoluteFill style={{ transform: `translateX(${(1 - k) * 100}%)` }}>
          <Capture nom="verrou" />
        </AbsoluteFill>
      </Annote>
      <Titre numero={10}>Ta vie privée, tes règles</Titre>
    </AbsoluteFill>
  );
};

const Appel: React.FC = () => {
  const t = useT();
  const pop = (d: number) => ({
    opacity: interpolate(t, [d, d + 0.2], [0, 1], clamp),
    transform: `scale(${interpolate(t, [d, d + 0.45], [0.6, 1], { ...clamp, easing: Easing.out(Easing.back(1.7)) })})`,
  });
  const dl = inst(12, 2);
  const pulse = t > dl + 0.6 ? 1 + 0.035 * Math.sin((t - dl - 0.6) * 7) : 1;
  return (
    <AbsoluteFill style={{ background: FLAMME, alignItems: "center", paddingTop: 300 }}>
      <div style={pop(0)}>
        <Empreinte taille={250} couleur="#fff" epaisseur={2.1} />
      </div>
      <div
        style={{
          ...pop(0.1),
          marginTop: 34,
          textAlign: "center",
          color: "#fff",
          fontWeight: 900,
          fontSize: 118,
          lineHeight: 1,
          letterSpacing: -3,
        }}
      >
        Zola
        <br />
        Rencontres
      </div>
      <div
        style={{
          ...pop(1.1),
          marginTop: 60,
          background: "#fff",
          color: ROSE,
          fontWeight: 900,
          fontSize: 76,
          padding: "18px 60px",
          borderRadius: 999,
        }}
      >
        C'est gratuit
      </div>
      <div style={{ ...pop(inst(12, 1)), marginTop: 44, color: "#fff", fontWeight: 800, fontSize: 54 }}>
        Kinshasa · Brazzaville
      </div>
      <div style={{ ...pop(dl), marginTop: 46 }}>
        <Img src={staticFile("badges/google-play.png")} style={{ height: 210, display: "block", transform: `scale(${pulse})` }} />
      </div>
      <div style={{ position: "absolute", bottom: 165, color: "rgba(255,255,255,.9)", fontWeight: 700, fontSize: 32 }}>
        Réservé aux personnes majeures (18 ans et plus)
      </div>
    </AbsoluteFill>
  );
};

const SousTitres: React.FC = () => {
  const t = useT();
  const tous = BLOCS.flatMap((b, i) => b.sousTitres.map((s, j) => ({ ...s, fin: b.sousTitres[j + 1]?.t ?? b.fin, bloc: i })));
  const s = tous.find((x) => t >= x.t && t < x.fin);
  // Les deux premières scènes écrivent déjà la phrase en grand.
  if (!s || s.bloc < 2) return null;
  return (
    <AbsoluteFill style={{ alignItems: "center" }}>
      <div
        style={{
          position: "absolute",
          top: 1580,
          transform: "translateY(-50%)",
          maxWidth: 860,
          textAlign: "center",
          backgroundColor: "rgba(16,17,19,.86)",
          color: "#fff",
          fontWeight: 700,
          fontSize: 46,
          lineHeight: 1.25,
          padding: "20px 36px",
          borderRadius: 26,
          textWrap: "balance",
        }}
      >
        {s.texte}
      </div>
    </AbsoluteFill>
  );
};

const SCENES = [
  Accroche,
  Marque,
  Filtres,
  Decouvrir,
  Historique,
  Intention,
  Badge,
  Ecrire,
  Activite,
  Discuter,
  Soiree,
  Prive,
  Appel,
];

export const PubExplicative: React.FC<{ son: string }> = ({ son }) => {
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill style={{ fontFamily: montserrat, backgroundColor: NOIR }}>
      {SCENES.map((Scene, i) => {
        const de = Math.round(BLOCS[i].debut * fps);
        const a = Math.round((BLOCS[i + 1]?.debut ?? DUREE) * fps);
        return (
          <Sequence key={i} from={de} durationInFrames={a - de} name={Scene.name}>
            <Scene />
          </Sequence>
        );
      })}
      <SousTitres />
      {son && <Audio src={staticFile(son)} />}
    </AbsoluteFill>
  );
};
