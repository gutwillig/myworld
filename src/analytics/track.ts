import { useWorldStore } from "@/store/world";

/**
 * Anonymous breadcrumbs, kept in our own Supabase (see supabase/analytics.sql). A visitor is a random
 * id in their browser: no names, emails or IP addresses. Only runs on the live site, and not for
 * anyone whose browser asks not to be tracked.
 */
export type EventName =
  | "visit"
  | "flyin_done"
  | "flyin_skip"
  | "tour_start"
  | "tour_step"
  | "tour_skip"
  | "tour_exit"
  | "tour_complete"
  | "building_open"
  | "museum_enter"
  | "museum_piece"
  | "link_click"
  | "people_ask"
  | "contact_open"
  | "contact_email"
  | "contact_copy"
  | "contact_book"
  | "signup_start"
  | "world_created"
  | "signed_in"
  | "leave";
type Props = Record<string, string | number | boolean | undefined>;

const read = (store: () => Storage, key: string): string | null => {
  try {
    return store().getItem(key);
  } catch {
    return null;
  }
};
const stored = (store: () => Storage, key: string): { id: string; fresh: boolean } => {
  const had = read(store, key);
  if (had) return { id: had, fresh: false };
  const id = crypto.randomUUID();
  try {
    store().setItem(key, id);
  } catch {
    /* private mode: a new id per page load */
  }
  return { id, fresh: true };
};

const LIVE = /(^|\.)seemy\.world$/.test(window.location.hostname);
const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
const ON = (LIVE || (import.meta.env.DEV && read(() => localStorage, "myworld.track") === "1")) && nav.doNotTrack !== "1" && !nav.globalPrivacyControl && !navigator.webdriver;

let queue: object[] = [];
let timer: number | undefined;
let ids: { visitor: string; visit: string; fresh: boolean } | null = null;
const whoami = () => {
  if (!ids) {
    const visit = stored(() => sessionStorage, "myworld.visit");
    ids = { visitor: stored(() => localStorage, "myworld.visitor").id, visit: visit.id, fresh: visit.fresh };
  }
  return ids;
};

/** Whose world the address bar says we're in. */
function place(): { world?: string; mine: boolean } {
  const { worlds, homeId, started } = useWorldStore.getState();
  const home = started ? worlds[homeId]?.slug : undefined;
  const slug = /^\/w\/([^/]+)/.exec(window.location.pathname)?.[1] ?? home;
  return { world: slug, mine: !!slug && slug === home };
}

export function flush(): void {
  window.clearTimeout(timer);
  timer = undefined;
  if (!queue.length) return;
  const { visitor, visit } = whoami();
  const body = JSON.stringify({ p_visitor: visitor, p_visit: visit, p_events: queue.slice(0, 50) });
  queue = queue.slice(50);
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
  // keepalive lets the last batch finish after the page has gone.
  fetch(`${import.meta.env.VITE_SUPABASE_URL}/rest/v1/rpc/track`, {
    method: "POST",
    keepalive: true,
    headers: { "Content-Type": "application/json", apikey: key, Authorization: `Bearer ${key}` },
    body,
  }).catch(() => {});
}

export function track(name: EventName, props: Props = {}): void {
  if (!ON) return;
  queue.push({ name, ...place(), props });
  timer ??= window.setTimeout(flush, 3000);
}

const clip = (s: string | null): string | undefined => s?.slice(0, 120) || undefined;

/** The first breadcrumb: where they came from. Reads only campaign tags from the address, never the rest of it. */
function startVisit(): void {
  if (!whoami().fresh) return;
  const q = new URLSearchParams(window.location.search);
  let referrer: string | undefined;
  try {
    const host = new URL(document.referrer).hostname.replace(/^www\./, "");
    if (host !== window.location.hostname.replace(/^www\./, "")) referrer = host;
  } catch {
    /* came straight here */
  }
  track("visit", {
    referrer,
    ref: clip(q.get("ref")),
    utm_source: clip(q.get("utm_source")),
    utm_medium: clip(q.get("utm_medium")),
    utm_campaign: clip(q.get("utm_campaign")),
    utm_content: clip(q.get("utm_content")),
    utm_term: clip(q.get("utm_term")),
    device: window.innerWidth < 768 ? "phone" : window.innerWidth < 1100 ? "tablet" : "desktop",
  });
}

let begun = false;
/** Starts the visit and its clock. Time only counts while the page is on screen. */
export function beginTracking(): void {
  if (!ON || begun) return;
  begun = true;
  startVisit();
  let seen = 0;
  let since = document.hidden ? 0 : performance.now();
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      since = performance.now();
      return;
    }
    if (since) seen += performance.now() - since;
    since = 0;
    track("leave", { seconds: Math.round(seen / 1000) });
    flush();
  });
}
