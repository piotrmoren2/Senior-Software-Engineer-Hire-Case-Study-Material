import { useMemo, useState } from "react";
import { Tabs, tabId } from "../components/Tabs";
import { formatMonth } from "../format";
import { navigate, useRoute } from "../router";
import { DataTable } from "./DataTable";
import { IndexPicker } from "./IndexPicker";
import { MonthRangePicker } from "./MonthRangePicker";
import { MonthlyGrid } from "./MonthlyGrid";
import { type ChartRow, ReturnChart } from "./ReturnChart";
import { RiskTable } from "./RiskTable";
import { dataset } from "./data";
import { monthsBetween, returnSeries } from "./returns";
import { riskStats } from "./risk";
import { seriesStyles } from "./seriesStyle";
import { downloadCsv, toCsv, type ViewRow, viewRows } from "./view";

const styles = seriesStyles(dataset.indexes);
// Opening view: the composite against its four strategies, over the whole history.
const DEFAULT_SELECTION = dataset.indexes.filter((index) => index.level !== "sub_strategy").map((index) => index.id);

// One view at a time, so nothing needs scrolling to. The first is what the screen opens on.
const VIEWS = [
  { id: "cumulative", label: "Cumulative" },
  { id: "monthly", label: "Monthly" },
  { id: "drawdown", label: "Drawdown" },
  { id: "risk", label: "Return and risk" },
  { id: "months", label: "Month by month" },
  { id: "data", label: "Data" },
] as const;
type View = (typeof VIEWS)[number]["id"];

/**
 * Hedge fund strategy indexes for the chosen indexes and months, as a set of views: cumulative return,
 * monthly return and drawdown as charts, return and risk as a table, one index month by month with
 * what moved underneath it, and the data behind it all.
 */
export function IndexExplorer() {
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(new Set(DEFAULT_SELECTION));
  const [from, setFrom] = useState(dataset.months[0]);
  const [to, setTo] = useState(dataset.months[dataset.months.length - 1]);
  // Which index and month the month-by-month view is on. Kept here so it is still there after visiting another view.
  const [focusId, setFocusId] = useState(dataset.indexes[0].id);
  const [pickedMonth, setPickedMonth] = useState<string | null>(null);

  // The view is part of the address (#/?view=drawdown), so it survives a reload and can be linked to.
  const route = useRoute();
  const view: View = VIEWS.find((candidate) => candidate.id === route.query.get("view"))?.id ?? VIEWS[0].id;
  const setView = (id: View) => navigate(id === VIEWS[0].id ? "/" : `/?view=${id}`);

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
          {/* Beside the views, not above them: it applies to every view and must not push them down the page. */}
          {gaps.map((gap) => (
            <p key={gap.name} className="card notice">
              <strong>No data:</strong> {gap.name} has no return for {gap.months.map(formatMonth).join(", ")}. Its monthly line has a gap there, and its
              cumulative and drawdown lines stop at the last month before it.
            </p>
          ))}
        </aside>
        <div className="explorer-main">
          <Tabs label="Views of the selected indexes" tabs={VIEWS} active={view} onChange={setView} />
          <div className="tab-panel" role="tabpanel" aria-labelledby={tabId(view)}>
            {view === "months" ? (
              // This view looks at one index of its own choosing, so it works whatever is ticked.
              <MonthlyGrid dataset={dataset} months={months} styles={styles} focusId={focusId} onFocus={setFocusId} picked={pickedMonth} onPick={setPickedMonth} />
            ) : selected.length === 0 ? (
              <p className="card">Select at least one index to see this view.</p>
            ) : view === "cumulative" ? (
              <ReturnChart
                title="Cumulative return"
                note={`Compounded from ${formatMonth(from)}, the first month of the selected range.`}
                rows={chartRows(rows, months, "cumulative")}
                series={series}
              />
            ) : view === "monthly" ? (
              <ReturnChart title="Monthly return" rows={chartRows(rows, months, "monthly")} series={series} />
            ) : view === "drawdown" ? (
              <ReturnChart
                title="Drawdown"
                note={`How far each index is below the highest point it has reached since ${formatMonth(from)}. At 0% it is at a new high.`}
                rows={chartRows(rows, months, "drawdown")}
                series={series}
              />
            ) : view === "risk" ? (
              <RiskTable from={from} rows={series.map((line) => ({ series: line, stats: riskStats(returnSeries(dataset.returns.get(line.id)!, months)) }))} />
            ) : (
              <DataTable rows={rows} />
            )}
          </div>
        </div>
      </div>
    </>
  );
}

/** Reshape the view rows for a chart: one row per month with a value per index id. */
function chartRows(rows: ViewRow[], months: string[], measure: "monthly" | "cumulative" | "drawdown"): ChartRow[] {
  const byMonth = new Map<string, ChartRow>(months.map((month) => [month, { month }]));
  for (const row of rows) byMonth.get(row.month)![row.indexId] = row[measure];
  return [...byMonth.values()];
}
