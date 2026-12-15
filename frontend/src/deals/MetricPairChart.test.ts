import { describe, expect, it } from "vitest";
import { highOnBoth } from "./MetricPairChart";

describe("highOnBoth", () => {
  const points = [
    { x: 1, y: 10 },
    { x: 2, y: 40 },
    { x: 3, y: 20 },
    { x: 4, y: 50 },
    { x: 5, y: 30 },
  ];

  it("counts the deals above the x median, and those of them above the y median too", () => {
    // Medians are 3 and 30. Above 3 on x: (4, 50) and (5, 30). Of those, only (4, 50) is above 30 on y.
    expect(highOnBoth(points, 3, 30)).toEqual({ high: 2, alsoHigh: 1 });
  });

  it("does not count a deal that sits exactly on a median as above it", () => {
    expect(highOnBoth([{ x: 3, y: 30 }], 3, 30)).toEqual({ high: 0, alsoHigh: 0 });
    expect(highOnBoth([{ x: 4, y: 30 }], 3, 30)).toEqual({ high: 1, alsoHigh: 0 });
  });

  it("answers zero for no deals", () => {
    expect(highOnBoth([], 0, 0)).toEqual({ high: 0, alsoHigh: 0 });
  });
});
