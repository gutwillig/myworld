import { create } from "zustand";

/** Today's waves at El Porto. Null until we know; the sea then rolls at a typical size, unlabelled. */
export type Surf = { ft: number; seconds: number | null };
export const useSurf = create<{ surf: Surf | null }>(() => ({ surf: null }));

export const TYPICAL_FT = 2.5;

let asked = false;
export function loadSurf(): void {
  if (asked) return;
  asked = true;
  fetch("/api/surf")
    .then((r) => (r.ok ? r.json() : null))
    .then((d: Partial<Surf> | null) => {
      if (typeof d?.ft === "number" && d.ft >= 0) useSurf.setState({ surf: { ft: d.ft, seconds: d.seconds ?? null } });
    })
    .catch(() => {});
}

/** "2–3 ft", the way a surfer would say it. */
export function surfRange(ft: number): string {
  if (ft < 1) return "Under 1 ft";
  const lo = Math.floor(ft);
  return `${lo}\u2013${lo + 1} ft`;
}

/** Height of a breaking wave in the scene. Real size would be invisible, and a big day mustn't swamp the dock. */
export const waveHeight = (ft: number): number => 0.05 + 0.26 * (1 - Math.exp(-Math.max(0, ft) / 4));
