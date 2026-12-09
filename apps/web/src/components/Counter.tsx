// Compteur animé du bandeau de chiffres.
//
// Le chiffre lu à la construction est déjà écrit dans la page. Quand le
// bandeau entre à l'écran, il défile de 0 jusqu'à ce chiffre. En parallèle,
// le vrai chiffre du moment est demandé à Supabase : s'il a bougé depuis la
// construction, le compteur repart doucement vers la nouvelle valeur.
import { useEffect, useRef, useState } from 'react';
import { fetchCounter, counterLabel, formatCount } from '../lib/counter.js';

type CounterData = { mode: 'members' | 'waitlist'; count: number };

export default function Counter({ initial }: { initial: CounterData }) {
  const ref = useRef<HTMLElement>(null);
  const [shown, setShown] = useState(initial.count);
  const [label, setLabel] = useState(counterLabel(initial));

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let current = initial.count;
    let target = initial.count;
    let mode = initial.mode;
    let started = false;
    let frame = 0;
    let io: IntersectionObserver | null = null;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

    const paint = (n: number) => {
      current = n;
      setShown(Math.round(n));
    };

    // Rapide au début, ralentit à l'approche du chiffre final.
    const animate = (from: number, to: number, duration: number) => {
      cancelAnimationFrame(frame);
      if (reduce || from === to) return paint(to);
      const t0 = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - t0) / duration);
        paint(from + (to - from) * (1 - Math.pow(1 - t, 3)));
        if (t < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    };

    const start = () => {
      if (started) return;
      started = true;
      animate(0, target, 1800);
    };

    if (!reduce && 'IntersectionObserver' in window) {
      paint(0);
      io = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          start();
        }
      }, { threshold: 0.5 });
      io.observe(el);
    } else {
      started = true;
    }

    let alive = true;
    fetchCounter()
      .then((live: CounterData) => {
        if (!alive) return;
        if (live.mode !== mode || live.count !== target) {
          mode = live.mode;
          setLabel(counterLabel(live));
        }
        if (live.count === target) return;
        target = live.count;
        // Bandeau pas encore vu : la valeur fraîche servira au défilement.
        if (started) animate(current, target, 900);
      })
      .catch(() => { /* hors ligne : le chiffre de la construction reste */ });

    return () => { alive = false; io?.disconnect(); cancelAnimationFrame(frame); };
  }, [initial.count, initial.mode]);

  return (
    <div className="figure"><b id="counter" ref={ref}>{formatCount(shown)}</b><span id="counter-label">{label}</span></div>
  );
}
