export const config = { runtime: "edge" };

// Just off El Porto, Manhattan Beach.
const FORECAST =
  "https://marine-api.open-meteo.com/v1/marine?latitude=33.90&longitude=-118.43&current=wave_height,wave_period&length_unit=imperial&timezone=America%2FLos_Angeles";

/**
 * Today's waves at El Porto, for the sea around the island. Goes through here so visitors never
 * talk to the forecast service themselves, and it's asked at most about once an hour.
 */
export default async function handler(): Promise<Response> {
  try {
    const res = await fetch(FORECAST, { signal: AbortSignal.timeout(4000) });
    const now = res.ok ? ((await res.json()) as { current?: { wave_height?: unknown; wave_period?: unknown } }).current : null;
    if (typeof now?.wave_height !== "number") throw new Error("no forecast");
    return Response.json(
      { ft: now.wave_height, seconds: typeof now.wave_period === "number" ? now.wave_period : null },
      { headers: { "Cache-Control": "public, max-age=900, s-maxage=3600, stale-while-revalidate=21600" } },
    );
  } catch {
    return Response.json({ error: "forecast unavailable" }, { status: 502, headers: { "Cache-Control": "public, s-maxage=120" } });
  }
}
