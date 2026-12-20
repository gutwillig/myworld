import { describe, expect, it } from "vitest";
import { dbToWorld, worldToDb } from "@/lib/worldSync";
import { createEmptyWorld } from "@/store/world";
import { cleanContact, cleanEmail, contactLabel } from "./contact";

describe("contact", () => {
  it("accepts ordinary addresses and links", () => {
    expect(cleanEmail(" alex+work@example.co ")).toBe("alex+work@example.co");
    expect(cleanContact({ email: "a@b.co", booking: "cal.com/alex" })).toEqual({ email: "a@b.co", booking: "https://cal.com/alex" });
  });

  it("drops anything that isn't a plain address or a web link", () => {
    for (const bad of ["a@b.co?bcc=x@y.co", "a@b", "a b@c.co", "a@b.co,c@d.co", "", 5, null]) expect(cleanEmail(bad)).toBeUndefined();
    expect(cleanContact({ booking: "javascript:alert(1)" })).toBeUndefined();
    expect(cleanContact({ email: "nope", booking: "cal.com/x" })).toEqual({ booking: "https://cal.com/x" });
    expect(cleanContact("x")).toBeUndefined();
  });

  it("survives a save and load, and worlds without one stay without", () => {
    const trip = (w: ReturnType<typeof createEmptyWorld>) => dbToWorld({ ...worldToDb(w, "o"), created_at: "", updated_at: "" }, [], []);
    expect(trip({ ...createEmptyWorld("Alex"), contact: { email: "a@b.co" } }).contact).toEqual({ email: "a@b.co" });
    expect(trip(createEmptyWorld("Alex")).contact).toBeUndefined();
  });

  it("keeps the button short", () => {
    expect(contactLabel("Alex")).toBe("Work with Alex");
    expect(contactLabel("Bartholomew Jones")).toBe("Work with me");
  });
});
