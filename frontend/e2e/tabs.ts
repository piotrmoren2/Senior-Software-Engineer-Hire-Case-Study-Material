// What the tests of every screen with tabs share: opening one.
import { expect, type Locator, type Page } from "@playwright/test";

/** Open a tab and give back its panel. The panel is named after its tab, so once it is there the old view is gone. */
export async function openTab(page: Page, name: string): Promise<Locator> {
  await page.getByRole("tab", { name, exact: true }).click();
  const panel = page.getByRole("tabpanel", { name, exact: true });
  await expect(panel).toBeVisible();
  return panel;
}
