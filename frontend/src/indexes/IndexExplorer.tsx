import { useMemo, useState } from "react";
import { formatMonth } from "../format";
import { DataTable } from "./DataTable";
import { IndexPicker } from "./IndexPicker";
import { MonthRangePicker } from "./MonthRangePicker";
import { type ChartRow, ReturnChart } from "./ReturnChart";
import { dataset } from "./data";
import { monthsBetween } from "./returns";
import { seriesStyles } from "./seriesStyle";
import { downloadCsv, toCsv, type ViewRow, viewRows } from "./view";

const styles = seriesStyles(dataset.indexes);
// Opening view: the composite against its four strategies, over the whole history.
const DEFAULT_SELECTION = dataset.indexes.filter((index) => index.level !== "sub_strategy").map((index) => index.id);

/** Hedge fund strategy indexes: monthly and cumulative returns for the chosen indexes and months. */
export function IndexExplorer() {
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(new Set(DEFAULT_SELECTION));
  const [from, setFrom] = useState(dataset.months[0]);
  const [to, setTo] = useState(dataset.months[dataset.months.length - 1]);

  const selected = useMemo(() => dataset.indexes.filter((index) => selectedIds.has(index.id)), [selectedIds]);
  const months = useMemo(() => monthsBetween(dataset.months, from, to), [from, to]);
  const rows = useMemo(() => viewRows(dataset, selected, months), [selected, months]);
  const series = selected.map((index) => ({ id: index.id, name: index.name, style: styles.get(index.id)! }));
  const gaps = selected
    .map((index) => ({ name: index.name, months: rows.filter((row) => row.indexId === index.id && row.monthly === null).map((row) => row.month) }))
    .filter((gap) => gap.months.length > 0);

  return (
    <>
      <div className="page-head">
        <h2>Hedge fund strategy indexes</h2>
        <button type="button" disabled={rows.length === 0} onClick={() => downloadCsv(`hf-index-returns_${from}_${to}.csv`, toCsv(rows))}>
          Export CSV
        </button>
      </div>
      {/* The controls come first in the page, so they are reached first. On a wide screen they sit in a column on the right. */}
      <div className="explorer">
        <aside className="explorer-controls" aria-label="What to show">
          <MonthRangePicker months={dataset.months} from={from} to={to} onChange={(newFrom, newTo) => (setFrom(newFrom), setTo(newTo))} />
          <IndexPicker indexes={dataset.indexes} styles={styles} selected={selectedIds} onChange={setSelectedIds} />
        </aside>
        <div className="explorer-main">
          {selected.length === 0 ? (
            <p className="card">Select at least one index to see its returns.</p>
          ) : (
            <>
              {gaps.map((gap) => (
                <p key={gap.name} className="card notice">
                  <strong>No data:</strong> {gap.name} has no return for {gap.months.map(formatMonth).join(", ")}. Its monthly line has a gap there, and
                  its cumulative line stops at the last month before it.
                </p>
              ))}
              <ReturnChart title="Monthly return" rows={chartRows(rows, months, "monthly")} series={series} />
              <ReturnChart
                title="Cumulative return"
                note={`Compounded from ${formatMonth(from)}, the first month of the selected range.`}
                rows={chartRows(rows, months, "cumulative")}
                series={series}
              />
              <DataTable rows={rows} />
            </>
          )}
        </div>
      </div>
    </>
  );
}

/** Reshape the view rows for a chart: one row per month with a value per index id. */
function chartRows(rows: ViewRow[], months: string[], measure: "monthly" | "cumulative"): ChartRow[] {
  const byMonth = new Map<string, ChartRow>(months.map((month) => [month, { month }]));
  for (const row of rows) byMonth.get(row.month)![row.indexId] = row[measure];
  return [...byMonth.values()];
}
