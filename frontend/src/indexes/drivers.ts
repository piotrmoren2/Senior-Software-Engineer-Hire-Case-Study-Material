// What counts as an unusual month for an index, and what sits underneath an index. Pure functions.
import type { IndexInfo, MonthlyReturns } from "./data";

/** A month is called unusual when it is at least this many standard deviations from the index's usual month. */
export const UNUSUAL_AT = 2;

export interface UsualMonth {
  /** The index's average monthly return over its whole history in the file. */
  mean: number;
  /** How much its months typically vary around that (sample standard deviation). */
  spread: number;
}

/** The index's usual month, from every month it has a value for. The whole history is used, not the selected range, so "unusual" does not change as the range moves. */
export function usualMonth(returns: MonthlyReturns): UsualMonth {
  const values = [...returns.values()].filter((value): value is number => value !== null);
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / Math.max(1, values.length - 1);
  return { mean, spread: Math.sqrt(variance) };
}

/** How many standard deviations a month's return is from the index's usual month. Negative is below it. */
export function deviation(value: number, usual: UsualMonth): number {
  return usual.spread === 0 ? 0 : (value - usual.mean) / usual.spread;
}

/** The indexes directly under one: the strategies of the composite, or the sub-strategies of a strategy. */
export function childrenOf(indexes: IndexInfo[], id: string): IndexInfo[] {
  return indexes.filter((index) => index.parentId === id);
}

/**
 * What to show beside an index for one month. Its children when it has some. A sub-strategy has none,
 * so it gets its strategy and the strategy's other sub-strategies, for context.
 */
export function underneath(indexes: IndexInfo[], index: IndexInfo): { rows: IndexInfo[]; areChildren: boolean } {
  const children = childrenOf(indexes, index.id);
  if (children.length > 0) return { rows: children, areChildren: true };
  const parent = indexes.find((candidate) => candidate.id === index.parentId);
  const siblings = indexes.filter((candidate) => candidate.parentId === index.parentId && candidate.id !== index.id);
  return { rows: parent ? [parent, ...siblings] : siblings, areChildren: false };
}

/** The month in `months` whose return is furthest from the index's usual month. null when none has a value. */
export function mostUnusualMonth(returns: MonthlyReturns, months: string[], usual: UsualMonth): string | null {
  let found: string | null = null;
  let furthest = -1;
  for (const month of months) {
    const value = returns.get(month) ?? null;
    if (value === null) continue;
    const distance = Math.abs(deviation(value, usual));
    if (distance > furthest) [found, furthest] = [month, distance];
  }
  return found;
}
