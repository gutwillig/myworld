import { vi } from "vitest";
import { hexRing } from "@/grid/hex";
import { HOME } from "@/grid/layout";
import { createEmptyWorld, getWorldBySlug, useWorldStore } from "./world";

// These tests run without a browser; persistence isn't what they're about.
vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });

const s = () => useWorldStore.getState();
const find = (id: string) => s().world.buildings.find((b) => b.id === id)!;

describe("moveBuilding", () => {
  it("never claims a move that gets undone", () => {
    s().chooseHome("beach");
    const r = s().addBuilding({ name: "Bakery", type: "storefront" });
    if (!r.ok) throw new Error("no lot");
    let moves = 0;
    for (let ring = 2; ring <= 8; ring++)
      for (const hex of hexRing(HOME, ring)) {
        if (!s().moveBuilding(r.building.id, hex)) continue;
        moves++;
        expect(find(r.building.id).hex).toEqual(hex);
      }
    expect(moves).toBeGreaterThan(3);
  });
});

describe("worlds by address", () => {
  const home = createEmptyWorld("Gus");
  const published = { ...createEmptyWorld("Gus"), pitch: "The real one" };

  it("doesn't let a visitor's placeholder world hide a published one", () => {
    const worlds = { [home.id]: home };
    expect(getWorldBySlug({ worlds, homeId: home.id, started: false }, "gus")).toBeUndefined();
    expect(getWorldBySlug({ worlds, homeId: home.id, started: true }, "gus")).toBe(home);
    const both = { ...worlds, [published.id]: published };
    expect(getWorldBySlug({ worlds: both, homeId: home.id, started: false }, "gus")).toBe(published);
  });

  it("refreshes a visited world in place", () => {
    s().receiveWorld(published);
    const count = s().order.length;
    s().visit(published.id);
    s().receiveWorld({ ...published, pitch: "Updated" });
    expect(s().order).toHaveLength(count);
    expect(s().world.pitch).toBe("Updated");
  });
});

describe("your own world", () => {
  it("keeps its id through a reset, so the account doesn't end up with two", () => {
    s().visit(s().homeId);
    const id = s().homeId;
    s().reset();
    expect(s().homeId).toBe(id);
    expect(s().started).toBe(false);
  });

  it("can be swapped for the saved one without losing what was built here", () => {
    s().chooseHome("beach");
    const old = s().homeId;
    const saved = createEmptyWorld(s().world.ownerName);
    s().adoptHome(saved, { keepOld: true, started: true });
    expect(s().homeId).toBe(saved.id);
    expect(s().world.id).toBe(saved.id);
    expect(s().worlds[old]).toBeDefined();
    expect(s().worlds[old].slug).not.toBe(saved.slug);
  });

  it("takes your name even while you're still looking at someone else's", () => {
    const theirs = createEmptyWorld("Alex");
    s().receiveWorld(theirs);
    s().visit(theirs.id);
    s().setOwnerName("Robin");
    expect(s().worlds[s().homeId].ownerName).toBe("Robin");
    expect(s().world.ownerName).toBe("Alex");
  });
});
