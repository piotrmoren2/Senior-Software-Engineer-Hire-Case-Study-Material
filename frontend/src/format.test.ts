import { describe, expect, it } from "vitest";
import { formatMonth, formatPercent, formatPoints, formatQuarter, formatTimestamp, formatValue } from "./format";

describe("formatMonth and formatQuarter", () => {
  it("writes a month as its short name and year", () => {
    expect(formatMonth("2021-03")).toBe("Mar 2021");
    expect(formatMonth("2026-12")).toBe("Dec 2026");
  });

  it("writes a quarter-end date as the quarter it closes", () => {
    expect(formatQuarter("2021-03-31")).toBe("Q1 2021");
    expect(formatQuarter("2026-06-30")).toBe("Q2 2026");
    expect(formatQuarter("2026-12-31")).toBe("Q4 2026");
  });
});

describe("formatPercent", () => {
  it("shows a decimal as a percentage", () => {
    expect(formatPercent(0.0254)).toBe("2.54%");
    expect(formatPercent(-0.0343, 1)).toBe("-3.4%");
  });

  it("shows a missing value as a plain hyphen, never as zero", () => {
    expect(formatPercent(null)).toBe("-");
  });
});

describe("formatPoints", () => {
  it("writes a difference between two percentages in percentage points, always with its sign", () => {
    expect(formatPoints(0.0983)).toBe("+9.83 pp");
    expect(formatPoints(-0.021)).toBe("-2.10 pp");
    expect(formatPoints(0.1, 0)).toBe("+10 pp"); // on an axis
  });

  it("gives no sign to a difference that rounds to nothing", () => {
    expect(formatPoints(0)).toBe("0.00 pp");
    expect(formatPoints(-0.000001)).toBe("0.00 pp");
  });

  it("shows a missing value as a plain hyphen", () => {
    expect(formatPoints(null)).toBe("-");
  });
});

describe("formatValue", () => {
  it("gives each kind of metric its own unit", () => {
    expect(formatValue(6.66, "x")).toBe("6.66x"); // turns of leverage
    expect(formatValue(0.547, "pct")).toBe("54.7%"); // stored as a decimal
    expect(formatValue(334, "bps")).toBe("334 bps");
    expect(formatValue(99.19, "par")).toBe("99.19"); // % of par, shown bare
  });

  it("takes fewer digits when asked, for an axis", () => {
    expect(formatValue(6.66, "x", 1)).toBe("6.7x");
    expect(formatValue(0.547, "pct", 0)).toBe("55%");
  });

  it("shows a missing value as a plain hyphen", () => {
    expect(formatValue(null, "bps")).toBe("-");
  });
});

describe("formatTimestamp", () => {
  it("cuts an API timestamp to the minute", () => {
    expect(formatTimestamp("2026-12-15T05:07:31.123456Z")).toBe("2026-12-15 05:07");
  });
});
