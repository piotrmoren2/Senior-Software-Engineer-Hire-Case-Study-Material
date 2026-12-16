// The Deal benchmark screen: the book over time, and group by group.
import { expect } from "@playwright/test";
import { test } from "./deals";
import { openTab } from "./tabs";

test("the benchmark opens on leverage over time, and a filter sets the chosen deals against the whole book", async ({ page }) => {
  await page.goto("/#/benchmark");
  const view = page.getByRole("tabpanel", { name: "Over time" });
  await expect(view.getByRole("heading", { name: "Leverage over time" })).toBeVisible();
  await expect(view).toContainText("275 deals, 44 quarters.");
  await expect(view).not.toContainText("Median of the whole book");

  await page.getByRole("combobox", { name: "Sector" }).selectOption("Healthcare");
  await expect(view).toContainText("73 deals, 43 quarters.");
  await expect(view).toContainText("Median of the whole book");

  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(view).toContainText("275 deals, 44 quarters.");
  await expect(view).not.toContainText("Median of the whole book");
});

test("By group says which sectors are too small to score a deal against", async ({ page }) => {
  await page.goto("/#/benchmark");
  const view = await openTab(page, "By group");
  await expect(view.getByRole("row", { name: "Business Services" })).toContainText("fewer than 10 report it");
  await expect(view.getByRole("row", { name: "Healthcare" })).not.toContainText("fewer than 10 report it");
  await expect(view).toContainText("it uses the whole book instead: that is 6 of the 8 sectors here.");
});
