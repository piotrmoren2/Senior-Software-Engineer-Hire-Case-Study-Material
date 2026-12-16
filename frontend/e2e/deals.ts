// What the tests of the deal screens share: a benchmark left as it was found, and scoring a sample file.
import { join } from "node:path";
import { type APIRequestContext, expect, type Page, test as base } from "@playwright/test";

/** The additions whose rows are in the benchmark now. An undone one stays in the history, but its rows are out. */
async function additions(request: APIRequestContext) {
  const answer = await request.get("/api/contributions");
  await expect(answer).toBeOK();
  const history: { id: number; undone_at: string | null }[] = await answer.json();
  return history.filter((addition) => addition.undone_at === null);
}

/**
 * Every deal test starts from the starting book, whose figures it knows, and goes back to it: what the test added is
 * undone when it ends, also when it failed halfway.
 */
export const test = base.extend<{ startingBook: void }>({
  startingBook: [
    async ({ request }, use) => {
      expect(await additions(request), "The benchmark must hold only the starting book. Undo these additions on the History screen first").toEqual([]);
      await use();
      for (const { id } of await additions(request)) await expect(await request.post(`/api/contributions/${id}/undo`)).toBeOK();
    },
    { auto: true },
  ],
});

/** Open Score a deal and hand it one of the two files the brief came with. */
export async function scoreFile(page: Page, name: "new_deals_clean.csv" | "new_deals_messy.csv") {
  await page.goto("/#/score");
  await page.getByLabel("CSV file of deals").setInputFiles(join(import.meta.dirname, "../../backend/samples", name));
}
