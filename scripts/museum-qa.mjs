// End-to-end QA of the museum entrance, clicking like a visitor.
// Usage: node scripts/museum-qa.mjs <seed-url> <test-url> [mobile]
//   seed-url: the dev server (seeds a world through the store), test-url: the server to test (e.g. a production preview).
// Writes /tmp/qa-*.png and prints PASS/FAIL per step.
import { chromium } from "playwright";
const [seedUrl, testUrl, form] = process.argv.slice(2);
const mobile = form === "mobile";
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const viewport = mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 };
const tag = mobile ? "m" : "d";

// 1. Seed a world with three past projects on the dev server, then copy its storage.
const seed = await browser.newPage({ viewport });
await seed.goto(seedUrl);
await seed.waitForTimeout(1500);
const storage = await seed.evaluate(async () => {
  const { useWorldStore } = await import("/src/store/world.ts");
  const s = useWorldStore.getState();
  s.chooseHome("beach");
  s.setOwnerName("Gus");
  s.addBuilding({ name: "Floatplane Co", type: "office", asGig: true });
  const past = [
    ["Corner Bakery", "storefront", "Sourdough and a queue round the block"],
    ["Pixel Zine", "studio", "A quarterly print zine about tiny games"],
    ["Harbor Radio", "tower", "Late-night shows from the old pier"],
  ];
  for (const [name, type, oneLiner] of past) {
    const r = useWorldStore.getState().addBuilding({ name, type, oneLiner });
    useWorldStore.getState().setStatus(r.building.id, "past");
  }
  await new Promise((r) => setTimeout(r, 1200));
  localStorage.setItem("myworld.tip.move", "1");
  return JSON.stringify(Object.fromEntries(Object.entries(localStorage)));
});
await seed.close();

// 2. Open the site under test with that storage.
const page = await browser.newPage({ viewport });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.addInitScript((s) => {
  if (sessionStorage.getItem("qa-seeded")) return;
  for (const [k, v] of Object.entries(JSON.parse(s))) localStorage.setItem(k, v);
  sessionStorage.setItem("qa-seeded", "1");
}, storage);
await page.goto(testUrl);
await page.waitForTimeout(8000);
await page.keyboard.press("Escape"); // skip the intro tour if it shows
await page.waitForTimeout(4000);

const ok = (name, pass, extra = "") => console.log(`${pass ? "PASS" : "FAIL"} ${name}${extra ? ` (${extra})` : ""}`);
const shot = (n) => page.screenshot({ path: `/tmp/qa-${tag}-${n}.png`, timeout: 90000 });

const sign = page.getByRole("button", { name: /^Museum/ });
ok("museum sign on the map", (await sign.count()) > 0);
await shot(1);
// Click the museum building on the map (its sign can sit under the top bar).
const at = process.env.MUSEUM_XY?.split(",").map(Number);
if (at) await page.mouse.click(at[0], at[1]);
else await sign.first().dispatchEvent("click");
await page.waitForTimeout(2500);

const enterBtn = page.getByRole("button", { name: "Enter the museum" });
ok("foyer shows Past work", await page.locator("h2", { hasText: "Past work" }).last().isVisible());
ok("foyer lists projects", await page.getByText("Corner Bakery").first().isVisible());
ok("enter button visible", await enterBtn.isVisible());
await shot(2);

await enterBtn.click();
await page.waitForTimeout(500);
await shot(3);
await page.waitForTimeout(1800);
ok("doors gone after enter", (await enterBtn.count()) === 0);
const gallery = page.getByLabel("Gallery wall");
ok("gallery visible", await gallery.isVisible());
const look = page.getByRole("button", { name: /^Look closer at/ });
ok("centre piece clickable", (await look.count()) > 0);
await shot(4);

// Click the centred frame -> close-up.
await look.first().click();
await page.waitForTimeout(1200);
ok("close-up opens", await page.getByRole("button", { name: "Back to the wall" }).isVisible());
await shot(5);
await page.getByRole("button", { name: "Back to the wall" }).click();
await page.waitForTimeout(800);

if (!mobile) {
  await page.getByRole("button", { name: "Next piece" }).click();
  await page.waitForTimeout(1200);
  const count = await page.getByText(/\d of \d/).first().textContent();
  ok("next arrow moves", count?.startsWith("2 of"), count ?? "");
}

await page.getByRole("button", { name: "Leave museum" }).click();
await page.waitForTimeout(3000);
ok("left the museum", (await page.getByRole("dialog", { name: "Museum of past work" }).count()) === 0);
await shot(6);
ok("no page errors", errors.length === 0, errors.slice(0, 2).join(" | "));
await browser.close();
