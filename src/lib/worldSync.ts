import { supabase, type DbWorld, type DbBuilding, type DbBuildingCta, type DbBuildingResident } from "./supabase";
import type { World, Building, BuildingUpdate, Keepsake } from "@/store/types";
import { cleanContact } from "@/contact/contact";
import { withRoads } from "@/store/world";

/** Stands in for the owner's name on worlds saved without one. */
const UNNAMED = "Unknown";

/** Building fields with no column of their own; they travel in the world's `data` JSON, keyed by building id. */
type BuildingExtras = { logo?: string; logoBg?: string; updates?: BuildingUpdate[] };

/**
 * Everything about a world that gets saved, as one comparable string: if this changed, the world needs saving.
 * Roads are left out because they're worked out from the buildings on load.
 */
export function syncFingerprint(world: World): string {
  return JSON.stringify({ ...world, roads: undefined });
}

/** Check if a string is a valid UUID */
export function isUUID(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

/** Migrate world and building IDs to UUIDs if needed. Returns null if no migration needed. */
export function migrateToUUIDs(world: World): World | null {
  let needsUpdate = false;

  // Migrate world ID
  let newWorldId = world.id;
  if (!isUUID(world.id)) {
    newWorldId = crypto.randomUUID();
    needsUpdate = true;
  }

  // Migrate building IDs, keeping plaza buildings attached to their main gig
  const newIds = new Map<string, string>();
  for (const b of world.buildings) {
    if (!isUUID(b.id)) {
      needsUpdate = true;
      newIds.set(b.id, crypto.randomUUID());
    }
  }
  const buildings = world.buildings.map((b) => ({
    ...b,
    id: newIds.get(b.id) ?? b.id,
    ...(b.parentId ? { parentId: newIds.get(b.parentId) ?? b.parentId } : {}),
  }));

  if (needsUpdate) {
    return { ...world, id: newWorldId, buildings };
  }
  return null;
}

/** Convert local World to database format */
export function worldToDb(world: World, ownerId: string): Omit<DbWorld, "created_at" | "updated_at"> {
  const extras: Record<string, BuildingExtras> = {};
  for (const b of world.buildings) {
    if (b.logo || b.updates?.length) extras[b.id] = { logo: b.logo, logoBg: b.logoBg, updates: b.updates };
  }
  // Store all world data in the `data` JSON column since the production schema is minimal
  const worldData = {
    ownerName: world.ownerName,
    terrain: world.terrain,
    pitch: world.pitch,
    contact: world.contact,
    center: world.center,
    home: world.home,
    keepsakes: world.keepsakes,
    extras,
  };
  return {
    id: world.id,
    owner_id: ownerId,
    slug: world.slug,
    is_public: true,
    data: JSON.stringify(worldData),
  };
}

/** Convert database World to local format */
export function dbToWorld(db: DbWorld, buildings: Building[], keepsakes: Keepsake[]): World {
  // All world data is stored in the `data` JSON column
  let worldData: {
    ownerName?: string;
    terrain?: World["terrain"];
    pitch?: string;
    contact?: unknown;
    center?: World["center"];
    home?: { q: number; r: number };
    keepsakes?: Keepsake[];
    extras?: Record<string, BuildingExtras>;
  } = {};
  try {
    if (db.data) {
      worldData = JSON.parse(db.data);
    }
  } catch {
    // Invalid JSON, use defaults
  }

  return {
    id: db.id,
    slug: db.slug,
    ownerName: worldData.ownerName ?? UNNAMED,
    terrain: worldData.terrain ?? "beach",
    home: worldData.home ?? { q: 0, r: 0 },
    buildings: buildings.map((b) => ({ ...b, ...worldData.extras?.[b.id] })),
    roads: [], // Will be computed by withRoads
    keepsakes: worldData.keepsakes ?? keepsakes,
    center: worldData.center,
    pitch: worldData.pitch,
    contact: cleanContact(worldData.contact),
  };
}

/** Convert local Building to database format. Unset fields are sent as null so that clearing one clears it in the database too. */
export function buildingToDb(building: Building, worldId: string): Omit<DbBuilding, "created_at" | "updated_at"> {
  return {
    id: building.id,
    world_id: worldId,
    slug: building.slug,
    type: building.type,
    name: building.name,
    one_liner: building.oneLiner,
    status: building.status,
    hex_q: building.hex.q,
    hex_r: building.hex.r,
    style: building.style ?? null,
    grounds: building.grounds ?? null,
    accent_color: building.accent ?? null,
    category: building.category ?? null,
    parent_id: building.parentId ?? null,
    spot_x: building.spot?.x ?? null,
    spot_z: building.spot?.z ?? null,
    client: building.client ?? null,
    showcase_template: building.showcase?.template ?? null,
    showcase_tagline: building.showcase?.tagline ?? null,
    showcase_data: building.showcase ? JSON.stringify(building.showcase) : null,
  };
}

/** Convert database Building to local format */
export function dbToBuilding(
  db: DbBuilding,
  links: DbBuildingCta[],
  residents: DbBuildingResident[]
): Building {
  let showcase = undefined;
  if (db.showcase_data) {
    try {
      showcase = JSON.parse(db.showcase_data);
    } catch {
      // Invalid JSON, ignore
    }
  }

  return {
    id: db.id,
    slug: db.slug,
    type: db.type as Building["type"],
    name: db.name,
    oneLiner: db.one_liner,
    status: db.status,
    links: links.map((l) => ({ label: l.label, url: l.url })),
    residents: residents.map((r) => r.name),
    hex: { q: db.hex_q, r: db.hex_r },
    createdAt: new Date(db.created_at).getTime(),
    style: db.style,
    grounds: db.grounds,
    accent: db.accent_color,
    showcase,
    updates: [], // Filled in from the world's `data` JSON by dbToWorld
    category: db.category as Building["category"],
    parentId: db.parent_id,
    spot: db.spot_x !== undefined && db.spot_z !== undefined ? { x: db.spot_x, z: db.spot_z } : undefined,
    client: db.client,
  };
}

/** Supabase reports failures in the result instead of throwing; turn them into real errors. */
function orThrow({ error }: { error: Error | null }) {
  if (error) throw error;
}

/** The first address nobody else has: "noah", then "noah-2", "noah-3"… */
async function freeSlug(slug: string, worldId: string): Promise<string> {
  const { data, error } = await supabase.from("worlds").select("id,slug").like("slug", `${slug}%`);
  if (error) throw error;
  const taken = new Set((data ?? []).filter((w) => w.id !== worldId).map((w) => w.slug));
  let next = slug;
  for (let i = 2; taken.has(next); i++) next = `${slug}-${i}`;
  return next;
}

/** The address a world has on the server right now. */
export async function loadSlug(worldId: string): Promise<string | null> {
  const { data } = await supabase.from("worlds").select("slug").eq("id", worldId).maybeSingle();
  return (data?.slug as string | undefined) ?? null;
}

/** Saves a world, whose IDs must be UUIDs. Returns the address it ended up with: if someone has it already, the next free one. */
export async function saveWorld(world: World, userId: string): Promise<{ error: Error | null; slug: string; savedAt?: string }> {
  let worldToSave = world;
  try {
    const upsert = () =>
      supabase
        .from("worlds")
        .upsert({ ...worldToDb(worldToSave, userId), updated_at: new Date().toISOString() }, { onConflict: "id" })
        .select("updated_at")
        .single();
    let { data: saved, error: worldError } = await upsert();
    // 23505 = unique violation. Retried a few times in case another sign-up grabs the same one first.
    for (let tries = 0; worldError?.code === "23505" && tries < 3; tries++) {
      worldToSave = { ...world, slug: await freeSlug(world.slug, world.id) };
      ({ data: saved, error: worldError } = await upsert());
    }
    if (worldError) throw worldError;

    // Get existing buildings to determine what to delete
    const { data: existingBuildings } = await supabase
      .from("buildings")
      .select("id")
      .eq("world_id", worldToSave.id);

    const existingIds = new Set(existingBuildings?.map((b) => b.id) ?? []);
    const currentIds = new Set(worldToSave.buildings.map((b) => b.id));

    // Delete removed buildings
    const toDelete = [...existingIds].filter((id) => !currentIds.has(id));
    if (toDelete.length > 0) {
      orThrow(await supabase.from("buildings").delete().in("id", toDelete));
    }

    // Upsert buildings
    for (const building of worldToSave.buildings) {
      const { error: buildingError } = await supabase
        .from("buildings")
        .upsert(buildingToDb(building, worldToSave.id), { onConflict: "id" });

      if (buildingError) throw buildingError;

      // Sync links (CTAs)
      orThrow(await supabase.from("building_ctas").delete().eq("building_id", building.id));
      if (building.links.length > 0) {
        const ctas = building.links.map((link, i) => ({
          building_id: building.id,
          label: link.label,
          url: link.url,
          is_primary: i === 0,
          sort_order: i,
        }));
        orThrow(await supabase.from("building_ctas").insert(ctas));
      }

      // Sync residents
      orThrow(await supabase.from("building_residents").delete().eq("building_id", building.id));
      if (building.residents.length > 0) {
        const residents = building.residents.map((name, i) => ({
          building_id: building.id,
          name,
          sort_order: i,
        }));
        orThrow(await supabase.from("building_residents").insert(residents));
      }
    }

    return { error: null, slug: worldToSave.slug, savedAt: saved?.updated_at };
  } catch (err) {
    console.error("[worldSync] Failed to save world:", err);
    return { error: err as Error, slug: world.slug };
  }
}

/** Load a world from Supabase by slug */
export async function loadWorldBySlug(slug: string): Promise<{ world: World | null; error: Error | null }> {
  try {
    // Fetch world
    const { data: worldData, error: worldError } = await supabase
      .from("worlds")
      .select("*")
      .eq("slug", slug)
      .eq("is_public", true)
      .single();

    if (worldError) {
      if (worldError.code === "PGRST116") {
        // Not found
        return { world: null, error: null };
      }
      throw worldError;
    }
    return { world: await loadWorldRow(worldData), error: null };
  } catch (err) {
    console.error("[worldSync] Failed to load world:", err);
    return { world: null, error: err as Error };
  }
}

/** Loads everything that belongs to a world row. */
async function loadWorldRow(worldData: DbWorld): Promise<World> {
  // Fetch buildings
  const { data: buildingsData, error: buildingsError } = await supabase
    .from("buildings")
    .select("*")
    .eq("world_id", worldData.id);

  if (buildingsError) throw buildingsError;

  // Fetch CTAs and residents for all buildings
  const buildingIds = buildingsData?.map((b) => b.id) ?? [];

  const { data: ctasData, error: ctasError } = await supabase
    .from("building_ctas")
    .select("*")
    .in("building_id", buildingIds)
    .order("sort_order");

  const { data: residentsData, error: residentsError } = await supabase
    .from("building_residents")
    .select("*")
    .in("building_id", buildingIds)
    .order("sort_order");

  if (ctasError) throw ctasError;
  if (residentsError) throw residentsError;

  // Build the world
  const buildings = (buildingsData ?? []).map((b) => {
    const links = (ctasData ?? []).filter((c) => c.building_id === b.id);
    const residents = (residentsData ?? []).filter((r) => r.building_id === b.id);
    return dbToBuilding(b, links, residents);
  });

  return withRoads(dbToWorld(worldData, buildings, []));
}

/** A saved world whose owner never got as far as naming it. */
export const isUnfinished = (w: World): boolean => w.ownerName === UNNAMED && !w.buildings.length;

/**
 * Which of an account's worlds is the real one. There should only be one, but resets and sign-ups
 * used to leave empty ones behind: the one already in use here wins, then one with buildings, then the newest.
 */
export function pickWorld<T extends { id: string; updated_at: string }>(rows: T[], built: Set<string>, inUse?: string): T | undefined {
  const rank = (w: T) => (w.id === inUse ? 2 : built.has(w.id) ? 1 : 0);
  return [...rows].sort((a, b) => rank(b) - rank(a) || Date.parse(b.updated_at) - Date.parse(a.updated_at))[0];
}

/** Load the current user's world from Supabase. `inUse` is the id of the world they've built in this browser, if any. */
export async function loadUserWorld(userId: string, inUse?: string): Promise<{ world: World | null; savedAt?: string; error: Error | null }> {
  try {
    const { data: rows, error } = await supabase.from("worlds").select("*").eq("owner_id", userId);
    if (error) throw error;
    let row = rows?.[0];
    if (rows && rows.length > 1) {
      const { data: buildings, error: buildingsError } = await supabase
        .from("buildings")
        .select("world_id")
        .in("world_id", rows.map((w) => w.id));
      if (buildingsError) throw buildingsError;
      row = pickWorld(rows, new Set((buildings ?? []).map((b) => b.world_id)), inUse);
    }
    return { world: row ? await loadWorldRow(row) : null, savedAt: row?.updated_at, error: null };
  } catch (err) {
    console.error("[worldSync] Failed to load user world:", err);
    return { world: null, error: err as Error };
  }
}
