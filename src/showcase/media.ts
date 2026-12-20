/** Media plumbing for showcases: video URL parsing and image file shrinking. */

/** A video the viewer can play: a YouTube embed or a direct file. */
export type Embed = { kind: "youtube"; id: string } | { kind: "file"; url: string };

/** Accepts watch/share/embed/shorts YouTube URLs, or a direct .mp4/.webm/.mov URL. */
export function parseVideo(raw: string): Embed | null {
  const url = raw.trim();
  if (!url) return null;
  const yt = url.match(
    /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{6,20})/i,
  );
  if (yt) return { kind: "youtube", id: yt[1] ?? "" };
  if (/^https:\/\/.*\.(mp4|webm|mov)(\?.*)?$/i.test(url)) return { kind: "file", url };
  return null;
}

/** The video a building plays: its reel, or failing that the first link that is a video. */
export function videoOf(b: { showcase?: { template: string; videoUrl?: string }; links: { url: string }[] }): Embed | null {
  if (b.showcase?.template === "reel") {
    const v = parseVideo(b.showcase.videoUrl ?? "");
    if (v) return v;
  }
  for (const l of b.links) {
    const v = parseVideo(l.url);
    if (v) return v;
  }
  return null;
}

/** The link the big button opens: the first link that isn't a video. */
export function launchOf<L extends { url: string }>(b: { links: L[] }): L | undefined {
  return b.links.find((l) => !parseVideo(l.url));
}

/** What that button says. Only games are played; most links are just something to look at. */
export const launchLabel = (b: { type: string; status: string }): string =>
  b.status === "lab" ? "Try it" : b.type === "arcade" ? "Play it" : "Check it out!";

/** True when clicking the building should open the experience card instead of the editor. */
export const hasExperience = (b: Parameters<typeof videoOf>[0]): boolean =>
  !!b.showcase || !!videoOf(b) || !!launchOf(b);

export const ytThumb = (id: string): string => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

export const ytEmbedUrl = (id: string): string =>
  `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1&playsinline=1`;

/**
 * Reads an image file and returns a resized JPEG (or PNG, to keep transparency) data URL (long edge capped), small
 * enough for localStorage. Falls back to the raw data URL if decoding fails.
 */
export function fileToDataUrl(file: File, maxDim = 1600, quality = 0.82, type: "image/jpeg" | "image/png" = "image/jpeg"): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read that file."));
    reader.onload = () => {
      const raw = reader.result as string;
      const img = new Image();
      img.onload = () => {
        // SVGs without width/height report 0: draw those at maxDim.
        const iw = img.width || maxDim;
        const ih = img.height || maxDim;
        const scale = Math.min(1, maxDim / Math.max(iw, ih));
        const w = Math.max(1, Math.round(iw * scale));
        const h = Math.max(1, Math.round(ih * scale));
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        const ctx = c.getContext("2d");
        if (!ctx) {
          resolve(raw);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(c.toDataURL(type, quality));
      };
      img.onerror = () => resolve(raw);
      img.src = raw;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Crops a logo to its content. Background = transparent pixels (alpha < 16) or, when the top-left
 * corner is opaque, pixels within 12 per channel of that corner colour. Adds 4% padding.
 * Returns the cropped PNG and the corner colour as hex (null when the corner is transparent).
 */
export function trimLogo(dataUrl: string): Promise<{ src: string; bg: string | null }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const w = img.width || 256;
      const h = img.height || 256;
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d");
      if (!ctx) return resolve({ src: dataUrl, bg: null });
      ctx.drawImage(img, 0, 0, w, h);
      const d = ctx.getImageData(0, 0, w, h).data;
      const [cr, cg, cb, ca] = [d[0], d[1], d[2], d[3]];
      const cornerOpaque = ca >= 16;
      let x0 = w;
      let y0 = h;
      let x1 = -1;
      let y1 = -1;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          if (d[i + 3] < 16) continue;
          if (cornerOpaque && Math.abs(d[i] - cr) <= 12 && Math.abs(d[i + 1] - cg) <= 12 && Math.abs(d[i + 2] - cb) <= 12) continue;
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
      const hex = (n: number) => n.toString(16).padStart(2, "0");
      const bg = cornerOpaque ? `#${hex(cr)}${hex(cg)}${hex(cb)}`.toUpperCase() : null;
      // Nothing but background: keep the image as it is.
      if (x1 < 0) return resolve({ src: dataUrl, bg });
      const cw = x1 - x0 + 1;
      const ch = y1 - y0 + 1;
      const px = Math.round(cw * 0.04);
      const py = Math.round(ch * 0.04);
      const out = document.createElement("canvas");
      out.width = cw + 2 * px;
      out.height = ch + 2 * py;
      const o = out.getContext("2d");
      if (!o) return resolve({ src: dataUrl, bg });
      if (bg) {
        o.fillStyle = bg;
        o.fillRect(0, 0, out.width, out.height);
      }
      o.drawImage(c, x0, y0, cw, ch, px, py, cw, ch);
      resolve({ src: out.toDataURL("image/png"), bg });
    };
    img.onerror = () => resolve({ src: dataUrl, bg: null });
    img.src = dataUrl;
  });
}
