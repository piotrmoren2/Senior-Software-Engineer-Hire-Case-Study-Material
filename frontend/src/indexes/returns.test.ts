import { describe, expect, it } from "vitest";
import { dataset } from "./data";
import { lastMonths, missingMonths, monthsBetween, returnSeries } from "./returns";
import { toCsv, viewRows } from "./view";

const monthly = new Map<string, number | null>([
  ["2021-01", 0.1],
  ["2021-02", -0.5],
  ["2021-03", 0.2],
  ["2021-04", null],
  ["2021-05", 0.05],
]);
const months = [...monthly.keys()];

describe("returnSeries", () => {
  it("compounds from the first month of the range: product(1 + r) - 1", () => {
    const series = returnSeries(monthly, ["2021-01", "2021-02", "2021-03"]);
    expect(series.map((point) => point.cumulative)).toEqual([
      expect.closeTo(0.1, 10), // 1.1 - 1
      expect.closeTo(-0.45, 10), // 1.1 * 0.5 - 1
      expect.closeTo(-0.34, 10), // 1.1 * 0.5 * 1.2 - 1
    ]);
  });

  it("starts again when the range starts later", () => {
    const series = returnSeries(monthly, ["2021-02", "2021-03"]);
    expect(series[0].cumulative).toBeCloseTo(-0.5, 10);
    expect(series[1].cumulative).toBeCloseTo(-0.4, 10); // 0.5 * 1.2 - 1
  });

  it("keeps the monthly values as they are", () => {
    expect(returnSeries(monthly, months).map((point) => point.monthly)).toEqual([0.1, -0.5, 0.2, null, 0.05]);
  });

  it("does not compound through a missing month: cumulative is unknown from there on", () => {
    const series = returnSeries(monthly, months);
    expect(series[2].cumulative).toBeCloseTo(-0.34, 10);
    expect(series[3].cumulative).toBeNull();
    expect(series[4].cumulative).toBeNull();
  });

  it("treats a month the index does not have at all as missing", () => {
    expect(returnSeries(monthly, ["2020-12", "2021-01"]).map((point) => point.cumulative)).toEqual([null, null]);
  });

  it("lists the missing months", () => {
    expect(missingMonths(returnSeries(monthly, months))).toEqual(["2021-04"]);
  });
});

describe("monthsBetween", () => {
  it("includes both ends", () => {
    expect(monthsBetween(months, "2021-02", "2021-04")).toEqual(["2021-02", "2021-03", "2021-04"]);
  });
});

describe("lastMonths (the quick ranges)", () => {
  it("takes the most recent months", () => {
    expect(lastMonths(months, 2)).toEqual(["2021-04", "2021-05"]);
  });

  it("gives everything when asked for more than there is", () => {
    expect(lastMonths(months, 60)).toEqual(months);
    expect(lastMonths(months, Infinity)).toEqual(months);
  });

  it("makes 1Y of the data file run from Nov 2025 to Oct 2026", () => {
    const year = lastMonths(dataset.months, 12);
    expect([year[0], year[11], year.length]).toEqual(["2025-11", "2026-10", 12]);
  });
});

describe("the assessment data file", () => {
  it("has 13 indexes over 106 months, composite first, each strategy followed by its sub-strategies", () => {
    expect(dataset.indexes).toHaveLength(13);
    expect(dataset.months).toHaveLength(106);
    expect([dataset.months[0], dataset.months[105]]).toEqual(["2018-01", "2026-10"]);
    expect(dataset.indexes.slice(0, 4).map((index) => index.id)).toEqual(["HF-COMP", "HF-EQ", "HF-EQ-LS", "HF-EQ-MN"]);
  });

  it("is complete except Special Situations, which has no value for its last two months", () => {
    const gaps = dataset.indexes.flatMap((index) =>
      missingMonths(returnSeries(dataset.returns.get(index.id)!, dataset.months)).map((month) => `${index.id} ${month}`),
    );
    expect(gaps).toEqual(["HF-ED-SS 2026-09", "HF-ED-SS 2026-10"]);
  });
});

describe("export", () => {
  it("writes one line per index per month, with blanks for missing values", () => {
    const special = dataset.indexes.filter((index) => index.id === "HF-ED-SS");
    const csv = toCsv(viewRows(dataset, special, ["2026-08", "2026-09"]));
    const lines = csv.trim().split("\r\n");
    expect(lines[0]).toBe("date,index_id,index_name,monthly_return,cumulative_return,drawdown");
    expect(lines).toHaveLength(3);
    expect(lines[1]).toMatch(/^2026-08-31,HF-ED-SS,Special Situations,-?\d\.\d+,-?\d\.\d{8},-?\d\.\d{8}$/);
    expect(lines[2]).toBe("2026-09-30,HF-ED-SS,Special Situations,,,");
  });
});
