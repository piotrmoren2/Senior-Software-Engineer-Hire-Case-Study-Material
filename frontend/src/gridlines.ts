// The gridlines of a chart's value axis: where they go, and what they are labelled. Pure functions: no React.
import { formatValue, type ValueUnit } from "./format";

/** The steps an axis may count in, times a power of ten: the ones people count in. */
const ROUND_STEPS = [1, 2, 2.5, 5, 10];

/**
 * The gridlines for a set of values, a round step apart: from the one at or below the lowest value to the one at or above
 * the highest, so the first and the last are also the ends of the axis. There are three to seven of them.
 *
 * Left to itself the chart library draws five, whatever the values, and then has to count in steps such as 5.5% or 0.95%.
 */
export function gridlines(values: (number | null)[]): number[] {
  const known = values.filter((value) => value !== null);
  if (known.length === 0) return [0, 1];
  const [low, high] = [Math.min(...known), Math.max(...known)];

  const fifth = (high - low || Math.abs(high) || 1) / 5; // All values the same: any step will do, so one of their own size.
  const power = 10 ** Math.floor(Math.log10(fifth));
  const step = power * ROUND_STEPS.find((round) => round * power >= fifth * 0.999)!;
  const count = (value: number) => Number((value / step).toFixed(6)); // 0.15 / 0.05 is 2.9999999999999996, and is 3.
  const first = Math.floor(count(low));
  const last = Math.max(Math.ceil(count(high)), first + 1);
  return Array.from({ length: last - first + 1 }, (_, i) => (first + i) * step);
}

/**
 * The digits a gridline needs after the point, so that its label is its own value: 8.5 needs one and 5 needs none.
 * Rounded to "9%", the gridline at 8.5% would be wrong, and an even axis would read 0%, 3%, 5%, 8%, 10%. A short and
 * quiet stretch can need three or four. No label gets more: it would not fit beside the axis.
 */
export function digitsNeeded(value: number): number {
  const exact = Number(value.toFixed(4)); // Also takes off what floating point adds: 0.07 * 100 is 7.000000000000001.
  return (String(exact).split(".")[1] ?? "").length;
}

/** The label of a gridline at a metric value: the value in its unit, with the digits it needs and no more. */
export function formatGridline(value: number, unit: ValueUnit): string {
  return formatValue(value, unit, digitsNeeded(unit === "pct" ? value * 100 : value));
}
