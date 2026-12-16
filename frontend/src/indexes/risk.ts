// Risk measures over the selected range. Pure functions, like returns.ts.
import type { Point } from "./returns";

/**
 * How far below its previous peak an index is each month: 0 at a peak, negative below it.
 * The level at the start of the range counts as the first peak, so a range that opens with a loss
 * starts in drawdown. Unknown from the first missing month, like cumulative return.
 */
export function drawdowns(points: Point[]): (number | null)[] {
  let peak = 1;
  return points.map((point) => {
    if (point.cumulative === null) return null;
    const level = 1 + point.cumulative;
    peak = Math.max(peak, level);
    return level / peak - 1;
  });
}

export interface MaxDrawdown {
  /** The deepest fall from a peak, as a negative return. */
  depth: number;
  /** The month the peak was reached. null: the peak was the level at the start of the range. */
  peak: string | null;
  trough: string;
  /** The first month back at or above the peak. null: not recovered within the range. */
  recovery: string | null;
}

export interface RiskStats {
  /** Months used: from the start of the range up to the first missing month. */
  months: number;
  totalReturn: number | null;
  /** null with fewer than MIN_MONTHS_TO_ANNUALISE months: annualising a few months misleads. */
  annualisedReturn: number | null;
  annualisedVolatility: number | null;
  worst: { month: string; value: number } | null;
  best: { month: string; value: number } | null;
  /** null when the index never fell below a peak. */
  maxDrawdown: MaxDrawdown | null;
}

export const MIN_MONTHS_TO_ANNUALISE = 12;

/**
 * Volatility a year: the sample standard deviation of the monthly returns, times the square root of 12.
 * The risk table and the rolling line both use this, so they cannot disagree.
 */
export function annualisedVolatility(values: number[]): number {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance) * Math.sqrt(12);
}

/**
 * Return and risk figures for one index over the range.
 *
 * - Annualised return: (1 + total return) ^ (12 / months) - 1.
 * - Annualised volatility: the sample standard deviation of the monthly returns, times the square root of 12.
 * - Maximum drawdown: the deepest fall from a peak, with the months of the peak, the trough and the recovery.
 */
export function riskStats(points: Point[]): RiskStats {
  const firstGap = points.findIndex((point) => point.cumulative === null);
  const run = firstGap < 0 ? points : points.slice(0, firstGap);
  const values = run.map((point) => point.monthly!);
  const months = run.length;
  if (months === 0) {
    return { months, totalReturn: null, annualisedReturn: null, annualisedVolatility: null, worst: null, best: null, maxDrawdown: null };
  }

  const totalReturn = run[months - 1].cumulative!;
  const enough = months >= MIN_MONTHS_TO_ANNUALISE;
  const extreme = (pick: (a: number, b: number) => boolean) => {
    const at = values.reduce((bestAt, value, i) => (pick(value, values[bestAt]) ? i : bestAt), 0);
    return { month: run[at].month, value: values[at] };
  };

  return {
    months,
    totalReturn,
    annualisedReturn: enough ? (1 + totalReturn) ** (12 / months) - 1 : null,
    annualisedVolatility: enough ? annualisedVolatility(values) : null,
    worst: extreme((a, b) => a < b),
    best: extreme((a, b) => a > b),
    maxDrawdown: maxDrawdown(run),
  };
}

function maxDrawdown(run: Point[]): MaxDrawdown | null {
  let peakLevel = 1;
  let peakMonth: string | null = null;
  let deepest: (MaxDrawdown & { peakLevel: number }) | null = null;
  for (const point of run) {
    const level = 1 + point.cumulative!;
    if (level >= peakLevel) {
      peakLevel = level;
      peakMonth = point.month;
      continue;
    }
    const depth = level / peakLevel - 1;
    if (!deepest || depth < deepest.depth) deepest = { depth, peak: peakMonth, trough: point.month, recovery: null, peakLevel };
  }
  if (!deepest) return null;
  const { peakLevel: level, ...result } = deepest;
  const recovered = run.find((point) => point.month > result.trough && 1 + point.cumulative! >= level);
  return { ...result, recovery: recovered?.month ?? null };
}
