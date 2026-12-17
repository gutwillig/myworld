import { useEffect } from "react";
import { toast } from "sonner";
import { openedFromDraft, useAuth } from "./auth";
import { forgetCloud, syncHome } from "./cloud";
import { useWorldStore } from "@/store/world";

/** Debounce time in ms before syncing to Supabase */
const SYNC_DELAY = 2000;

/**
 * Keeps your own world and your account in step: loads the saved world on sign-in,
 * then saves changes shortly after you make them.
 */
export function useWorldSync() {
  const { user } = useAuth();
  // Session refreshes hand us a new user object. Depend on the id, or a refresh would cancel a pending save.
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;
    let timer: number | undefined;

    const sync = async () => {
      const { error } = await syncHome(userId);
      if (!error) return;
      console.error("[sync] Failed to sync:", error);
      if (!useWorldStore.getState().started) return; // The welcome screen explains this one.
      toast.error("Couldn't save your world. Your changes are still in this browser.");
    };

    // Back in the browser where the world was built: the sign-in link's marker has done its job.
    if (openedFromDraft && useWorldStore.getState().started) window.history.replaceState(window.history.state, "", window.location.pathname);

    sync();
    const unsubscribe = useWorldStore.subscribe((state, prev) => {
      const world = state.worlds[state.homeId];
      if (!world || (world === prev.worlds[prev.homeId] && state.started === prev.started)) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(sync, SYNC_DELAY);
    });

    return () => {
      unsubscribe();
      window.clearTimeout(timer);
      forgetCloud();
    };
  }, [userId]);
}
