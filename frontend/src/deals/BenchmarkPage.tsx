import { useState } from "react";
import { Tabs, tabId } from "../components/Tabs";
import { navigate, useRoute } from "../router";
import { api, type Filters, type Options } from "./api";
import { CoverageGrid } from "./CoverageGrid";
import { GroupRanges, type Grouping } from "./GroupRanges";
import { MetricPairChart } from "./MetricPairChart";
import { QuartileChart, QuartileTable } from "./QuartileChart";
import { useLoad } from "./useLoad";
import { WhenLoaded } from "./WhenLoaded";

const FILTER_LABELS: Record<string, string> = {
  fund: "Fund",
  sector: "Sector",
  country: "Country",
  security_type: "Security type",
  covenant: "Covenant",
  risk_category: "Risk category",
};

// One view at a time, so nothing needs scrolling to. The first is what the screen opens on.
const VIEWS = [
  { id: "time", label: "Over time" },
  { id: "groups", label: "By group" },
  { id: "pair", label: "Two metrics" },
  { id: "coverage", label: "Coverage" },
  { id: "data", label: "Data" },
] as const;
type View = (typeof VIEWS)[number]["id"];

/** The benchmark from four sides: over time, group by group, one metric against another, and how much data is behind it. */
export function BenchmarkPage() {
  const options = useLoad(() => api.options(), []);
  return (
    <>
      <div className="page-head">
        <h2>Deal benchmark</h2>
      </div>
      <WhenLoaded load={options}>{(data) => <Benchmark options={data} />}</WhenLoaded>
    </>
  );
}

function Benchmark({ options }: { options: Options }) {
  const [metricId, setMetricId] = useState(options.metrics[0].id);
  const [filters, setFilters] = useState<Filters>({});
  // What each view was last set to. Kept here so it is still there after visiting another view.
  const [groupBy, setGroupBy] = useState("sector");
  const [againstId, setAgainstId] = useState("margin_bps");

  // The view is part of the address (#/benchmark?view=groups), so it survives a reload and can be linked to.
  const route = useRoute();
  const view: View = VIEWS.find((candidate) => candidate.id === route.query.get("view"))?.id ?? VIEWS[0].id;
  const setView = (id: View) => navigate(id === VIEWS[0].id ? "/benchmark" : `/benchmark?view=${id}`);

  const metric = options.metrics.find((m) => m.id === metricId)!;
  // A metric is not set against itself: when the page's metric becomes the one it was set against, take the first other.
  const against = options.metrics.find((m) => m.id === againstId && m.id !== metricId) ?? options.metrics.find((m) => m.id !== metricId)!;
  const groupings: Grouping[] = Object.keys(options.filters).map((id) => ({ id, label: FILTER_LABELS[id] ?? id }));
  const filtered = Object.values(filters).some((value) => value !== "");

  const series = useLoad(() => api.benchmark(metricId, filters), [metricId, filters]);
  // The whole book as a reference line. With no filter set it would be the same line twice, so it is not asked for.
  const book = useLoad(() => (filtered ? api.benchmark(metricId, {}) : Promise.resolve(null)), [metricId, filtered]);

  return (
    // The controls come first in the page, so they are reached first. On a wide screen they sit in a column on the right.
    <div className="explorer">
      <aside className="explorer-controls" aria-label="What to show">
        <fieldset className="filter-stack">
          <legend>Metric</legend>
          <select aria-label="Metric" value={metricId} onChange={(event) => setMetricId(event.target.value)}>
            {options.metrics.map((m) => (
              <option key={m.id} value={m.id}>{m.label}</option>
            ))}
          </select>
        </fieldset>
        <fieldset className="filter-stack">
          <legend>Deals</legend>
          {Object.entries(options.filters).map(([name, values]) => (
            <label key={name}>
              {FILTER_LABELS[name] ?? name}
              <select value={filters[name] ?? ""} onChange={(event) => setFilters({ ...filters, [name]: event.target.value })}>
                <option value="">All</option>
                {values.map((value) => (
                  <option key={value} value={value}>{value}</option>
                ))}
              </select>
            </label>
          ))}
          <button type="button" className="link" disabled={!filtered} onClick={() => setFilters({})}>
            Clear filters
          </button>
        </fieldset>
      </aside>
      <div className="explorer-main">
        <Tabs label="Views of the benchmark" tabs={VIEWS} active={view} onChange={setView} />
        <div className="tab-panel" role="tabpanel" aria-labelledby={tabId(view)}>
          {view === "groups" ? (
            <GroupRanges metric={metric} filters={filters} groupings={groupings} by={groupBy} onBy={setGroupBy} />
          ) : view === "pair" ? (
            <MetricPairChart x={metric} y={against} metrics={options.metrics} onY={setAgainstId} filters={filters} />
          ) : view === "coverage" ? (
            <CoverageGrid filters={filters} />
          ) : (
            <WhenLoaded load={series}>
              {(data, stale) =>
                view === "data" ? (
                  <QuartileTable metric={metric} series={data} stale={stale} />
                ) : (
                  <QuartileChart metric={metric} series={data} book={filtered ? book.data : null} stale={stale} />
                )
              }
            </WhenLoaded>
          )}
        </div>
      </div>
    </div>
  );
}
