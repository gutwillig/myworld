import { readWorld, withWorldTags } from "./_preview";

export const config = { runtime: "edge" };

/**
 * Link-preview bots (iMessage, Slack, WhatsApp, X, LinkedIn…) get the app's page with the world's
 * own title and pitch in its social tags. vercel.json only sends bots here; people get the app.
 */
export default async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const slug = url.searchParams.get("slug") ?? "";
  const origin = `${url.protocol}//${url.host}`;
  const page = await fetch(`${origin}/index.html`);
  let html = await page.text();

  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  if (slug && supabaseUrl && key) {
    try {
      const res = await fetch(`${supabaseUrl}/rest/v1/worlds?select=data&slug=eq.${encodeURIComponent(slug)}&limit=1`, {
        headers: { apikey: key, Authorization: `Bearer ${key}` },
      });
      const rows = (await res.json()) as { data: unknown }[];
      if (Array.isArray(rows) && rows[0]) html = withWorldTags(html, readWorld(rows[0].data), `${origin}/w/${slug}`);
    } catch {
      /* the plain page still previews as myworld */
    }
  }
  return new Response(html, {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, s-maxage=300, stale-while-revalidate=86400" },
  });
}
