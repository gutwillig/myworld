import { create } from "zustand";
import { HUB_FOCUS } from "@/grid/plaza";
import { useFx } from "@/world/fx";

/** off → entering (camera swoops to the doors and through them) → inside (gallery up) → leaving (gallery fades, camera backs out) → off. */
export type MuseumPhase = "off" | "entering" | "inside" | "leaving";

/** The swoop in, the gallery's fade out, and the camera backing out to the town again (ms). */
export const MUSEUM_TIMING = { push: 2600, fadeOut: 380, back: 1300 };

/** With reduced motion there's no swoop: the gallery just fades up. */
export const stillMuseum = (): boolean => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** How far through the swoop the camera is, 0..1. Written by the camera, read by the doors. */
export const museumSwoop = { t: 0 };

type MuseumState = {
  phase: MuseumPhase;
  enter: () => void;
  leave: () => void;
  /** Drops straight to off (the camera already left, e.g. a flight to another world). */
  reset: () => void;
};

let timer: number | undefined;
const later = (ms: number, fn: () => void) => {
  window.clearTimeout(timer);
  timer = window.setTimeout(fn, ms);
};

export const useMuseum = create<MuseumState>((set, get) => ({
  phase: "off",
  enter: () => {
    if (get().phase === "entering" || get().phase === "inside") return;
    const fx = useFx.getState();
    fx.select(null);
    fx.setTourId(null);
    fx.setPlaza(HUB_FOCUS.old);
    set({ phase: "entering" });
    later(stillMuseum() ? 150 : MUSEUM_TIMING.push, () => {
      if (get().phase === "entering") set({ phase: "inside" });
    });
  },
  leave: () => {
    const p = get().phase;
    if (p === "off" || p === "leaving") return;
    set({ phase: "leaving" });
    later(MUSEUM_TIMING.fadeOut, () => {
      if (get().phase !== "leaving") return;
      if (useFx.getState().plazaId === HUB_FOCUS.old) useFx.getState().setPlaza(null);
      set({ phase: "off" });
    });
  },
  reset: () => {
    window.clearTimeout(timer);
    set({ phase: "off" });
  },
}));
