// The "current view": the rows behind what is on screen. The charts, the Data tab and the CSV export all read these.
import type { Dataset, IndexInfo } from "./data";
import { excessReturns } from "./excess";
import { returnSeries } from "./returns";
import { drawdowns } from "./risk";
import { rollingVolatility } from "./rolling";
import { isShown, type MonthWindow } from "./zoom";

/** One index in one month, with every measure the screen shows. null: unknown, because a value is missing. */
export interface ViewRow {
  date: string;
  month: string;
  indexId: string;
  indexName: string;
  monthly: number | null;
  cumulative: number | null;
  drawdown: number | null;
  /** Cumulative return minus the composite's, both from the start of the selected range. */
  excess: number | null;
  /** Volatility a year over the 12 months up to and including this one. */
  rollingVolatility: number | null;
}

/** The measures that are drawn as a chart. */
export type Measure = "monthly" | "cumulative" | "drawdown" | "excess" | "rollingVolatility";

/** One row per month: the month, then a value for each index id (null where there is none). */
export type ChartRow = { month: string } & Record<string, number | null | string>;

/** Every figure for each selected index, over every month of the selected range. */
export function viewRows(dataset: Dataset, selected: IndexInfo[], months: string[]): ViewRow[] {
  const composite = dataset.indexes.find((index) => index.level === "composite")!;
  const compositePoints = returnSeries(dataset.returns.get(composite.id)!, months);
  return selected.flatMap((index) => {
    const returns = dataset.returns.get(index.id)!;
    const points = returnSeries(returns, months);
    const falls = drawdowns(points);
    const ahead = excessReturns(points, compositePoints);
    const volatility = rollingVolatility(returns, dataset.months, months);
    return points.map((point, i) => ({
      date: dataset.dates.get(point.month)!,
      month: point.month,
      indexId: index.id,
      indexName: index.name,
      monthly: point.monthly,
      cumulative: point.cumulative,
      drawdown: falls[i],
      excess: ahead[i],
      rollingVolatility: volatility[i],
    }));
  });
}

/**
 * The rows inside the zoom. They are the same rows, with the same figures: the zoom is applied after
 * everything has been calculated over the whole selected range.
 */
export function rowsShown(rows: ViewRow[], window: MonthWindow | null): ViewRow[] {
  return rows.filter((row) => isShown(row.month, window));
}

/** Reshape rows for a chart of one measure: one row per month with a value per index id. */
export function chartRows(rows: ViewRow[], measure: Measure): ChartRow[] {
  const byMonth = new Map<string, ChartRow>();
  for (const row of rows) {
    if (!byMonth.has(row.month)) byMonth.set(row.month, { month: row.month });
    byMonth.get(row.month)![row.indexId] = row[measure];
  }
  return [...byMonth.values()];
}

const decimal = (value: number | null) => (value === null ? "" : value.toFixed(8));

/** Rows as CSV text. Returns stay decimals (0.025 = 2.5%), as in the source file. A missing value is left blank. */
export function toCsv(rows: ViewRow[]): string {
  const header = "date,index_id,index_name,monthly_return,cumulative_return,drawdown,cumulative_excess_return,rolling_volatility_12m";
  const lines = rows.map((row) =>
    [
      row.date,
      row.indexId,
      row.indexName,
      row.monthly ?? "",
      decimal(row.cumulative),
      decimal(row.drawdown),
      decimal(row.excess),
      decimal(row.rollingVolatility),
    ].join(","),
  );
  return [header, ...lines].join("\r\n") + "\r\n";
}

export function downloadCsv(filename: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
