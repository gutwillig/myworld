import { supabase } from "@/lib/supabase";

/** Someone else whose world has a building by the same name: a colleague, classmate or teammate. */
export type Colleague = { worldId: string; slug: string; ownerName: string; status: string };

const cache = new Map<string, Promise<Colleague[]>>();

const ownerOf = (data: unknown): string => {
  try {
    const d = (typeof data === "string" ? JSON.parse(data) : data) as { ownerName?: string } | null;
    return d?.ownerName?.trim() || "";
  } catch {
    return "";
  }
};

/**
 * Every other world with a building whose slug matches ("Accenture" ↔ "accenture"). Read-only:
 * public worlds and their buildings are already readable, so this needs no new tables.
 */
export function findColleagues(buildingSlug: string, excludeWorldId?: string): Promise<Colleague[]> {
  const key = `${buildingSlug}|${excludeWorldId ?? ""}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const run = (async () => {
    const { data: rows, error } = await supabase.from("buildings").select("world_id,status").eq("slug", buildingSlug).is("parent_id", null);
    if (error || !rows?.length) return [];
    const ids = [...new Set(rows.map((r) => r.world_id as string))].filter((id) => id !== excludeWorldId);
    if (!ids.length) return [];
    const { data: worlds } = await supabase.from("worlds").select("id,slug,data").in("id", ids);
    return (worlds ?? [])
      .map((w) => ({
        worldId: w.id as string,
        slug: w.slug as string,
        ownerName: ownerOf(w.data),
        status: (rows.find((r) => r.world_id === w.id)?.status as string) ?? "active",
      }))
      .filter((c) => c.ownerName && c.ownerName !== "Unknown");
  })().catch(() => []);
  cache.set(key, run);
  return run;
}

/** Forget cached answers (after you add a building yourself, say). */
export const clearColleagues = (): void => cache.clear();
