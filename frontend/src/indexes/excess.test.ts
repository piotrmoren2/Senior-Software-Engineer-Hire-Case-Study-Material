import { describe, expect, it } from "vitest";
import { dataset } from "./data";
import { excessReturns } from "./excess";
import { monthsBetween, returnSeries } from "./returns";
import { viewRows } from "./view";

const series = (values: (number | null)[]) => {
  const months = values.map((_, i) => `2021-${String(i + 1).padStart(2, "0")}`);
  return returnSeries(new Map(months.map((month, i) => [month, values[i]])), months);
};

describe("excessReturns", () => {
  it("is the index's cumulative return minus the composite's: 50% against 40% is 10 points ahead, not the ratio's 7.1%", () => {
    const result = excessReturns(series([0.5, 0.1]), series([0.4, 0.2])); // 50% and 65% against 40% and 68%
    expect(result).toEqual([expect.closeTo(0.1, 10), expect.closeTo(-0.03, 10)]);
  });

  it("is negative for an index that is behind, even when it made money", () => {
    const result = excessReturns(series([0.02, 0.05]), series([0.1, 0])); // 2% and 7.1% against 10% and 10%
    expect(result).toEqual([expect.closeTo(-0.08, 10), expect.closeTo(-0.029, 10)]);
  });

  it("is 0 throughout for the composite against itself", () => {
    const composite = series([0.1, -0.5, 0.2]);
    expect(excessReturns(composite, composite)).toEqual([0, 0, 0]);
  });

  it("is unknown from the first month the index is missing, and from the first month the composite is", () => {
    const [complete, gap] = [series([0.1, 0.1, 0.1]), series([0, null, 0])];
    expect(excessReturns(gap, complete)).toEqual([expect.closeTo(-0.1, 10), null, null]);
    expect(excessReturns(complete, gap)).toEqual([expect.closeTo(0.1, 10), null, null]);
  });

  it("starts both sides again when the range starts later, so who is ahead can change", () => {
    const index = new Map([["2021-01", 0.5], ["2021-02", 0.1]]);
    const composite = new Map([["2021-01", 0.2], ["2021-02", 0.3]]);
    const inFebruary = (months: string[]) => excessReturns(returnSeries(index, months), returnSeries(composite, months)).at(-1);
    expect(inFebruary(["2021-01", "2021-02"])).toBeCloseTo(0.09, 10); // 1.5 * 1.1 - 1.2 * 1.3
    expect(inFebruary(["2021-02"])).toBeCloseTo(-0.2, 10); // 0.1 - 0.3
  });
});

// The expected figures were worked out separately with pandas, straight from the CSV.
describe("the strategies against the composite in the data file", () => {
  const strategies = dataset.indexes.filter((index) => index.level === "strategy");
  const inOctober2026 = (from: string) => {
    const rows = viewRows(dataset, strategies, monthsBetween(dataset.months, from, "2026-10"));
    return Object.fromEntries(rows.filter((row) => row.month === "2026-10").map((row) => [row.indexId, row.excess]));
  };

  it("has Equity Hedge and Event Driven ahead since January 2018, Relative Value and Macro behind", () => {
    expect(inOctober2026("2018-01")).toEqual({
      "HF-EQ": expect.closeTo(0.09826131, 8),
      "HF-ED": expect.closeTo(0.16476725, 8),
      "HF-RV": expect.closeTo(-0.13556402, 8),
      "HF-MA": expect.closeTo(-0.23816416, 8),
    });
  });

  it("has smaller gaps since January 2020, because both sides start again there", () => {
    expect(inOctober2026("2020-01")).toEqual({
      "HF-EQ": expect.closeTo(0.05072052, 8),
      "HF-ED": expect.closeTo(0.09095001, 8),
      "HF-RV": expect.closeTo(-0.08971318, 8),
      "HF-MA": expect.closeTo(-0.12342508, 8),
    });
  });

  it("gives an index the same figures whether or not the composite is ticked", () => {
    const composite = dataset.indexes[0];
    const ticked = viewRows(dataset, [composite, ...strategies], dataset.months);
    expect(viewRows(dataset, strategies, dataset.months)).toEqual(ticked.filter((row) => row.indexId !== composite.id));
  });

  it("has no figure for Special Situations after August 2026, its last known month", () => {
    const situations = dataset.indexes.filter((index) => index.id === "HF-ED-SS");
    const rows = viewRows(dataset, situations, dataset.months);
    expect(rows.slice(-3).map((row) => row.excess)).toEqual([expect.closeTo(0.18795835, 8), null, null]);
  });
});
