const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2021-03" -> "Mar 2021" */
export function formatMonth(month: string): string {
  return `${MONTH_NAMES[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
}

/** A quarter-end date: "2021-03-31" -> "Q1 2021" */
export function formatQuarter(date: string): string {
  return `Q${Math.ceil(Number(date.slice(5, 7)) / 3)} ${date.slice(0, 4)}`;
}

/** 0.0254 -> "2.54%". A missing value is shown as a plain hyphen. */
export function formatPercent(value: number | null, digits = 2): string {
  return value === null ? "-" : `${(value * 100).toFixed(digits)}%`;
}

/** A metric value in its unit: turns (x), a decimal shown as a percentage, basis points, or % of par. */
export function formatValue(value: number | null, unit: "x" | "pct" | "bps" | "par", digits?: number): string {
  if (value === null) return "-";
  if (unit === "x") return `${value.toFixed(digits ?? 2)}x`;
  if (unit === "pct") return `${(value * 100).toFixed(digits ?? 1)}%`;
  if (unit === "bps") return `${value.toFixed(0)} bps`;
  return value.toFixed(digits ?? 2);
}

/** An ISO timestamp from the API as "2026-12-15 05:07" in UTC. */
export function formatTimestamp(iso: string): string {
  return iso.slice(0, 16).replace("T", " ");
}
