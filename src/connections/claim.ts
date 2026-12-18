import type { BuildingType, Status } from "@/store/types";

/**
 * A building a visitor said they worked at, waiting to be added to their own world: right away
 * when they fly home, or once they've made a world if they didn't have one yet.
 */
export type Claim = { name: string; type: BuildingType; status: Status; fromOwner: string; fromSlug: string };

const KEY = "myworld.claim";

export function saveClaim(c: Claim): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(c));
  } catch {
    /* private mode: the button just won't carry over */
  }
}

export function peekClaim(): Claim | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Claim) : null;
  } catch {
    return null;
  }
}

export function takeClaim(): Claim | null {
  const c = peekClaim();
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing to clear */
  }
  return c;
}
