// Return against the composite. Pure functions, like returns.ts.
import type { Point } from "./returns";

/**
 * How far an index is ahead of the composite each month, or behind it (negative): its cumulative return minus
 * the composite's. Both are given for the same months, so both compound from the first month of the range.
 *
 * It is the plain difference, not the ratio (1 + a) / (1 + b) - 1. 50% against 40% is 10 percentage points ahead:
 * what an analyst gets by subtracting one line of the Cumulative tab from the other, so it can be checked by eye.
 * The ratio makes it 7.1%, a figure found nowhere else on the screen.
 *
 * Unknown from the first month either of them is missing, like cumulative return.
 */
export function excessReturns(points: Point[], composite: Point[]): (number | null)[] {
  return points.map((point, i) => {
    const against = composite[i].cumulative;
    return point.cumulative === null || against === null ? null : point.cumulative - against;
  });
}
