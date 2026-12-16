// Zoom: which months of the selected range the charts show. It only ever narrows what is shown.
// Every figure is calculated over the selected range first, so zooming never moves the month that
// returns compound from. Pure functions and types: no React.

/** A run of months, both ends included ("2020-03"). */
export interface MonthWindow {
  from: string;
  to: string;
}

/** What a chart needs to know about the zoom, and how it changes it. */
export interface ZoomControl {
  /** Every month of the selected range, oldest first. */
  months: string[];
  /** The months shown. null: all of them. */
  window: MonthWindow | null;
  /** A handle is on the move: show this window for now. Called many times a second. */
  onMove: (window: MonthWindow | null) => void;
  /** The zoom has settled: a handle was let go, a stretch of a chart was dragged over, or it was reset (null). */
  onChange: (window: MonthWindow | null) => void;
}

/** The fewest months a window can hold: what it takes to draw a line. */
export const MIN_ZOOM_MONTHS = 2;

/**
 * The window between two months of the range, whichever of them is the earlier one.
 * null, which means "not zoomed", when it would show the whole range, hold too few months,
 * or when either end is not in the range.
 */
export function windowBetween(months: string[], a: string, b: string): MonthWindow | null {
  const [from, to] = a <= b ? [a, b] : [b, a];
  const [first, last] = [months.indexOf(from), months.indexOf(to)];
  if (first < 0 || last < 0 || last - first + 1 < MIN_ZOOM_MONTHS) return null;
  return first === 0 && last === months.length - 1 ? null : { from, to };
}

/** Whether a month is shown. */
export function isShown(month: string, window: MonthWindow | null): boolean {
  return window === null || (month >= window.from && month <= window.to);
}
