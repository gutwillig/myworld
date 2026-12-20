import { create } from "zustand";
import { normalizeUrl } from "@/panel/links";
import type { Contact } from "@/store/types";

/** A plain address only: nothing that could smuggle extra fields into a mailto link. */
export function cleanEmail(raw: unknown): string | undefined {
  const v = typeof raw === "string" ? raw.trim() : "";
  return v.length <= 200 && /^[a-z0-9._+'-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(v) ? v : undefined;
}

/** What's usable of a saved or typed contact, or undefined when there's no way to reach them. */
export function cleanContact(raw: unknown): Contact | undefined {
  const c = (raw && typeof raw === "object" ? raw : {}) as { email?: unknown; booking?: unknown };
  const email = cleanEmail(c.email);
  const booking = typeof c.booking === "string" && c.booking.length <= 500 ? (normalizeUrl(c.booking) ?? undefined) : undefined;
  return email || booking ? { ...(email ? { email } : {}), ...(booking ? { booking } : {}) } : undefined;
}

/** "Work with Alex", unless the name is too long for a button. */
export const contactLabel = (name: string): string => (name.length <= 12 ? `Work with ${name}` : "Work with me");

/** Where the card was opened from, for the breadcrumbs. */
export type ContactSpot = "header" | "tour_end" | "town_center";
export const useContact = create<{ open: boolean; show: () => void; hide: () => void }>((set) => ({
  open: false,
  show: () => set({ open: true }),
  hide: () => set({ open: false }),
}));
