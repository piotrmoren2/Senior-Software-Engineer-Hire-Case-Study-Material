// On a phone: at 375 px wide the page itself never scrolls sideways. A wide table scrolls inside its own card.
import { expect, type Page, test } from "@playwright/test";
import { scoreFile, test as dealTest } from "./deals";
import { openTab } from "./tabs";

const WIDTH = 375;
test.use({ viewport: { width: WIDTH, height: 812 } });

async function expectNoSidewaysScroll(page: Page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(WIDTH);
}

/** Every tab the screen has, so a tab added later is checked too. A view has a heading once its figures are there. */
async function expectNoSidewaysScrollOnAnyTab(page: Page) {
  await expect(page.getByRole("tabpanel").getByRole("heading").first()).toBeVisible();
  for (const name of await page.getByRole("tab").allInnerTexts()) {
    const view = await openTab(page, name);
    await expect(view.getByRole("heading").first()).toBeVisible();
    await expectNoSidewaysScroll(page);
  }
}

test("no tab of HF indexes scrolls a phone sideways", async ({ page }) => {
  await page.goto("/");
  await expectNoSidewaysScrollOnAnyTab(page);
});

dealTest("no tab of Deal benchmark scrolls a phone sideways", async ({ page }) => {
  await page.goto("/#/benchmark");
  await expectNoSidewaysScrollOnAnyTab(page);
});

dealTest("Score a deal and History do not scroll a phone sideways, with their widest tables on screen", async ({ page }) => {
  await scoreFile(page, "new_deals_messy.csv");
  await expect(page.getByText("4 row(s) submitted")).toBeVisible();
  await expectNoSidewaysScroll(page);

  await scoreFile(page, "new_deals_clean.csv");
  await expect(page.getByText("2 row(s) submitted")).toBeVisible();
  await expectNoSidewaysScroll(page);

  await page.getByRole("button", { name: "Add to benchmark" }).click();
  await page.getByRole("status").getByRole("link", { name: "history" }).click();
  await expect(page.getByRole("button", { name: "Undo" })).toBeVisible();
  await expectNoSidewaysScroll(page);
});
