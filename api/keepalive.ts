export const config = { runtime: "edge" };

/**
 * Daily cron (vercel.json): one tiny read so Supabase's free plan never sees a week without
 * activity and pauses the database. Shared links would otherwise fail after a quiet week.
 */
export default async function handler(): Promise<Response> {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) return new Response("missing supabase env", { status: 500 });
  const res = await fetch(`${url}/rest/v1/worlds?select=id&limit=1`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
  return new Response(res.ok ? "ok" : `supabase ${res.status}`, { status: res.ok ? 200 : 502 });
}
