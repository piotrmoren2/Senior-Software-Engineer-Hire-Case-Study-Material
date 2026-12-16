import { describe, expect, it } from "vitest";
import { formatPercent } from "./format";
import { digitsNeeded, formatGridline, gridlines } from "./gridlines";

/** How the index charts label a gridline. */
const percent = (value: number) => formatPercent(value, digitsNeeded(value * 100));
const labels = (...values: (number | null)[]) => gridlines(values).map(percent);

describe("gridlines", () => {
  it("count in round steps, from at or below the lowest value to at or above the highest", () => {
    expect(labels(-0.013, 0.157)).toEqual(["-5%", "0%", "5%", "10%", "15%", "20%"]);
    expect(labels(-0.086, 0.603)).toEqual(["-20%", "0%", "20%", "40%", "60%", "80%"]);
    expect(labels(-0.101, 0)).toEqual(["-12.5%", "-10%", "-7.5%", "-5%", "-2.5%", "0%"]);
  });

  it("do not go past a value that is on a gridline itself", () => {
    expect(labels(0, 0.15)).toEqual(["0%", "5%", "10%", "15%"]);
    expect(labels(-0.3, 0.3)).toEqual(["-40%", "-20%", "0%", "20%", "40%"]);
  });

  it("are three to seven, for values of any size, and hold every value between the first and the last", () => {
    for (const size of [0.00037, 0.0081, 0.094, 0.11, 0.26, 0.5001, 1, 7.3, 640]) {
      for (const low of [-size, -size / 3, 0, size * 4]) {
        const lines = gridlines([low, low + size]);
        expect(lines.length).toBeGreaterThanOrEqual(3);
        expect(lines.length).toBeLessThanOrEqual(7);
        expect(lines[0]).toBeLessThanOrEqual(low + size * 1e-6);
        expect(lines.at(-1)).toBeGreaterThanOrEqual(low + size * (1 - 1e-6));
      }
    }
  });

  it("pass over missing values, and still make an axis for one value or for none", () => {
    expect(labels(null, 0.02, null, 0.11)).toEqual(labels(0.02, 0.11));
    for (const lines of [gridlines([0.04]), gridlines([0]), gridlines([null]), gridlines([])]) expect(lines.length).toBeGreaterThanOrEqual(2);
  });
});

describe("the label of a gridline", () => {
  it("is the gridline's own value, with no digit more than it needs", () => {
    expect([-0.25, 0, 0.25, 0.5].map(percent)).toEqual(["-25%", "0%", "25%", "50%"]);
    expect([0, 0.025, 0.05, 0.075].map(percent)).toEqual(["0%", "2.5%", "5%", "7.5%"]); // not 3% and 8%
  });

  it("is not misled by floating point", () => {
    expect([0.07 * 100, 0.57 * 100]).not.toEqual([7, 57]);
    expect([0.07, 0.57].map(percent)).toEqual(["7%", "57%"]);
  });

  it("tells the gridlines of a short and quiet stretch apart, with four digits at the most", () => {
    expect([-0.0002, -0.00015, -0.0001].map(percent)).toEqual(["-0.02%", "-0.015%", "-0.01%"]);
    expect(digitsNeeded(6.53985)).toBe(4);
  });

  it("is written in the unit of the metric on the deal charts", () => {
    expect([0.0075, 0.015].map((value) => formatGridline(value, "pct"))).toEqual(["0.75%", "1.5%"]);
    expect([2.5, 5].map((value) => formatGridline(value, "x"))).toEqual(["2.5x", "5x"]);
    expect([412.5, 450].map((value) => formatGridline(value, "bps"))).toEqual(["412.5 bps", "450 bps"]);
    expect([97.5, 100].map((value) => formatGridline(value, "par"))).toEqual(["97.5", "100"]);
  });
});
