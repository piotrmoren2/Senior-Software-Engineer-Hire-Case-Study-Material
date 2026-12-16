import { useMemo, useState } from "react";
import { CopyLink } from "../components/CopyLink";
import { Tabs, tabId } from "../components/Tabs";
import { formatMonth } from "../format";
import { ChartCard } from "./ChartCard";
import { DataTable } from "./DataTable";
import { DrawdownTab } from "./DrawdownTab";
import { ExcessTab } from "./ExcessTab";
import { IndexPicker } from "./IndexPicker";
import { LinePlot } from "./LinePlot";
import { MonthRangePicker } from "./MonthRangePicker";
import { MonthlyGrid } from "./MonthlyGrid";
import { RiskTable } from "./RiskTable";
import { dataset, type IndexInfo } from "./data";
import { type ExplorerState, VIEWS } from "./explorerState";
import { missingMonths, monthsBetween, returnSeries } from "./returns";
import { riskStats } from "./risk";
import { seriesStyles } from "./seriesStyle";
import { useExplorerState } from "./useExplorerState";
import { chartRows, downloadCsv, rowsShown, toCsv, viewRows } from "./view";
import type { MonthWindow, ZoomControl } from "./zoom";

const styles = seriesStyles(dataset.indexes);
/** An index as the charts draw it. */
const asSeries = (index: IndexInfo) => ({ id: index.id, name: index.name, style: styles.get(index.id)! });
const composite = asSeries(dataset.indexes.find((index) => index.level === "composite")!);

/**
 * Hedge fund strategy indexes for the chosen indexes and months, as a set of views: cumulative return,
 * monthly return, return against the composite, and drawdown with rolling volatility as charts; return
 * and risk as a table; one index month by month with what moved underneath it; and the data behind it all.
 *
 * Every figure is calculated over the selected range. The zoom is applied last, to what is shown.
 */
export function IndexExplorer() {
  const { state, change, show } = useExplorerState();
  const { view, from, to } = state;
  // While a zoom handle is on the move its window is kept here, so the charts follow the hand without the address
  // being rewritten at every step. It counts only for the state it started from: when that changes under the hand
  // (Back, with the mouse button still down) the move is over.
  const [moving, setMoving] = useState<{ window: MonthWindow | null; during: ExplorerState } | null>(null);
  const zoomWindow = moving?.during === state ? moving.window : state.zoom;

  const selected = useMemo(() => dataset.indexes.filter((index) => state.selected.has(index.id)), [state.selected]);
  const months = useMemo(() => monthsBetween(dataset.months, from, to), [from, to]);
  const rows = useMemo(() => viewRows(dataset, selected, months), [selected, months]);
  const shown = useMemo(() => rowsShown(rows, zoomWindow), [rows, zoomWindow]);

  const series = selected.map(asSeries);
  const points = selected.map((index) => returnSeries(dataset.returns.get(index.id)!, months));
  const gaps = selected.map((index, i) => ({ name: index.name, months: missingMonths(points[i]) })).filter((gap) => gap.months.length > 0);
  const zoom: ZoomControl = {
    months,
    window: zoomWindow,
    onMove: (window) => setMoving({ window, during: state }),
    onChange: (window) => {
      setMoving(null);
      change({ zoom: window });
    },
  };

  return (
    <>
      <div className="page-head">
        <h2>Hedge fund strategy indexes</h2>
        <div className="page-actions">
          <CopyLink />
          <button
            type="button"
            disabled={shown.length === 0}
            onClick={() => downloadCsv(`hf-index-returns_${zoomWindow?.from ?? from}_${zoomWindow?.to ?? to}.csv`, toCsv(shown))}
          >
            Export CSV
          </button>
        </div>
      </div>
      {/* The controls come first in the page, so they are reached first. On a wide screen they sit in a column on the right. */}
      <div className="explorer">
        <aside className="explorer-controls" aria-label="What to show">
          {/* Beside the views, not above them: it applies to every view and must not push them down the page.
              First in the column, so it is in sight on a short screen, where the rest of the column scrolls. */}
          {gaps.map((gap) => (
            <p key={gap.name} className="card notice">
              <strong>No data:</strong> {gap.name} has no return for {gap.months.map(formatMonth).join(", ")}. Its monthly line has a gap there, and its
              other lines stop at the last month before it.
            </p>
          ))}
          {/* A new range is a new calculation, so it starts unzoomed. */}
          <MonthRangePicker months={dataset.months} from={from} to={to} onChange={(newFrom, newTo) => change({ from: newFrom, to: newTo, zoom: null })} zoom={zoom} />
          <IndexPicker indexes={dataset.indexes} styles={styles} selected={state.selected} onChange={(ids) => change({ selected: ids })} />
        </aside>
        <div className="explorer-main">
          <Tabs label="Views of the selected indexes" tabs={VIEWS} active={view} onChange={show} />
          <div className="tab-panel" role="tabpanel" aria-labelledby={tabId(view)}>
            {view === "months" ? (
              // This view looks at one index of its own choosing, so it works whatever is ticked.
              <MonthlyGrid
                dataset={dataset}
                months={months}
                styles={styles}
                focusId={state.focusId}
                onFocus={(id) => change({ focusId: id })}
                picked={state.picked}
                onPick={(month) => change({ picked: month })}
              />
            ) : selected.length === 0 ? (
              <p className="card">Select at least one index to see this view.</p>
            ) : view === "cumulative" ? (
              <ChartCard title="Cumulative return" note={`Compounded from ${formatMonth(from)}, the first month of the selected range.`} zoom={zoom}>
                {/* Zoomed, the axis fits the lines shown: looking closer at them is the point. */}
                <LinePlot rows={chartRows(shown, "cumulative")} series={series} zoom={zoom} fit={zoomWindow !== null} />
              </ChartCard>
            ) : view === "monthly" ? (
              <ChartCard title="Monthly return" zoom={zoom}>
                <LinePlot rows={chartRows(shown, "monthly")} series={series} zoom={zoom} />
              </ChartCard>
            ) : view === "excess" ? (
              <ExcessTab rows={shown} series={series} from={from} composite={composite} zoom={zoom} />
            ) : view === "drawdown" ? (
              <DrawdownTab rows={shown} series={series} from={from} zoom={zoom} />
            ) : view === "risk" ? (
              <RiskTable from={from} zoomed={zoomWindow !== null} rows={series.map((line, i) => ({ series: line, stats: riskStats(points[i]) }))} />
            ) : (
              <DataTable rows={shown} />
            )}
          </div>
        </div>
      </div>
    </>
  );
}
