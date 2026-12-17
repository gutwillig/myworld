import { vi } from "vitest";
import type { Building, World } from "@/store/types";

vi.mock("./supabase", () => ({ supabase: {} }));

import type { DbBuilding, DbWorld } from "./supabase";
import { buildingToDb, dbToBuilding, dbToWorld, isUUID, migrateToUUIDs, pickWorld, syncFingerprint, worldToDb } from "./worldSync";

const ID = "11111111-1111-4111-8111-111111111111";
const building = (patch: Partial<Building> = {}): Building => ({
  id: ID,
  slug: "bakery",
  type: "storefront",
  name: "Bakery",
  oneLiner: "Bread",
  status: "active",
  links: [],
  residents: [],
  hex: { q: 1, r: 2 },
  createdAt: 0,
  ...patch,
});
const world = (b: Building): World => ({
  id: "22222222-2222-4222-8222-222222222222",
  slug: "gus",
  ownerName: "Gus",
  terrain: "beach",
  home: { q: 0, r: 0 },
  buildings: [b],
  roads: [],
});

describe("syncFingerprint", () => {
  const before = syncFingerprint(world(building()));
  const edits: Partial<Building>[] = [
    { oneLiner: "Better bread" },
    { links: [{ label: "Site", url: "https://example.com" }] },
    { residents: ["Ana"] },
    { style: "cafe" },
    { grounds: "garden" },
    { accent: "#ff0000" },
    { showcase: { template: "reel", tagline: "", videoUrl: "" } },
    { logo: "data:image/png;base64,x" },
    { updates: [{ id: "u", text: "Open late", at: 1 }] },
  ];
  it.each(edits)("notices an edit to %o", (patch) => {
    expect(syncFingerprint(world(building(patch)))).not.toBe(before);
  });

  it("notices keepsake edits but ignores roads", () => {
    const w = world(building());
    expect(syncFingerprint({ ...w, keepsakes: [{ kind: "surf", note: "hi" }] })).not.toBe(before);
    expect(syncFingerprint({ ...w, roads: [{ from: w.home, to: w.home, kind: "paved", path: [] }] })).toBe(before);
  });
});

describe("database round trip", () => {
  it("keeps logos and news", () => {
    const b = building({ logo: "data:image/png;base64,x", logoBg: "#FFFFFF", updates: [{ id: "u", text: "Open late", at: 1 }] });
    const w = world(b);
    const stamp = { created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z" };
    const row = { ...buildingToDb(b, w.id), ...stamp } as DbBuilding;
    const back = dbToWorld({ ...worldToDb(w, "owner"), ...stamp } as DbWorld, [dbToBuilding(row, [], [])], []);
    expect(back.buildings[0]).toMatchObject({ logo: b.logo, logoBg: b.logoBg, updates: b.updates });
  });

  it("sends null for cleared fields, so the database clears them too", () => {
    expect(buildingToDb(building(), "w")).toMatchObject({ accent_color: null, showcase_data: null, parent_id: null });
  });
});

it("keeps plaza buildings attached to their gig when IDs are migrated", () => {
  const w = { ...world(building({ id: "gig", category: "gig" })) };
  w.buildings.push(building({ id: "kid", parentId: "gig" }));
  const [gig, kid] = migrateToUUIDs(w)!.buildings;
  expect(isUUID(gig.id)).toBe(true);
  expect(kid.parentId).toBe(gig.id);
});

describe("pickWorld", () => {
  const rows = [
    { id: "empty-newer", updated_at: "2026-12-02T00:00:00Z" },
    { id: "real", updated_at: "2026-11-02T00:00:00Z" },
    { id: "empty-old", updated_at: "2026-10-02T00:00:00Z" },
  ];
  it("prefers the world with buildings over leftover empty ones", () => {
    expect(pickWorld(rows, new Set(["real"]))?.id).toBe("real");
  });
  it("sticks with the one being built here", () => {
    expect(pickWorld(rows, new Set(["real", "empty-old"]), "empty-old")?.id).toBe("empty-old");
  });
  it("falls back to the newest", () => {
    expect(pickWorld(rows, new Set())?.id).toBe("empty-newer");
  });
});
