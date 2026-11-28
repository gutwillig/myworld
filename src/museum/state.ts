import { create } from "zustand";
import { HUB_FOCUS } from "@/grid/plaza";
import { useFx } from "@/world/fx";

/** off → entering (camera pushes in) → inside (gallery up) → leaving (gallery fades, camera pulls out) → off. */
export type MuseumPhase = "off" | "entering" | "inside" | "leaving";

/** How long the camera pushes in before the gallery fades up, and how long the gallery takes to fade out. */
export const MUSEUM_TIMING = { push: 850, fadeOut: 380 };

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
    later(MUSEUM_TIMING.push, () => {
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
