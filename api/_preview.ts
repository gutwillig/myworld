/** Pure helpers for world link previews, shared by the edge function and its tests. */

export type PreviewWorld = { ownerName?: string; pitch?: string };

const esc = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const clip = (s: string, n: number): string => (s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`);

/** Reads the owner's name and pitch out of a worlds row's `data` (stored as JSON text or an object). */
export function readWorld(data: unknown): PreviewWorld {
  try {
    const d = (typeof data === "string" ? JSON.parse(data) : data) as Record<string, unknown> | null;
    return {
      ownerName: typeof d?.ownerName === "string" ? d.ownerName.trim() : undefined,
      pitch: typeof d?.pitch === "string" ? d.pitch.trim() : undefined,
    };
  } catch {
    return {};
  }
}

/** Rewrites the page's title and social tags so a shared link names whose world it is. */
export function withWorldTags(html: string, world: PreviewWorld, url: string): string {
  const name = world.ownerName && world.ownerName !== "Someone" ? world.ownerName : "";
  if (!name) return html;
  const title = esc(`${name}\u2019s world`);
  const desc = esc(clip(world.pitch || `Take a tour of ${name}\u2019s little town on myworld.`, 200));
  let out = html
    .replace(/<title>[^<]*<\/title>/, `<title>${title} · myworld</title>`)
    .replace(/<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${title}" />`)
    .replace(/<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${desc}" />`)
    .replace(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${desc}" />`);
  out = out.replace(
    "</head>",
    `    <meta property="og:url" content="${esc(url)}" />\n    <meta name="twitter:title" content="${title}" />\n    <meta name="twitter:description" content="${desc}" />\n  </head>`,
  );
  return out;
}
