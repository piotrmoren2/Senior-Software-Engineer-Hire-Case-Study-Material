import { describe, expect, it } from "vitest";
import { dataset } from "./data";
import { monthsBetween, returnSeries } from "./returns";
import { riskStats } from "./risk";
import { rollingVolatility } from "./rolling";

/** The rolling figures of made-up monthly returns, one a month from January 2021, with all of them selected. */
const rolling = (values: (number | null)[]) => {
  const months = values.map((_, i) => `${2021 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`);
  return rollingVolatility(new Map(months.map((month, i) => [month, values[i]])), months, months);
};
const steady = (count: number) => Array<number>(count).fill(0.01);

/** The rolling figures of an index in the data file, over all of its months, or for one of them. */
const figures = (id: string) => rollingVolatility(dataset.returns.get(id)!, dataset.months, dataset.months);
const figure = (id: string, month: string) => figures(id)[dataset.months.indexOf(month)];

describe("rollingVolatility", () => {
  it("is the sample standard deviation of 12 monthly returns times the square root of 12", () => {
    // 13% and eleven months of 1%: mean 2%, squared distances from it 11^2 + 11 * 1^2 = 132, and 132 / 11 = 12.
    // So sqrt(12)% a month, which times sqrt(12) is 12% a year.
    expect(rolling([0.13, ...steady(11)])[11]).toBeCloseTo(0.12, 10);
  });

  it("drops the oldest month as it takes in a new one", () => {
    expect(rolling([0.13, ...steady(12)])[12]).toBeCloseTo(0, 10); // twelve months of 1%: the 13% has left
  });

  it("is unknown for the first 11 months of the file, which do not have 12 to look back over", () => {
    expect(rolling(steady(12)).map((value) => value === null)).toEqual([...Array(11).fill(true), false]);
  });

  it("is unknown while a missing month is among the 12, and known again once it has left them", () => {
    const result = rolling([0.13, ...steady(11), null, ...steady(12)]);
    expect(result[11]).toBeCloseTo(0.12, 10);
    expect(result.slice(12, 24)).toEqual(Array(12).fill(null)); // the missing month and the 11 after it
    expect(result[24]).toBeCloseTo(0, 10);
  });

  it("gives a month the same figure whatever range is selected, from the first month of the range", () => {
    const from2020 = monthsBetween(dataset.months, "2020-01", "2026-10");
    const result = rollingVolatility(dataset.returns.get("HF-COMP")!, dataset.months, from2020);
    expect(result[0]).not.toBeNull();
    expect(result).toEqual(figures("HF-COMP").slice(-from2020.length));
  });

  it("ends a range of exactly 12 months on the volatility that the risk table gives for that range", () => {
    const year = monthsBetween(dataset.months, "2020-01", "2020-12");
    for (const { id } of dataset.indexes) {
      const returns = dataset.returns.get(id)!;
      const inTable = riskStats(returnSeries(returns, year)).annualisedVolatility;
      expect(inTable).not.toBeNull();
      expect(rollingVolatility(returns, dataset.months, year)[11]).toBe(inTable);
    }
  });
});

// The expected figures were worked out separately, with pandas from the same file: rolling(12).std() * sqrt(12).
describe("rolling volatility in the assessment data", () => {
  it("matches pandas from the first month that has a figure to the last", () => {
    expect(figure("HF-COMP", "2018-12")).toBeCloseTo(0.027102293, 9);
    expect(figure("HF-COMP", "2026-10")).toBeCloseTo(0.0261083191, 9);
    expect(figure("HF-EQ-MN", "2019-01")).toBeCloseTo(0.0139442349, 9); // the lowest of any index
    expect(figure("HF-EQ-LS", "2023-03")).toBeCloseTo(0.1288616861, 9); // the highest of any index
  });

  it("was highest for the composite in April 2020, at 5.75% a year, and fell once March 2020 had left the 12 months", () => {
    const composite = figures("HF-COMP");
    const highest = Math.max(...composite.map((value) => value ?? 0));
    expect(highest).toBeCloseTo(0.0575055647, 9);
    expect(dataset.months[composite.indexOf(highest)]).toBe("2020-04");
    expect(figure("HF-COMP", "2021-02")).toBeCloseTo(0.050316868, 9);
    expect(figure("HF-COMP", "2021-03")).toBeCloseTo(0.0371694476, 9);
  });

  it("stops for Special Situations at August 2026, the last month before its two missing ones", () => {
    expect(figure("HF-ED-SS", "2026-08")).toBeCloseTo(0.0559074989, 9);
    expect(figures("HF-ED-SS").slice(-2)).toEqual([null, null]);
  });
});
