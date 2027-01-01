import { AbsoluteFill, random, useCurrentFrame, useVideoConfig } from "remotion";

// Feux d'artifice en SVG, entièrement calculés : le rendu est identique à
// chaque fois. Instants relatifs au début de la scène.
export type Feu = { t: number; x: number; y: number; r: number; c: string };

const VIE = 1.9;

export const Feux: React.FC<{ feux: Feu[] }> = ({ feux }) => {
  const t = useCurrentFrame() / useVideoConfig().fps;
  return (
    <AbsoluteFill>
      <svg width={1080} height={1920} strokeLinecap="round" fill="none">
        {feux.map((f, i) => {
          const d = t - f.t;
          // La fusée monte pendant 0,4 s avant l'éclat.
          if (d > -0.4 && d < 0) {
            const k = 1 + d / 0.4;
            const y = f.y + (1 - k) ** 2 * 700;
            return <path key={i} d={`M${f.x} ${y}v${60 * (1 - k) + 14}`} stroke="#ffe9b8" strokeWidth={7} opacity={k} />;
          }
          if (d < 0 || d > VIE) return null;
          const pos = (a: number, v: number, s: number) => {
            const e = f.r * v * (1 - Math.exp(-3.4 * Math.max(0, s)));
            return [f.x + Math.cos(a) * e, f.y + Math.sin(a) * e + 95 * Math.max(0, s) ** 2];
          };
          const o = Math.min(1, (VIE - d) / 1.1);
          return (
            <g key={i}>
              {d < 0.25 && <circle cx={f.x} cy={f.y} r={60 + d * 900} fill="#fff" opacity={(0.25 - d) * 1.8} />}
              {Array.from({ length: 54 }, (_, p) => {
                const a = (p / 54) * Math.PI * 2 + random(`a${i}-${p}`) * 0.12;
                const v = p % 3 === 0 ? 0.55 : 0.85 + random(`v${i}-${p}`) * 0.25;
                const [x1, y1] = pos(a, v, d - 0.11);
                const [x2, y2] = pos(a, v, d);
                const scintille = d > 0.9 && random(`s${i}-${p}-${Math.floor(t * 15)}`) < 0.4 ? 0.25 : 1;
                const ligne = `M${x1} ${y1}L${x2} ${y2}`;
                return (
                  <g key={p} opacity={o * scintille}>
                    <path d={ligne} stroke={f.c} strokeWidth={18} opacity={0.22} />
                    <path d={ligne} stroke={p % 3 === 0 ? "#fff" : f.c} strokeWidth={7} />
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>
    </AbsoluteFill>
  );
};
