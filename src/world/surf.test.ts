import { DOCK, SHORE } from "@/grid/archipelago";
import { terrainProfile } from "@/grid/terrainProfile";
import { calmByPier, surfRange, waveHeight } from "./surf";

describe("surf", () => {
  it("reads like a surf report", () => {
    expect(surfRange(0.4)).toBe("Under 1 ft");
    expect(surfRange(2.3)).toBe("2\u20133 ft");
    expect(surfRange(4.46)).toBe("4\u20135 ft");
  });
  it("grows with the day but never swamps the island", () => {
    expect(waveHeight(5)).toBeGreaterThan(waveHeight(2));
    expect(waveHeight(40)).toBeLessThan(0.32);
  });
  it("stays under the pier's planks and the moored plane, even on a huge day", () => {
    const underPlanks = -0.085 - (terrainProfile("beach").waterY + 0.03);
    for (const spot of [DOCK.root, DOCK.tip, DOCK.mooring])
      for (const side of [-0.4, 0, 0.4]) expect(calmByPier(waveHeight(40), spot.x * SHORE.x + spot.z * SHORE.z + side)).toBeLessThan(underPlanks);
    expect(calmByPier(0.3, -4)).toBeCloseTo(0.3);
  });
});
