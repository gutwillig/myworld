import { useEffect } from "react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { useCloud } from "@/lib/cloud";
import { slugify, useWorldStore } from "@/store/world";
import { takeClaim } from "./claim";
import { keep, linkAsked, loadPeople, loadRequests, remove, type Request } from "./people";

/** Tells the owner about each new person in turn. They already show; ignoring one leaves the note for next time. */
function review([r, ...rest]: Request[]): void {
  if (!r) return;
  const { worlds, homeId } = useWorldStore.getState();
  const building = worlds[homeId]?.buildings.find((b) => b.id === r.building_id);
  if (!building) return review(rest);
  const settle = async (stays: boolean) => {
    const ok = await (stays ? keep(r.id) : remove(r.id));
    if (!ok) toast("Couldn\u2019t save that. It\u2019ll be here next time.");
    else if (!stays) void loadPeople(homeId, true);
    review(rest);
  };
  toast(r.relation === "worked" ? `${r.name} says they worked at ${building.name}` : `${r.name} says they worked on ${building.name} with you`, {
    id: `person-${r.id}`,
    description: r.email,
    duration: Infinity,
    action: { label: "Keep", onClick: () => void settle(true) },
    cancel: { label: "Remove", onClick: () => void settle(false) },
  });
}

/** At home: raises a building carried back from someone else's world, and tells the owner who's new. */
export function useConnections(ready: boolean): void {
  const { user } = useAuth();
  const cloud = useCloud((s) => s.status);
  const userId = user?.id;
  const email = user?.email;

  useEffect(() => {
    if (!ready) return;
    const c = takeClaim();
    if (!c) return;
    const store = useWorldStore.getState();
    if (store.world.buildings.some((b) => b.slug === slugify(c.name))) return;
    const res = store.addBuilding({ name: c.name, type: c.type, status: c.status });
    if ("reason" in res) toast(`Couldn\u2019t find a spot for ${c.name}: ${res.reason}`);
    else toast(c.status === "past" ? `${c.name} is in your museum. Make it yours.` : `${c.name} just went up in your town. Click it to make it yours.`);
  }, [ready]);

  useEffect(() => {
    if (!ready || !userId || !email || cloud !== "ready") return;
    let live = true;
    // A moment for a brand new world to finish saving, and for the town to settle.
    const t = window.setTimeout(() => {
      void linkAsked(email).catch(() => {});
      loadRequests().then((list) => live && review(list)).catch(() => {});
    }, 4000);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [ready, userId, email, cloud]);
}
