import { describe, expect, it } from "vitest";
import { readWorld, withWorldTags } from "../../api/_preview";
import html from "../../index.html?raw";

describe("world link previews", () => {
  it("names the world and uses its pitch", () => {
    const out = withWorldTags(html, readWorld(JSON.stringify({ ownerName: "Alex", pitch: "Builds <things> & \"stuff\"" })), "https://x/w/alex");
    expect(out).toContain('<meta property="og:title" content="Alex’s world" />');
    expect(out).toContain('content="Builds &lt;things&gt; &amp; &quot;stuff&quot;"');
    expect(out).toContain("<title>Alex’s world · myworld</title>");
    expect(out).toContain('<meta name="twitter:title" content="Alex’s world" />');
    expect(out).toContain('og:image" content="__SITE_URL__/og.jpg"');
  });

  it("falls back to a tour line without a pitch, and leaves unnamed worlds alone", () => {
    expect(withWorldTags(html, { ownerName: "Jake" }, "u")).toContain("Take a tour of Jake’s little town");
    expect(withWorldTags(html, {}, "u")).toBe(html);
    expect(readWorld("not json")).toEqual({});
  });
});
