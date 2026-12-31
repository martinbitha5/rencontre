import { AbsoluteFill, Easing, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";

// Un vrai écran de l'app dans un téléphone, filmé par une « caméra » qui se
// rapproche de ce que la voix explique, avec des annotations (cercle, flèche,
// étiquette). Toutes les positions sont données en points de l'app
// (390 x 844), donc lisibles directement sur une capture.

export const ROSE = "#fd267a";
export const NOIR = "#101113";
export const LARGEUR = 390;
export const HAUTEUR = 844;
// Point de l'image où la caméra amène ce qu'elle vise.
const CIBLE = { x: 540, y: 930 };

export type Plan = { t: number; x: number; y: number; zoom: number };
export type Note = {
  t: number;
  fin?: number;
  // Zone entourée, en points de l'app : centre, largeur, hauteur, rayon.
  // Sans zone, l'étiquette s'affiche seule.
  zone?: { x: number; y: number; l: number; h: number; r?: number };
  texte: string;
  // Centre de l'étiquette, en pixels de la vidéo.
  a: { x: number; y: number };
};

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const doux = Easing.bezier(0.65, 0, 0.2, 1);

const useCamera = (plans: Plan[]) => {
  const t = useCurrentFrame() / useVideoConfig().fps;
  let c = plans[0];
  for (const p of plans.slice(1)) {
    const k = interpolate(t, [p.t, p.t + 0.7], [0, 1], { ...clamp, easing: doux });
    c = { t: 0, x: c.x + (p.x - c.x) * k, y: c.y + (p.y - c.y) * k, zoom: c.zoom + (p.zoom - c.zoom) * k };
  }
  return c;
};

const Etiquette: React.FC<{ note: Note; cam: Plan }> = ({ note, cam }) => {
  const { fps } = useVideoConfig();
  const t = useCurrentFrame() / fps - note.t;
  const reste = note.fin === undefined ? 1 : interpolate(t + note.t, [note.fin - 0.2, note.fin], [1, 0], clamp);
  if (t < 0 || reste === 0) return null;
  const z = cam.zoom;
  const zone = note.zone ?? { x: 0, y: 0, l: 0, h: 0 };
  const cx = CIBLE.x + (zone.x - cam.x) * z;
  const cy = CIBLE.y + (zone.y - cam.y) * z;
  const l = zone.l * z;
  const h = zone.h * z;
  const rayon = Math.min((zone.r ?? 999) * z, l / 2, h / 2);
  const trace = interpolate(t, [0, 0.45], [1, 0], { ...clamp, easing: Easing.out(Easing.cubic) });
  const fleche = interpolate(t, [0.25, 0.6], [1, 0], { ...clamp, easing: Easing.out(Easing.cubic) });
  const pop = interpolate(t, [0.2, 0.55], [0.6, 1], { ...clamp, easing: Easing.out(Easing.back(2)) });
  // La flèche part du bord de l'étiquette et s'arrête juste avant la zone.
  const bas = note.a.y > cy;
  const depart = { x: note.a.x, y: note.a.y + (bas ? -52 : 52) };
  const arrivee = { x: cx + (note.a.x - cx) * 0.12, y: cy + (bas ? 1 : -1) * (h / 2 + 20) };
  const ctrl = { x: depart.x, y: (depart.y + arrivee.y) / 2 };
  const angle = Math.atan2(arrivee.y - ctrl.y, arrivee.x - ctrl.x);
  const aile = (s: number) =>
    `M${arrivee.x} ${arrivee.y}L${arrivee.x - 32 * Math.cos(angle + s)} ${arrivee.y - 32 * Math.sin(angle + s)}`;
  const chemin = `M${depart.x} ${depart.y}Q${ctrl.x} ${ctrl.y} ${arrivee.x} ${arrivee.y}`;

  return (
    <AbsoluteFill style={{ opacity: reste }}>
      {note.zone && (
        <svg
          width={1080}
          height={1920}
          fill="none"
          strokeLinecap="round"
          style={{ filter: "drop-shadow(0 4px 10px rgba(0,0,0,.35))" }}
        >
          <rect
            x={cx - l / 2}
            y={cy - h / 2}
            width={l}
            height={h}
            rx={rayon}
            stroke="#fff"
            strokeWidth={16}
            pathLength={1}
            strokeDasharray={1}
            strokeDashoffset={trace}
          />
          <rect
            x={cx - l / 2}
            y={cy - h / 2}
            width={l}
            height={h}
            rx={rayon}
            stroke={ROSE}
            strokeWidth={9}
            pathLength={1}
            strokeDasharray={1}
            strokeDashoffset={trace}
          />
          {t > 0.25 &&
            [
              ["#fff", 18],
              [ROSE, 10],
            ].map(([c, e]) => (
              <g key={c} stroke={c as string} strokeWidth={e as number}>
                <path d={chemin} pathLength={1} strokeDasharray={1} strokeDashoffset={fleche} />
                {t > 0.52 && <path d={aile(0.55) + aile(-0.55)} />}
              </g>
            ))}
        </svg>
      )}
      <div
        style={{
          position: "absolute",
          left: note.a.x,
          top: note.a.y,
          transform: `translate(-50%, -50%) scale(${pop})`,
          opacity: interpolate(t, [0.2, 0.35], [0, 1], clamp),
          whiteSpace: "nowrap",
          backgroundColor: ROSE,
          color: "#fff",
          fontWeight: 800,
          fontSize: 48,
          letterSpacing: -0.5,
          padding: "20px 38px",
          borderRadius: 28,
          border: "5px solid #fff",
          boxShadow: "0 18px 44px rgba(16,17,19,.35)",
        }}
      >
        {note.texte}
      </div>
    </AbsoluteFill>
  );
};

export const Annote: React.FC<{ children: React.ReactNode; plans: Plan[]; notes: Note[]; entree?: boolean }> = ({
  children,
  plans,
  notes,
  entree = true,
}) => {
  const { fps } = useVideoConfig();
  const t = useCurrentFrame() / fps;
  const cam = useCamera(plans);
  const monte = entree ? interpolate(t, [0, 0.5], [260, 0], { ...clamp, easing: Easing.out(Easing.cubic) }) : 0;
  const z = cam.zoom;
  return (
    <AbsoluteFill>
      <div
        style={{
          position: "absolute",
          left: CIBLE.x - cam.x * z,
          top: CIBLE.y - cam.y * z + monte,
          width: LARGEUR * z,
          height: HAUTEUR * z,
          borderRadius: 42 * z,
          boxShadow: `0 0 0 ${10 * z}px #0b0b0c, 0 0 0 ${11.5 * z}px #3a3a3e, 0 60px 120px rgba(16,17,19,.45)`,
          overflow: "hidden",
          backgroundColor: "#fff",
        }}
      >
        {children}
      </div>
      {notes.map((n) => (
        <Etiquette key={n.texte} note={n} cam={cam} />
      ))}
    </AbsoluteFill>
  );
};

export const Capture: React.FC<{ nom: string; style?: React.CSSProperties }> = ({ nom, style }) => (
  <Img
    src={staticFile(`explicative/${nom}.jpg`)}
    style={{ position: "absolute", inset: 0, width: "100%", height: "100%", ...style }}
  />
);
