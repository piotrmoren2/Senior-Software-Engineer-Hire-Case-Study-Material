import { describe, expect, it } from "vitest";
import { dataset } from "./data";
import { monthsBetween } from "./returns";
import { chartRows, rowsShown, toCsv, viewRows } from "./view";

const pick = (...ids: string[]) => dataset.indexes.filter((index) => ids.includes(index.id));

describe("rowsShown (the zoom)", () => {
  const rows = viewRows(dataset, pick("HF-COMP", "HF-EQ"), dataset.months);
  const zoomed = rowsShown(rows, { from: "2020-03", to: "2020-12" });

  it("keeps the months inside the zoom, for every selected index", () => {
    expect(zoomed).toHaveLength(2 * 10);
    expect([zoomed[0].month, zoomed[9].month]).toEqual(["2020-03", "2020-12"]);
  });

  it("does not change a single figure: returns still compound from the first month of the selected range", () => {
    for (const row of zoomed) expect(row).toEqual(rows.find((all) => all.indexId === row.indexId && all.month === row.month));
  });

  it("is not the same as selecting those months as the range, which starts the compounding again", () => {
    const restarted = viewRows(dataset, pick("HF-COMP"), monthsBetween(dataset.months, "2020-03", "2020-12"));
    expect(restarted[0].cumulative).toBeCloseTo(restarted[0].monthly!, 12);
    expect(zoomed[0].cumulative).not.toBeCloseTo(restarted[0].cumulative!, 3);
  });

  it("shows every row when there is no zoom", () => {
    expect(rowsShown(rows, null)).toEqual(rows);
  });
});

describe("chartRows", () => {
  it("gives one row per month with a value for each index, for the measure asked for", () => {
    const rows = viewRows(dataset, pick("HF-COMP", "HF-EQ"), ["2020-01", "2020-02"]);
    const chart = chartRows(rows, "monthly");
    expect(chart.map((row) => row.month)).toEqual(["2020-01", "2020-02"]);
    expect(chart[1]).toEqual({ month: "2020-02", "HF-COMP": dataset.returns.get("HF-COMP")!.get("2020-02"), "HF-EQ": dataset.returns.get("HF-EQ")!.get("2020-02") });
  });
});

describe("export", () => {
  it("writes one line per index per month with every measure, and blanks for missing values", () => {
    const csv = toCsv(viewRows(dataset, pick("HF-ED-SS"), ["2026-08", "2026-09"]));
    const lines = csv.trim().split("\r\n");
    expect(lines[0]).toBe("date,index_id,index_name,monthly_return,cumulative_return,drawdown,cumulative_excess_return,rolling_volatility_12m");
    expect(lines).toHaveLength(3);
    expect(lines[1]).toMatch(/^2026-08-31,HF-ED-SS,Special Situations,-?\d\.\d+(,-?\d\.\d{8}){4}$/);
    expect(lines[2]).toBe("2026-09-30,HF-ED-SS,Special Situations,,,,,");
  });
});
