import { useEffect, useRef } from "react";
import { ARRIVAL_SECONDS, FLY, arrivalFrame, useFx } from "@/world/fx";
import { setLabelsHidden } from "@/world/SceneLabel";
import styles from "./flyin.module.css";

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Small clouds that stream past the plane: angle on screen, start offset (s), size. */
const PUFFS = [
  { angle: -0.5, offset: 0, size: 1 },
  { angle: 2.6, offset: 0.35, size: 0.8 },
  { angle: 0.9, offset: 0.7, size: 1.2 },
  { angle: -2.2, offset: 1.0, size: 0.9 },
  { angle: 1.9, offset: 1.3, size: 1.1 },
  { angle: -1.2, offset: 1.6, size: 0.85 },
  { angle: 0.2, offset: 1.9, size: 1 },
  { angle: 3.0, offset: 2.25, size: 0.9 },
];
const PUFF_LIFE = 1.4;

/**
 * The fly-in's screen layer: clouds streaming past in the sky, the cloud bank the plane punches
 * through, and a Skip button. Scene labels stay hidden until the map view takes over.
 */
export function FlyInOverlay() {
  const wall = useRef<HTMLDivElement>(null);
  const puffs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    setLabelsHidden(true);
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const { arrival } = useFx.getState();
      if (!arrival) return;
      const { p } = arrivalFrame(arrival, performance.now());
      const t = p * ARRIVAL_SECONDS;
      if (wall.current) {
        const thick = smooth(FLY.cloudIn, FLY.cloudFull, p) * (1 - smooth(FLY.reveal + 0.02, FLY.cloudOut, p));
        wall.current.style.opacity = String(thick);
        wall.current.style.transform = `scale(${1 + p * 1.6})`;
      }
      // Wisps: thicker going into the cloud, a few trailing out of it, none once the island is close.
      const envelope = smooth(0, 0.03, p) * (1 - smooth(FLY.cloudOut, FLY.cloudOut + 0.08, p));
      PUFFS.forEach((puff, i) => {
        const el = puffs.current[i];
        if (!el) return;
        const life = (((t + puff.offset) % PUFF_LIFE) + PUFF_LIFE) % PUFF_LIFE / PUFF_LIFE;
        const reach = life * life;
        const x = Math.cos(puff.angle) * reach * 70;
        const y = Math.sin(puff.angle) * reach * 55;
        const scale = puff.size * (0.25 + reach * 3.2);
        el.style.transform = `translate(-50%, -50%) translate(${x}vmax, ${y}vmax) scale(${scale})`;
        el.style.opacity = String(Math.sin(Math.PI * life) * 0.9 * envelope);
      });
      if (p >= FLY.thirdPerson) setLabelsHidden(false);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      setLabelsHidden(false);
    };
  }, []);

  return (
    <div className={styles.layer} aria-hidden>
      {PUFFS.map((_, i) => (
        <div
          key={i}
          className={styles.puff}
          ref={(el) => {
            puffs.current[i] = el;
          }}
        />
      ))}
      <div ref={wall} className={styles.wall} />
      <button type="button" className={styles.skip} onClick={() => useFx.getState().endArrival(false)}>
        Skip
      </button>
    </div>
  );
}
