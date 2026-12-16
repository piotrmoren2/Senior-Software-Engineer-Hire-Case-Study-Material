// What the tests of the HF indexes screen share: picking a range as a person does, and reading the figures back.
import { readFile } from "node:fs/promises";
import { expect, type Locator, type Page } from "@playwright/test";
import { openTab } from "./tabs";

/** One line of a table or of a CSV file: column heading -> what the cell says. */
type Row = Record<string, string>;

function asRows([head, ...lines]: string[][]): Row[] {
  return lines.map((cells) => Object.fromEntries(head.map((column, i) => [column, cells[i]])));
}

/** The plots in a view. "application" is the role the chart library gives them. */
export const plotsIn = (view: Locator) => view.getByRole("application");

/** The lines in them. A line has no role and no text of its own, only the class the chart library gives it. */
export const linesIn = (view: Locator) => view.locator(".recharts-line-curve");

/** Pick the first and then the last month ("Mar 2020") in the calendar, turning it to the right year first. */
export async function pickRange(page: Page, from: string, to: string) {
  await page.getByRole("button", { name: /^From / }).click();
  for (const [end, month] of [["first", from], ["last", to]]) {
    const calendar = page.getByRole("group", { name: `Pick the ${end} month` });
    const yearShown = Number((await calendar.getByText(/month: \d{4}/).innerText()).slice(-4));
    const years = Number(month.slice(-4)) - yearShown;
    for (let i = 0; i < Math.abs(years); i++) await calendar.getByRole("button", { name: years > 0 ? "Next year" : "Previous year" }).click();
    await calendar.getByRole("button", { name: month }).click();
  }
}

/** Open the Data tab and read its table. Its heading says how many rows it has, so waiting for that is waiting for the right table. */
export async function dataRows(page: Page, count: number): Promise<Row[]> {
  const view = await openTab(page, "Data");
  await expect(view.getByRole("heading")).toHaveText(`Data (${count} rows)`);
  return asRows((await view.getByRole("row").allInnerTexts()).map((row) => row.split("\t")));
}

/** Press Export CSV and read the file it saves. */
export async function exportCsv(page: Page): Promise<{ name: string; rows: Row[] }> {
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  const file = await download;
  const lines = (await readFile(await file.path(), "utf8")).trim().split("\r\n");
  return { name: file.suggestedFilename(), rows: asRows(lines.map((line) => line.split(","))) };
}

const month = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
const signed = new Intl.NumberFormat("en-US", { signDisplay: "exceptZero", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const percent = (cell: string) => (cell === "" ? "-" : `${(Number(cell) * 100).toFixed(2)}%`);
const points = (cell: string) => (cell === "" ? "-" : `${signed.format(Number(cell) * 100)} pp`);

/** A row of the export as the Data tab shows it. The file keeps returns as decimals, for formulas, and a missing one as an empty cell. */
export const asShown = (row: Row): Row => ({
  Month: month.format(new Date(row.date)),
  Index: row.index_name,
  "Monthly return": percent(row.monthly_return),
  "Cumulative return": percent(row.cumulative_return),
  Drawdown: percent(row.drawdown),
  "Excess return": points(row.cumulative_excess_return),
  "Rolling 12-month volatility": percent(row.rolling_volatility_12m),
});
