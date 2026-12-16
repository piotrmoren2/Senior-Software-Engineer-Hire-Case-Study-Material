// Volatility over a moving window of months. Pure functions, like risk.ts.
import type { MonthlyReturns } from "./data";
import { lastMonths } from "./returns";
import { annualisedVolatility } from "./risk";

/** How many months each figure looks back over, the month itself included. */
export const ROLLING_MONTHS = 12;

/**
 * For each month of the selected range, the volatility a year of the 12 months up to and including it.
 *
 * It looks back past the start of the range, into `all` the months of the file. So a month's figure does not
 * depend on the range, and a range that starts in 2020 has a line from its first month. Unknown (null) when
 * the file does not go back 12 months, or when any of the 12 is missing: never worked out from fewer.
 */
export function rollingVolatility(returns: MonthlyReturns, all: string[], months: string[]): (number | null)[] {
  return months.map((month) => {
    const window = lastMonths(all.slice(0, all.indexOf(month) + 1), ROLLING_MONTHS);
    const values = window.map((each) => returns.get(each) ?? null).filter((value): value is number => value !== null);
    return values.length === ROLLING_MONTHS ? annualisedVolatility(values) : null;
  });
}
