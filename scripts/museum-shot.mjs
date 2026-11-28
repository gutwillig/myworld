// Visual check for the museum: the building on the map, the gallery wall, and a close-up.
// Needs the dev server on :5180. Output: /tmp/museum-1..4.png (desktop) and /tmp/museum-m.png (phone).
import { chromium } from "playwright";
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const mobile = process.argv[2] === "mobile";
const page = await browser.newPage({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 } });
page.on("pageerror", (e) => console.log("PAGEERROR", e.stack?.split("\n").slice(0, 4).join(" / ")));
await page.addInitScript(() => localStorage.setItem("myworld.tip.move", "1"));
await page.goto("http://localhost:5180/");
await page.waitForTimeout(1500);
await page.evaluate(async () => {
  const { useWorldStore } = await import("/src/store/world.ts");
  useWorldStore.getState().chooseHome("beach");
  useWorldStore.getState().setOwnerName("Gus");
  const s = useWorldStore.getState();
  s.addBuilding({ name: "Floatplane Co", type: "office", asGig: true });
  const past = [
    ["Corner Bakery", "shop", "Sourdough and a queue round the block", { template: "scrapbook", tagline: "Five years of early mornings", shots: [{ id: "a", src: "https://picsum.photos/id/431/800/600", caption: "Opening day" }] }],
    ["Pixel Zine", "studio", "A quarterly print zine about tiny games", undefined],
    ["Harbor Radio", "tower", "Late-night shows from the old pier", { template: "reel", tagline: "Three seasons on air", videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" }],
  ];
  for (const [name, type, oneLiner, showcase] of past) {
    const r = useWorldStore.getState().addBuilding({ name, type, oneLiner });
    const id = r.building.id;
    if (showcase) useWorldStore.getState().updateBuilding(id, { showcase, links: [{ label: "Website", url: "https://example.com" }] });
    useWorldStore.getState().setStatus(id, "past");
  }
});
await page.waitForTimeout(1500);
await page.reload();
await page.waitForTimeout(6000);
await page.keyboard.press("Escape");
await page.waitForTimeout(6000);
if (!mobile) await page.screenshot({ path: "/tmp/museum-1.png", timeout: 90000 });
await page.evaluate(async () => {
  const { useMuseum } = await import("/src/museum/state.ts");
  useMuseum.getState().enter();
});
await page.waitForTimeout(1200);
if (!mobile) await page.screenshot({ path: "/tmp/museum-2.png", timeout: 90000 });
await page.waitForTimeout(3000);
await page.screenshot({ path: mobile ? "/tmp/museum-m.png" : "/tmp/museum-3.png", timeout: 90000 });
if (!mobile) {
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(1500);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(1500);
  await page.screenshot({ path: "/tmp/museum-4.png", timeout: 90000 });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(600);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(5000);
  await page.screenshot({ path: "/tmp/museum-5.png", timeout: 90000 });
}
console.log("DONE");
await browser.close();
