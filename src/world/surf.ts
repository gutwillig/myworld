import { create } from "zustand";
import { DOCK, SHORE } from "@/grid/archipelago";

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

/** Highest a wave may stand beside the pier: just under its planks. */
export const PIER_CLEARANCE = 0.1;
const DOCK_ALONG = DOCK.tip.x * SHORE.x + DOCK.tip.z * SHORE.z;
/** Where the pier and the moored plane sit along the shore, measured the way SHORE points. */
const CALM = { from: DOCK_ALONG - 0.75, to: DOCK_ALONG + 1.75, ease: 1.2 };

/** Flattens a wave of height `h` near the pier, so it slips under the planks and the plane's floats. */
export function calmByPier(h: number, along: number): number {
  const away = Math.max(CALM.from - along, along - CALM.to, 0);
  const k = Math.min(1, away / CALM.ease);
  return Math.min(h, PIER_CLEARANCE) + Math.max(0, h - PIER_CLEARANCE) * k * k * (3 - 2 * k);
}
