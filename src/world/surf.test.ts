import { surfRange, waveHeight } from "./surf";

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
});
