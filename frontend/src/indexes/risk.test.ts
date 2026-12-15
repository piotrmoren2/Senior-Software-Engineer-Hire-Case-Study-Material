import { describe, expect, it } from "vitest";
import { dataset } from "./data";
import { childrenOf, deviation, mostUnusualMonth, underneath, usualMonth } from "./drivers";
import { returnSeries } from "./returns";
import { drawdowns, riskStats } from "./risk";

const series = (values: (number | null)[]) => {
  const months = values.map((_, i) => `2021-${String(i + 1).padStart(2, "0")}`);
  return returnSeries(new Map(months.map((month, i) => [month, values[i]])), months);
};

describe("drawdowns", () => {
  it("is 0 at a peak and the fall from the peak below it", () => {
    // levels 1.1, 0.55, 0.66: the peak is 1.1
    const result = drawdowns(series([0.1, -0.5, 0.2]));
    expect(result[0]).toBe(0);
    expect(result[1]).toBeCloseTo(-0.5, 10);
    expect(result[2]).toBeCloseTo(-0.4, 10);
  });

  it("counts the level at the start of the range as the first peak", () => {
    const result = drawdowns(series([-0.1, 0.2])); // levels 0.9, 1.08
    expect(result[0]).toBeCloseTo(-0.1, 10);
    expect(result[1]).toBe(0);
  });

  it("is unknown from the first missing month", () => {
    expect(drawdowns(series([0.1, null, 0.1]))).toEqual([0, null, null]);
  });
});

describe("riskStats", () => {
  it("annualises a steady 1% a month to what twelve of them compound to, with no volatility", () => {
    const stats = riskStats(series(Array(12).fill(0.01)));
    expect(stats.months).toBe(12);
    expect(stats.totalReturn).toBeCloseTo(1.01 ** 12 - 1, 10);
    expect(stats.annualisedReturn).toBeCloseTo(1.01 ** 12 - 1, 10);
    expect(stats.annualisedVolatility).toBeCloseTo(0, 10);
    expect(stats.maxDrawdown).toBeNull();
  });

  it("annualises over two years by taking the yearly rate", () => {
    const stats = riskStats(series(Array(24).fill(0.01)));
    expect(stats.annualisedReturn).toBeCloseTo(1.01 ** 12 - 1, 10);
  });

  it("measures volatility as the sample standard deviation of months times the square root of 12", () => {
    // +2%, -2% six times: mean 0, sample variance 12 * 0.02^2 / 11
    const stats = riskStats(series(Array.from({ length: 12 }, (_, i) => (i % 2 === 0 ? 0.02 : -0.02))));
    expect(stats.annualisedVolatility).toBeCloseTo(Math.sqrt((12 * 0.02 ** 2) / 11) * Math.sqrt(12), 10);
  });

  it("does not annualise fewer than 12 months", () => {
    const stats = riskStats(series([0.01, 0.02, -0.01]));
    expect(stats.annualisedReturn).toBeNull();
    expect(stats.annualisedVolatility).toBeNull();
    expect(stats.totalReturn).toBeCloseTo(1.01 * 1.02 * 0.99 - 1, 10);
  });

  it("finds the best and worst months", () => {
    const stats = riskStats(series([0.01, -0.03, 0.04, -0.02]));
    expect(stats.worst).toEqual({ month: "2021-02", value: -0.03 });
    expect(stats.best).toEqual({ month: "2021-03", value: 0.04 });
  });

  it("gives the deepest drawdown with its peak, trough and recovery", () => {
    // levels 1.10, 0.99, 0.891, 1.0692, 1.176...: peak Jan, trough Mar (-19%), back above 1.10 in May
    const stats = riskStats(series([0.1, -0.1, -0.1, 0.2, 0.1]));
    expect(stats.maxDrawdown!.depth).toBeCloseTo(0.9 * 0.9 - 1, 10);
    expect(stats.maxDrawdown).toMatchObject({ peak: "2021-01", trough: "2021-03", recovery: "2021-05" });
  });

  it("says when a drawdown starts from the range's opening level and never recovers", () => {
    const stats = riskStats(series([-0.1, 0.05]));
    expect(stats.maxDrawdown).toMatchObject({ peak: null, trough: "2021-01", recovery: null });
  });

  it("uses only the months before the first missing one", () => {
    const stats = riskStats(series([0.01, 0.02, null, -0.5]));
    expect(stats.months).toBe(2);
    expect(stats.worst).toEqual({ month: "2021-01", value: 0.01 });
  });

  it("copes with a range that has no data at all", () => {
    expect(riskStats(series([null, null]))).toMatchObject({ months: 0, totalReturn: null, maxDrawdown: null });
  });
});

describe("unusual months and what sits underneath", () => {
  const composite = dataset.indexes[0];
  const compositeReturns = dataset.returns.get(composite.id)!;
  const usual = usualMonth(compositeReturns);

  it("measures a month against the index's own usual month", () => {
    expect(deviation(usual.mean, usual)).toBe(0);
    expect(deviation(usual.mean + 2 * usual.spread, usual)).toBeCloseTo(2, 10);
  });

  it("finds March 2020 as the composite's most unusual month, about 3.8 standard deviations down", () => {
    expect(mostUnusualMonth(compositeReturns, dataset.months, usual)).toBe("2020-03");
    expect(deviation(compositeReturns.get("2020-03")!, usual)).toBeCloseTo(-3.8, 1);
  });

  it("looks only inside the months it is given", () => {
    expect(mostUnusualMonth(compositeReturns, ["2021-01", "2021-02"], usual)).toMatch(/^2021-0[12]$/);
    expect(mostUnusualMonth(new Map([["2021-01", null]]), ["2021-01"], usual)).toBeNull();
  });

  it("puts the four strategies under the composite and two sub-strategies under each strategy", () => {
    expect(childrenOf(dataset.indexes, composite.id).map((index) => index.level)).toEqual(Array(4).fill("strategy"));
    expect(childrenOf(dataset.indexes, "HF-EQ").map((index) => index.id)).toEqual(["HF-EQ-LS", "HF-EQ-MN"]);
  });

  it("shows a sub-strategy beside its strategy and its sibling, since nothing is under it", () => {
    const sub = dataset.indexes.find((index) => index.id === "HF-EQ-LS")!;
    expect(underneath(dataset.indexes, sub)).toMatchObject({ areChildren: false });
    expect(underneath(dataset.indexes, sub).rows.map((index) => index.id)).toEqual(["HF-EQ", "HF-EQ-MN"]);
    expect(underneath(dataset.indexes, composite).areChildren).toBe(true);
  });
});
