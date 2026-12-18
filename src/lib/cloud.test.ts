import { beforeEach, vi } from "vitest";
import type { World } from "@/store/types";

// A one-world server.
const server = vi.hoisted(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
    clear: () => kept.clear(),
  });
  return { world: null as unknown, at: 0 };
});
vi.mock("./supabase", () => ({ supabase: {} }));
vi.mock("./worldSync", async (original) => ({
  ...(await original<typeof import("./worldSync")>()),
  loadUserWorld: async () => ({ world: structuredClone(server.world), savedAt: String(server.at), error: null }),
  loadSlug: async () => (server.world as World | null)?.slug ?? null,
  saveWorld: async (w: World) => {
    server.world = structuredClone(w);
    server.at++;
    return { error: null, slug: w.slug, savedAt: String(server.at) };
  },
}));

import { createEmptyWorld, useWorldStore } from "@/store/world";
import { forgetCloud, syncHome } from "./cloud";

const s = () => useWorldStore.getState();
const online = () => server.world as World;

describe("a world's address", () => {
  beforeEach(async () => {
    forgetCloud();
    localStorage.clear();
    s().adoptHome({ ...createEmptyWorld("Alex"), slug: "alex-2" }, { keepOld: false, started: true });
    s().addBuilding({ name: "Fullsend", type: "office" });
    server.world = null;
    await syncHome("me");
    expect(online().slug).toBe("alex-2");
  });

  it("survives edits from a tab that was open when it changed", async () => {
    server.world = { ...online(), slug: "alex" };
    server.at++;
    s().addBuilding({ name: "Stripe", type: "reader" });
    await syncHome("me");
    expect(online().slug).toBe("alex");
    expect(online().buildings).toHaveLength(2);
    expect(s().world.slug).toBe("alex");
  });

  it("survives unsaved edits found on the next visit", async () => {
    server.world = { ...online(), slug: "alex" };
    server.at++;
    forgetCloud();
    s().addBuilding({ name: "Stripe", type: "reader" });
    await syncHome("me");
    expect(online().slug).toBe("alex");
    expect(online().buildings).toHaveLength(2);
  });

  it("still changes when you rename it yourself", async () => {
    s().setOwnerName("Robin");
    await syncHome("me");
    expect(online().slug).toBe("robin");
  });
});
