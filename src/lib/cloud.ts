import { toast } from "sonner";
import { create } from "zustand";
import { useWorldStore } from "@/store/world";
import type { World } from "@/store/types";
import { isUnfinished, loadSlug, loadUserWorld, migrateToUUIDs, saveWorld, syncFingerprint } from "./worldSync";

/**
 * Whether we know what the signed-in account already has saved. Nothing is saved until we do,
 * otherwise a new device would save its blank world next to (or over) the real one.
 */
export type CloudStatus = "idle" | "checking" | "ready" | "error";
export const useCloud = create<{ status: CloudStatus }>(() => ({ status: "idle" }));

/**
 * What this browser and the account last agreed on, kept between visits. It tells unsaved edits here
 * apart from newer ones made on another device.
 */
const SYNC_KEY = "myworld.synced";
type Synced = { id: string; savedAt?: string; hash: string; slug?: string };

const hashOf = (world: World): string => {
  let h = 5381;
  const s = syncFingerprint(world);
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) ^ s.charCodeAt(i)) >>> 0;
  return `${s.length}:${h}`;
};
const readSynced = (): Synced | null => {
  try {
    return JSON.parse(localStorage.getItem(SYNC_KEY) ?? "null");
  } catch {
    return null;
  }
};
const markSynced = (world: World, savedAt?: string) => {
  lastSaved = syncFingerprint(world);
  try {
    localStorage.setItem(SYNC_KEY, JSON.stringify({ id: world.id, savedAt, hash: hashOf(world), slug: world.slug } satisfies Synced));
  } catch {
    /* Storage full or blocked: next visit just can't tell, and keeps the local copy. */
  }
};

let checkedFor: string | null = null;
let lastSaved: string | null = null;
let hadCloudWorld = false;
/**
 * The address the server last gave us. While ours still matches it, nobody has renamed the world here,
 * so if the server's has changed since, the server is right: an open tab must never put an old one back.
 */
let cloudSlug: string | null = null;
/** Saves run one at a time, so two can't interleave their deletes and inserts. */
let queue: Promise<unknown> = Promise.resolve();

const home = (): World => {
  const s = useWorldStore.getState();
  return s.worlds[s.homeId];
};

/** Reconciles this browser's world with the account's saved one. */
async function check(userId: string): Promise<Error | null> {
  if (checkedFor === userId) return null;
  useCloud.setState({ status: "checking" });
  const before = useWorldStore.getState();
  const builtHere = before.started && home().buildings.length > 0;
  const { world: cloud, savedAt, error } = await loadUserWorld(userId, builtHere ? before.homeId : undefined);
  if (error) {
    useCloud.setState({ status: "error" });
    return error;
  }
  const store = useWorldStore.getState();
  const local = home();
  if (cloud && store.started && cloud.id === local.id) {
    const synced = readSynced();
    if (synced?.id !== local.id) {
      // No record of the last save. Keep what's here, and leave the saved copy alone until the next edit.
      lastSaved = syncFingerprint(local);
    } else if (synced.hash === hashOf(local)) {
      // Nothing unsaved here, so take anything newer from another device.
      if (synced.savedAt !== savedAt) store.adoptHome(cloud, { keepOld: false, started: true });
      markSynced(home(), savedAt);
    }
    // Otherwise there are unsaved edits here, which are about to be saved, under the address it has now.
    const renamedHere = !!synced?.slug && synced.id === local.id && synced.slug !== local.slug;
    if (!renamedHere && home().slug !== cloud.slug) {
      const saved = syncFingerprint(home()) === lastSaved;
      store.setHomeSlug(cloud.slug);
      if (saved) lastSaved = syncFingerprint(home());
    }
  } else if (cloud) {
    if (store.started && !cloud.buildings.length) {
      // The account only has an empty shell: what's here becomes its world.
      store.rekeyHome(cloud.id);
    } else {
      const keepOld = store.started && local.buildings.length > 0;
      store.adoptHome(cloud, { keepOld, started: !isUnfinished(cloud) });
      markSynced(home(), savedAt);
      if (keepOld) toast("Loaded your saved world", { description: "What you built in this browser is still here, under Neighbors." });
    }
  }
  hadCloudWorld = !!cloud;
  cloudSlug = cloud?.slug ?? null;
  checkedFor = userId;
  useCloud.setState({ status: "ready" });
  return null;
}

async function run(userId: string, force: boolean): Promise<{ error: Error | null; slug?: string }> {
  const checkError = await check(userId);
  if (checkError) return { error: checkError };
  // Until a name and town are picked this is only a placeholder, not something to publish.
  if (!useWorldStore.getState().started) return { error: null };

  const migrated = migrateToUUIDs(home());
  if (migrated) useWorldStore.getState().adoptHome(migrated, { keepOld: false, started: true });
  if (!force && syncFingerprint(home()) === lastSaved) return { error: null, slug: home().slug };
  if (cloudSlug && home().slug === cloudSlug) {
    const now = await loadSlug(home().id);
    if (now && now !== home().slug) useWorldStore.getState().setHomeSlug(now);
  }
  const world = home();

  const { error, slug, savedAt } = await saveWorld(world, userId);
  if (error) return { error };
  markSynced({ ...world, slug }, savedAt);
  cloudSlug = slug;
  // Someone else had the address: use the one we got, unless it was renamed again meanwhile.
  if (slug !== world.slug && home().id === world.id && home().slug === world.slug) useWorldStore.getState().setHomeSlug(slug);
  if (!hadCloudWorld) {
    hadCloudWorld = true;
    if (!force) toast.success(`Your world is now shareable at /w/${slug}`);
  }
  return { error: null, slug };
}

/** Loads the account's world if needed, then saves your own world if it changed. `force` saves regardless. */
export function syncHome(userId: string, force = false): Promise<{ error: Error | null; slug?: string }> {
  const next = queue.then(() => run(userId, force));
  queue = next.catch(() => undefined);
  return next;
}

/** Forget the account on sign-out, so the next one is checked afresh. */
export function forgetCloud() {
  checkedFor = null;
  lastSaved = null;
  hadCloudWorld = false;
  cloudSlug = null;
  useCloud.setState({ status: "idle" });
}
