// Score a deal and History: the two cases of the brief, and a deal typed in by hand.
import { expect, type Page } from "@playwright/test";
import { scoreFile, test } from "./deals";

async function addToBenchmark(page: Page) {
  await page.getByRole("button", { name: "Add to benchmark" }).click();
  await expect(page.getByRole("heading", { name: "Added 2 row(s) to the benchmark" })).toBeVisible();
}

/** The Coverage tab counts every row of the benchmark. */
async function expectRowsInBenchmark(page: Page, count: string) {
  await page.goto("/#/benchmark?view=coverage");
  await expect(page.getByRole("tabpanel", { name: "Coverage" })).toContainText(`${count} rows from 2015 to 2026.`);
}

test("Case 1: a score says which deals it compares with, that six is too few, and which way a reading cuts", async ({ page }) => {
  await scoreFile(page, "new_deals_clean.csv");
  const deal = page.locator("section", { has: page.getByRole("heading", { name: "N001 Rosdane Solutions" }) });
  await expect(deal).toContainText(
    "Compared with 6 Business Services deal(s) and with all 64 deal(s) in the book that reported between 2025-09-30 and 2026-06-30.",
  );
  await expect(deal).toContainText("6 is too few to call a value unusual, so readings below rest on all recent deals.");

  // The margin is the tight pricing the brief describes.
  const margin = deal.getByRole("row", { name: "Margin" });
  await expect(margin).toContainText("334 bps");
  await expect(margin).toContainText("above 9% of 64");
  await expect(margin).toContainText("Low: less return");
});

test("Case 1: adding the file is recorded in History, and Undo takes its rows back out of the benchmark", async ({ page }) => {
  await scoreFile(page, "new_deals_clean.csv");
  await addToBenchmark(page);
  const id = (await page.getByText(/Recorded as contribution #\d+/).innerText()).match(/#(\d+)/)![1];
  await expectRowsInBenchmark(page, "2,353");

  await page.getByRole("link", { name: "History" }).click();
  const entry = page.getByRole("row", { name: new RegExp(`^${id} `) });
  await expect(entry).toContainText("new_deals_clean.csv");
  await expect(entry).toContainText("in the benchmark");

  let question = "";
  page.once("dialog", (dialog) => {
    question = dialog.message();
    return dialog.accept();
  });
  await entry.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("status")).toContainText(`Contribution #${id} was undone.`);
  expect(question).toBe(`Remove the 2 row(s) that contribution #${id} added?`);
  await expect(entry).toContainText("undone");
  await expectRowsInBenchmark(page, "2,351");
});

test("Case 1: the same file a second time offers nothing to add, and says why", async ({ page }) => {
  await scoreFile(page, "new_deals_clean.csv");
  await addToBenchmark(page);

  await scoreFile(page, "new_deals_clean.csv");
  await expect(page.getByText("Nothing to add to the benchmark from this file.")).toBeVisible();
  await expect(page.getByText("Already in the benchmark for this quarter with the same figures, so it will not be added again.")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Add to benchmark" })).toBeHidden();
});

test("Case 2: a messy file has every problem listed with its line, and nothing from it can be added", async ({ page }) => {
  await scoreFile(page, "new_deals_messy.csv");
  await expect(page.getByText("4 row(s) submitted: 0 valid, 4 left out.")).toBeVisible();
  // As a person reads them, left to right: the line, the column, what it held, what is wrong with that, and what it means for the row.
  await expect(page.getByRole("row")).toHaveText(
    [
      "Line Column Value Problem Result",
      "2 gross_irr 6.3% is a percentage. This column expects a decimal, so 6.3% is written 0.063 left out",
      "2 ltv 24.4 is outside the usual range of 0 to 2. This column is a decimal, so 45% is written 0.45. check",
      "3 sector - is required left out",
      "4 deal_id + quarter N005 / 2026-09-30 appears more than once (also line 5) with different leverage left out",
      "5 deal_id + quarter N005 / 2026-09-30 appears more than once (also line 4) with different leverage left out",
    ],
    { useInnerText: true },
  );
  await expect(page.getByText("Nothing to add to the benchmark from this file.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add to benchmark" })).toBeHidden();
});

test("a typed-in deal is scored, and changing a threshold scores it again", async ({ page }) => {
  await page.goto("/#/score");
  await page.getByRole("combobox", { name: "Sector" }).selectOption("Business Services");
  await page.getByRole("textbox", { name: "Leverage" }).fill("6.66");
  await page.getByRole("button", { name: "Score deal" }).click();

  // Above 82% of the book: high, but not in the top tenth, where the threshold starts out.
  const leverage = page.getByRole("row", { name: "Leverage" });
  await expect(leverage).toContainText("above 4 of 5");
  await expect(leverage).toContainText("above 82% of 55");
  await expect(leverage).not.toContainText("more risk");

  await page.getByRole("spinbutton", { name: "The deal is above or below at least" }).fill("80");
  await expect(leverage).toContainText("High: more risk (vs all recent deals)");

  // With five peers enough, the reading rests on the sector instead of the book.
  await page.getByRole("spinbutton", { name: "and at least" }).fill("5");
  await expect(leverage).not.toContainText("(vs all recent deals)");
  await expect(leverage).toContainText("High: more risk");
});
