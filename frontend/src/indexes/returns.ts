// The calculations. Pure functions: no React, no data file.
import type { MonthlyReturns } from "./data";

export interface Point {
  month: string;
  monthly: number | null;
  cumulative: number | null;
}

/** The months from `from` to `to`, both included. Months are "YYYY-MM", so text order is date order. */
export function monthsBetween(all: string[], from: string, to: string): string[] {
  return all.filter((month) => month >= from && month <= to);
}

/** The most recent `count` months, or all of them when there are fewer. */
export function lastMonths(all: string[], count: number): string[] {
  return all.slice(Math.max(0, all.length - count));
}

/**
 * Monthly and cumulative return for each month of the selected range (oldest first).
 *
 * Cumulative compounds from the first month of the range: product(1 + r) - 1.
 * A month with no value cannot be compounded through, so from the first such month
 * onwards the cumulative return is unknown (null), not carried forward and not treated as 0%.
 */
export function returnSeries(monthly: MonthlyReturns, months: string[]): Point[] {
  let growth: number | null = 1;
  return months.map((month) => {
    const value = monthly.get(month) ?? null;
    growth = growth === null || value === null ? null : growth * (1 + value);
    return { month, monthly: value, cumulative: growth === null ? null : growth - 1 };
  });
}

/** The months of a series that have no monthly value. */
export function missingMonths(series: Point[]): string[] {
  return series.filter((point) => point.monthly === null).map((point) => point.month);
}
