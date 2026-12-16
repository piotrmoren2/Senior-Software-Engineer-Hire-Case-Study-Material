// The HF indexes screen: choosing indexes and months, the figures, the export, and following an unusual month.
import { expect, test } from "@playwright/test";
import { asShown, dataRows, exportCsv, linesIn, pickRange, plotsIn } from "./indexes";
import { openTab } from "./tabs";

test.beforeEach(({ page }) => page.goto("/"));

test("the screen opens on the cumulative return of the composite and its four strategies, over the whole history", async ({ page }) => {
  await expect(page.getByRole("tab")).toHaveText(
    ["Cumulative", "Monthly", "Excess return", "Drawdown and volatility", "Return and risk", "Month by month", "Data"],
  );
  const view = page.getByRole("tabpanel", { name: "Cumulative" });
  await expect(view).toContainText("Compounded from Jan 2018, the first month of the selected range.");
  await expect(linesIn(view)).toHaveCount(5);
  await expect(page.getByRole("button", { name: /^To / })).toHaveText("Oct 2026");
  await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(5);
  for (const name of ["HF Composite", "Equity Hedge", "Event Driven", "Relative Value", "Macro"]) {
    await expect(page.getByRole("checkbox", { name, exact: true })).toBeChecked();
  }
});

test("ticking an index draws its line on every chart, and with none ticked the screen says what to do", async ({ page }) => {
  await page.getByRole("checkbox", { name: "Merger Arbitrage" }).check();
  await expect(linesIn(page.getByRole("tabpanel", { name: "Cumulative" }))).toHaveCount(6);
  const view = await openTab(page, "Monthly");
  await expect(linesIn(view)).toHaveCount(6);
  await page.getByRole("checkbox", { name: "Merger Arbitrage" }).uncheck();
  await page.getByRole("checkbox", { name: "Equity Hedge" }).uncheck();
  await expect(linesIn(view)).toHaveCount(4);

  await page.getByRole("button", { name: "None" }).click();
  await expect(view).toHaveText("Select at least one index to see this view.");
  await expect(page.getByRole("button", { name: "Export CSV" })).toBeDisabled();
});

test("a later first month starts the compounding again: there, cumulative return is the month's own return", async ({ page }) => {
  await pickRange(page, "Mar 2020", "Dec 2020");
  await expect(page.getByRole("tabpanel", { name: "Cumulative" })).toContainText("Compounded from Mar 2020");

  const rows = await dataRows(page, 5 * 10);
  const firstMonth = rows.filter((row) => row.Month === "Mar 2020");
  expect(firstMonth).toHaveLength(5);
  for (const row of firstMonth) expect(row["Cumulative return"]).toBe(row["Monthly return"]);
});

test("the export holds exactly the rows of the Data tab, with an empty cell and not a zero for a missing month", async ({ page }) => {
  await page.getByRole("checkbox", { name: "Special Situations" }).check();
  await page.getByRole("button", { name: "1Y" }).click();
  const shown = await dataRows(page, 6 * 12);
  const file = await exportCsv(page);
  expect(file.name).toBe("hf-index-returns_2025-11_2026-10.csv");
  expect(file.rows.map(asShown)).toEqual(shown);

  const missing = file.rows.filter((row) => row.monthly_return === "");
  expect(missing.map((row) => `${row.index_name} ${row.date}`)).toEqual(["Special Situations 2026-09-30", "Special Situations 2026-10-31"]);
});

test("excess return is an index's cumulative return minus the composite's, which is the zero line of its chart", async ({ page }) => {
  const rows = await dataRows(page, 5 * 106);
  const composite = rows.filter((row) => row.Index === "HF Composite");
  const equityHedge = rows.filter((row) => row.Index === "Equity Hedge");
  for (const [i, row] of equityHedge.entries()) {
    const difference = Number.parseFloat(row["Cumulative return"]) - Number.parseFloat(composite[i]["Cumulative return"]);
    // The table rounds all three figures to two digits after the point, so one digit is what they have to agree on.
    expect(Number.parseFloat(row["Excess return"])).toBeCloseTo(difference, 1);
  }
  expect(equityHedge[105]["Excess return"]).toBe("+9.83 pp");

  const view = await openTab(page, "Excess return");
  await expect(linesIn(view)).toHaveCount(4);
});

test("rolling volatility starts in Dec 2018, with the file's twelfth month, and is drawn under the drawdowns", async ({ page }) => {
  const rows = await dataRows(page, 5 * 106);
  const composite = rows.filter((row) => row.Index === "HF Composite").map((row) => row["Rolling 12-month volatility"]);
  expect(composite.slice(0, 11)).toEqual(Array(11).fill("-"));
  expect(composite[11]).toBe("2.71%");
  for (const later of composite.slice(12)) expect(later).toMatch(/^\d+\.\d\d%$/);

  const view = await openTab(page, "Drawdown and volatility");
  await expect(view.getByRole("heading", { name: "Rolling 12-month volatility" })).toBeVisible();
  await expect(plotsIn(view)).toHaveCount(2);
  await expect(linesIn(view)).toHaveCount(2 * 5);

  // Zoomed to months from before that, there is nothing to draw: it says why instead of showing an empty chart.
  await page.goto("/#/?view=drawdown&zoom=2018-01,2018-11");
  await expect(view).toContainText("No figures for these months: none of them has 12 months of returns behind it.");
  await expect(plotsIn(view)).toHaveCount(1);
});

test("a notice names the months an index has no return for, while the range holds them", async ({ page }) => {
  const notice = page.getByText("No data:");
  await expect(page.getByRole("checkbox", { name: "Special Situations" })).not.toBeChecked();
  await expect(notice).toBeHidden();

  await page.getByRole("checkbox", { name: "Special Situations" }).check();
  await expect(page.getByText("Special Situations has no return for Sep 2026, Oct 2026.")).toBeVisible();

  await pickRange(page, "Jan 2018", "Aug 2026");
  await expect(notice).toBeHidden();
});

test("Month by month opens on the most unusual month, and a month can be followed down to a strategy", async ({ page }) => {
  const view = await openTab(page, "Month by month");
  await expect(view.getByRole("heading", { name: "Mar 2020: HF Composite fell 3.4%" })).toBeVisible();

  await view.getByRole("button", { name: /^Apr 2020: / }).click();
  await expect(view.getByRole("heading", { name: "Apr 2020: HF Composite rose 2.7%" })).toBeVisible();

  // The strategy opens on its own grid, still on that month, with its sub-strategies underneath.
  await view.getByRole("button", { name: "Equity Hedge" }).click();
  await expect(view.getByRole("combobox", { name: "Index" })).toHaveValue("HF-EQ");
  await expect(view.getByRole("heading", { name: "Apr 2020: Equity Hedge rose 3.8%" })).toBeVisible();
  await expect(view.getByRole("button", { name: "Long/Short Equity" })).toBeVisible();
});
