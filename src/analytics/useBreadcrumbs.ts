import { useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { useMuseum } from "@/museum/state";
import { useWorldStore } from "@/store/world";
import { useFx } from "@/world/fx";
import { beginTracking, track } from "./track";

/** Watches the app's own state for the moments worth knowing about, so the features don't have to report them. */
export function useBreadcrumbs(): void {
  const { user } = useAuth();
  const signedIn = !!user;

  useEffect(() => {
    beginTracking();
    const offs = [
      useFx.subscribe((s, p) => {
        if (s.selectedId && s.selectedId !== p.selectedId) {
          const b = useWorldStore.getState().world.buildings.find((x) => x.id === s.selectedId);
          if (b) track("building_open", { building: b.name, touring: !!s.tourId });
        }
        if (p.arrival && !s.arrival) track(s.landings > p.landings ? "flyin_done" : "flyin_skip");
      }),
      useMuseum.subscribe((s, p) => {
        if (s.phase === "entering" && p.phase !== "entering") track("museum_enter");
      }),
      useWorldStore.subscribe((s, p) => {
        if (s.started && !p.started && !s.worlds[s.homeId]?.buildings.length) track("world_created");
      }),
    ];
    // Links out, wherever they are. The host is enough; the rest of the address stays out of it.
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (a && /^https?:$/.test(a.protocol) && a.host !== window.location.host) track("link_click", { to: a.hostname.replace(/^www\./, ""), touring: !!useFx.getState().tourId });
    };
    document.addEventListener("click", onClick, true);
    return () => {
      offs.forEach((off) => off());
      document.removeEventListener("click", onClick, true);
    };
  }, []);

  useEffect(() => {
    if (signedIn) track("signed_in");
  }, [signedIn]);
}
