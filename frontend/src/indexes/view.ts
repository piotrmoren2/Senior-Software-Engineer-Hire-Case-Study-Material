// The "current view": the rows behind what is on screen. The table and the CSV export both read these.
import type { Dataset, IndexInfo } from "./data";
import { returnSeries } from "./returns";
import { drawdowns } from "./risk";

export interface ViewRow {
  date: string;
  month: string;
  indexId: string;
  indexName: string;
  monthly: number | null;
  cumulative: number | null;
  drawdown: number | null;
}

export function viewRows(dataset: Dataset, selected: IndexInfo[], months: string[]): ViewRow[] {
  return selected.flatMap((index) => {
    const points = returnSeries(dataset.returns.get(index.id)!, months);
    const falls = drawdowns(points);
    return points.map((point, i) => ({
      date: dataset.dates.get(point.month)!,
      month: point.month,
      indexId: index.id,
      indexName: index.name,
      monthly: point.monthly,
      cumulative: point.cumulative,
      drawdown: falls[i],
    }));
  });
}

/** Rows as CSV text. Returns stay decimals (0.025 = 2.5%), as in the source file. A missing value is left blank. */
export function toCsv(rows: ViewRow[]): string {
  const header = "date,index_id,index_name,monthly_return,cumulative_return,drawdown";
  const decimal = (value: number | null) => (value === null ? "" : value.toFixed(8));
  const lines = rows.map((row) =>
    [row.date, row.indexId, row.indexName, row.monthly ?? "", decimal(row.cumulative), decimal(row.drawdown)].join(","),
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
