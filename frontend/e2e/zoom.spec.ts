// Zoom on the HF indexes screen: it narrows the months shown and changes no figure. Changing the date range is what
// starts the compounding again.
import { expect, type Page, test } from "@playwright/test";
import { asShown, dataRows, exportCsv, pickRange, plotsIn } from "./indexes";
import { openTab } from "./tabs";

const dateRange = (page: Page) => page.getByRole("group", { name: "Date range" });
const handle = (page: Page, end: "First" | "Last") => page.getByRole("slider", { name: `${end} month shown` });

// Every test starts with 2020 as the date range: twelve months for each of the five indexes the screen opens on.
test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await pickRange(page, "Jan 2020", "Dec 2020");
});

/** Move the first handle two months in, which leaves March to December. */
async function zoomToMarch(page: Page) {
  await handle(page, "First").press("ArrowRight");
  await handle(page, "First").press("ArrowRight");
  await expect(dateRange(page)).toContainText("Zoomed to Mar 2020 to Dec 2020");
}

test("zooming in changes no figure, while the same months as the date range start the compounding again", async ({ page }) => {
  const whole = await dataRows(page, 5 * 12);
  await openTab(page, "Cumulative");
  await zoomToMarch(page);
  const zoomed = await dataRows(page, 5 * 10);
  expect(zoomed).toEqual(whole.filter((row) => row.Month !== "Jan 2020" && row.Month !== "Feb 2020"));

  await pickRange(page, "Mar 2020", "Dec 2020");
  await expect(dateRange(page)).not.toContainText("Zoomed to");
  const restarted = await dataRows(page, 5 * 10);
  expect(restarted.map((row) => row["Monthly return"])).toEqual(zoomed.map((row) => row["Monthly return"]));
  for (const [i, row] of restarted.entries()) expect(row["Cumulative return"]).not.toBe(zoomed[i]["Cumulative return"]);
});

test("the handles under a chart say which month they are on, and an arrow key moves them by one", async ({ page }) => {
  await expect(handle(page, "First")).toHaveAttribute("aria-valuetext", "Jan 2020");
  await expect(handle(page, "Last")).toHaveAttribute("aria-valuetext", "Dec 2020");
  await handle(page, "First").press("ArrowRight");
  await handle(page, "Last").press("ArrowLeft");
  await expect(handle(page, "First")).toHaveAttribute("aria-valuetext", "Feb 2020");
  await expect(handle(page, "Last")).toHaveAttribute("aria-valuetext", "Nov 2020");
  await expect(dateRange(page)).toContainText("Zoomed to Feb 2020 to Nov 2020");
});

test("dragging across a chart zooms to the months dragged over", async ({ page }) => {
  const plot = (await plotsIn(page.getByRole("tabpanel")).boundingBox())!;
  const pointAt = (share: number) => page.mouse.move(plot.x + plot.width * share, plot.y + plot.height / 2);

  // Which months those are is what the chart itself says when they are pointed at.
  const pointedAt = page.locator(".readout-month");
  await pointAt(0.3);
  const first = await pointedAt.innerText();
  await pointAt(0.8);
  await expect(pointedAt).not.toHaveText(first);
  const last = await pointedAt.innerText();

  await pointAt(0.3);
  await page.mouse.down();
  await pointAt(0.8);
  await page.mouse.up();
  await expect(dateRange(page)).toContainText(`Zoomed to ${first} to ${last}`);
});

test("a zoom holds for every chart, and is stated on the tabs without a chart too", async ({ page }) => {
  await zoomToMarch(page);
  for (const name of ["Monthly", "Excess return", "Drawdown and volatility"]) {
    await openTab(page, name);
    await expect(handle(page, "First")).toHaveAttribute("aria-valuetext", "Mar 2020");
  }
  for (const name of ["Return and risk", "Month by month", "Data"]) {
    await openTab(page, name);
    await expect(dateRange(page)).toContainText("Zoomed to Mar 2020 to Dec 2020");
  }
});

test("Reset zoom, in the chart's card or under the date range, shows the whole range again", async ({ page }) => {
  for (const place of [page.getByRole("tabpanel"), dateRange(page)]) {
    await zoomToMarch(page);
    await place.getByRole("button", { name: "Reset zoom" }).click();
    await expect(dateRange(page)).not.toContainText("Zoomed to");
    await expect(handle(page, "First")).toHaveAttribute("aria-valuetext", "Jan 2020");
  }
});

test("another date range opens with all of its months shown, also when the months zoomed to are in it", async ({ page }) => {
  await zoomToMarch(page);
  await dateRange(page).getByRole("button", { name: "All" }).click();
  await expect(dateRange(page)).not.toContainText("Zoomed to");
  await expect(handle(page, "First")).toHaveAttribute("aria-valuetext", "Jan 2018");
  await expect(handle(page, "Last")).toHaveAttribute("aria-valuetext", "Oct 2026");
});

test("the export of a zoomed view holds the rows the Data tab shows, and is named after its months", async ({ page }) => {
  await zoomToMarch(page);
  const shown = await dataRows(page, 5 * 10);
  const file = await exportCsv(page);
  expect(file.name).toBe("hf-index-returns_2020-03_2020-12.csv");
  expect(file.rows.map(asShown)).toEqual(shown);
});
