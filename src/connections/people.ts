import { create } from "zustand";
import { supabase } from "@/lib/supabase";
import { isUUID } from "@/lib/worldSync";

export type Relation = "worked" | "project";
/** Someone who says they were part of a building. `slug` is their own world, if they have one. */
export type Person = { id: string; buildingId: string; name: string; relation: Relation; slug?: string };
export type Request = { id: string; building_id: string; name: string; relation: Relation; email: string };

/** People by world. A world that's missing here (still loading, not saved, or the request failed) shows nothing. */
export const usePeople = create<{ byWorld: Record<string, Person[]> }>(() => ({ byWorld: {} }));

const loading = new Set<string>();

export async function loadPeople(worldId: string, fresh = false): Promise<void> {
  if (!isUUID(worldId) || loading.has(worldId) || (!fresh && usePeople.getState().byWorld[worldId])) return;
  loading.add(worldId);
  try {
    const { data, error } = await supabase
      .from("building_people")
      .select("id,building_id,name,relation,from_world")
      .eq("world_id", worldId)
      .order("created_at");
    if (error) return;
    const ids = [...new Set((data ?? []).map((p) => p.from_world as string | null).filter((id): id is string => !!id))];
    const { data: worlds } = ids.length ? await supabase.from("worlds").select("id,slug").in("id", ids) : { data: [] };
    const slugs = new Map((worlds ?? []).map((w) => [w.id as string, w.slug as string]));
    const people = (data ?? []).map((p) => ({
      id: p.id as string,
      buildingId: p.building_id as string,
      name: p.name as string,
      relation: p.relation as Relation,
      slug: slugs.get(p.from_world as string),
    }));
    usePeople.setState((s) => ({ byWorld: { ...s.byWorld, [worldId]: people } }));
  } finally {
    loading.delete(worldId);
  }
}

/** Where this browser has added someone, so the card can say so, and so it can be linked to a world made later. */
export type Asked = { buildingId: string; name: string; relation: Relation; email: string; linked?: boolean };
const ASKED = "myworld.asked";

export function readAsked(): Asked[] {
  try {
    const list = JSON.parse(localStorage.getItem(ASKED) ?? "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}
function writeAsked(list: Asked[]): void {
  try {
    localStorage.setItem(ASKED, JSON.stringify(list));
  } catch {
    /* private mode: the request still went through */
  }
}

async function send(a: Asked): Promise<string | null> {
  const { error } = await supabase.rpc("ask_to_join_building", {
    p_building: a.buildingId,
    p_name: a.name,
    p_relation: a.relation,
    p_email: a.email,
  });
  return error?.message ?? null;
}

/** Adds someone to a building, where they show right away. Returns what went wrong, or null. */
export async function ask(a: Asked): Promise<string | null> {
  const problem = await send(a).catch(() => "Couldn\u2019t reach the server");
  if (!problem) writeAsked([...readAsked().filter((x) => x.buildingId !== a.buildingId), a]);
  return problem;
}

/** Now that this person has a saved world, link where they added themselves earlier to it. */
export async function linkAsked(email: string): Promise<void> {
  for (const a of readAsked()) {
    if (a.linked || a.email.toLowerCase() !== email.toLowerCase()) continue;
    if (await send(a)) continue;
    writeAsked(readAsked().map((x) => (x.buildingId === a.buildingId ? { ...x, linked: true } : x)));
  }
}

/** People the owner hasn't looked at yet. They're already showing. */
export async function loadRequests(): Promise<Request[]> {
  const { data, error } = await supabase.rpc("my_building_requests");
  return error ? [] : ((data ?? []) as Request[]);
}

/** Marks someone as seen, so the owner isn't told about them again. */
export async function keep(id: string): Promise<boolean> {
  const { error } = await supabase.from("building_people").update({ status: "approved" }).eq("id", id);
  return !error;
}

/** Takes someone off a building. */
export async function remove(id: string): Promise<boolean> {
  const { error } = await supabase.from("building_people").delete().eq("id", id);
  return !error;
}
