// The address of the HF indexes screen holds the whole view, so a view can be sent to a colleague as a link.
import { expect, type Page, test } from "@playwright/test";
import { pickRange } from "./indexes";
import { openTab } from "./tabs";

/** All that a page says and offers, as a screen reader gets it: what is ticked, picked and pressed, and every figure. */
const everythingOn = (page: Page) => page.getByRole("main").ariaSnapshot();

/** Two pages side by side. Compared more than once if need be: a chart draws its axes a moment after the rest. */
async function expectSameView(one: Page, other: Page) {
  await expect(async () => expect(await everythingOn(one)).toBe(await everythingOn(other))).toPass({ timeout: 5000 });
}

test("a view opened from its address in another browser is the same view, on every tab", async ({ page, browser }) => {
  // Change everything that can be changed.
  await page.goto("/");
  for (const name of ["Event Driven", "Relative Value", "Macro"]) await page.getByRole("checkbox", { name, exact: true }).uncheck();
  await pickRange(page, "Jan 2020", "Dec 2022");
  await page.getByRole("slider", { name: "First month shown" }).press("ArrowRight");
  await page.getByRole("slider", { name: "First month shown" }).press("ArrowRight");
  const grid = await openTab(page, "Month by month");
  await grid.getByRole("combobox", { name: "Index" }).selectOption("HF-EQ");
  await grid.getByRole("button", { name: /^Apr 2020: / }).click();
  await openTab(page, "Drawdown and volatility");
  await expect(page).toHaveURL("/#/?view=drawdown&indexes=HF-COMP,HF-EQ&from=2020-01&to=2022-12&zoom=2020-03,2022-12&focus=HF-EQ&month=2020-04");

  const colleague = await browser.newPage();
  await colleague.goto(page.url());
  await expect(colleague.getByRole("tab", { selected: true })).toHaveText("Drawdown and volatility");
  for (const name of await page.getByRole("tab").allInnerTexts()) {
    await openTab(page, name);
    await openTab(colleague, name);
    await expectSameView(colleague, page);
  }
  await colleague.close();
});

test("the address holds only what was changed, and says none when no index is ticked", async ({ page }) => {
  await page.goto("/");
  await openTab(page, "Monthly");
  await expect(page).toHaveURL("/#/?view=monthly");
  await openTab(page, "Cumulative");
  await expect(page).toHaveURL("/#/");

  await page.getByRole("button", { name: "None" }).click();
  await expect(page).toHaveURL("/#/?indexes=none");
  await page.reload();
  await expect(page.getByText("Select at least one index to see this view.")).toBeVisible();
});

test("Back goes to the tab before, not through every tick made since", async ({ page }) => {
  await page.goto("/");
  await openTab(page, "Monthly");
  await page.getByRole("checkbox", { name: "Merger Arbitrage" }).check();
  await page.getByRole("checkbox", { name: "Special Situations" }).check();
  await openTab(page, "Data");

  await page.goBack();
  await expect(page.getByRole("tab", { selected: true })).toHaveText("Monthly");
  await expect(page.getByRole("checkbox", { name: "Special Situations" })).toBeChecked();
  await page.goBack();
  await expect(page.getByRole("tab", { selected: true })).toHaveText("Cumulative");
});

test("an address that makes no sense opens the default view", async ({ page, context }) => {
  await page.goto("/#/?view=nowhere&indexes=NOPE&from=1999-01&to=soon&zoom=2020-03&focus=NOPE&month=2020-13");
  const asItOpens = await context.newPage();
  await asItOpens.goto("/");
  await expectSameView(page, asItOpens);
});

test("Copy link puts the address on the clipboard, and says so", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await openTab(page, "Monthly");
  await page.getByRole("button", { name: "Copy link" }).click();
  await expect(page.getByRole("button", { name: "Link copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url());
});
