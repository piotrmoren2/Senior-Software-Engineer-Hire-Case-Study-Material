import { useState } from "react";
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { LineKey } from "../components/LineKey";
import { formatQuarter, formatValue } from "../format";
import { api, type BenchmarkSeries, type MetricInfo } from "./api";
import { useLoad } from "./useLoad";

const FILTER_LABELS: Record<string, string> = {
  fund: "Fund",
  sector: "Sector",
  country: "Country",
  security_type: "Security type",
  covenant: "Covenant",
  risk_category: "Risk category",
};
const MEDIAN = { color: "var(--series-1)" };
const tick = { fill: "var(--text-secondary)", fontSize: 12 };

/** How a metric has moved across the book, quarter by quarter: the median and the middle half of deals. */
export function BenchmarkPage() {
  const options = useLoad(() => api.options(), []);
  const [metricId, setMetricId] = useState("leverage");
  const [filters, setFilters] = useState<Record<string, string>>({});
  const series = useLoad(() => api.benchmark(metricId, filters), [metricId, filters]);

  if (options.error) return <p className="card error" role="alert">{options.error}</p>;
  if (!options.data) return <p className="card">Loading...</p>;
  const metric = options.data.metrics.find((m) => m.id === metricId)!;

  return (
    <>
      <div className="page-head">
        <h2>Deal benchmark</h2>
      </div>
      <fieldset className="filters filter-row">
        <legend>Show</legend>
        <label>
          Metric
          <select value={metricId} onChange={(event) => setMetricId(event.target.value)}>
            {options.data.metrics.map((m) => (
              <option key={m.id} value={m.id}>{m.label}</option>
            ))}
          </select>
        </label>
        {Object.entries(options.data.filters).map(([name, values]) => (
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
      </fieldset>

      {series.error && <p className="card error" role="alert">{series.error}</p>}
      {series.data && (
        <div className={series.loading ? "stale" : undefined}>
          <QuartileChart series={series.data} metric={metric} />
        </div>
      )}
    </>
  );
}

function QuartileChart({ series, metric }: { series: BenchmarkSeries; metric: MetricInfo }) {
  const rows = series.quarters.map((quarter, i) => ({
    quarter,
    n: series.n[i],
    p25: series.p25[i],
    p50: series.p50[i],
    p75: series.p75[i],
    band: [series.p25[i], series.p75[i]],
  }));
  const format = (value: number | null) => formatValue(value, metric.unit);
  // One tick per year, on its first quarter.
  const ticks = rows.map((row) => row.quarter).filter((quarter) => quarter.slice(5, 7) === "03");

  return (
    <section className="card">
      <h2>{metric.label} across the book</h2>
      <p className="note">
        {series.deals} deals, {rows.length} quarters. Quarters where fewer than 3 deals report the metric are left out.
      </p>
      {rows.length === 0 ? (
        <p>No quarter has enough deals for this selection.</p>
      ) : (
        <>
          <div className="legend">
            <span><LineKey style={MEDIAN} /> Median</span>
            <span><i className="band-key" /> Middle half of deals (25th to 75th percentile)</span>
          </div>
          <div className="chart-area">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={rows} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--grid)" />
                <XAxis dataKey="quarter" ticks={ticks} tickFormatter={(q: string) => q.slice(0, 4)} tick={tick} tickLine={false} axisLine={{ stroke: "var(--axis)" }} />
                <YAxis tickFormatter={(value: number) => formatValue(value, metric.unit, metric.unit === "pct" ? 0 : 1)} tick={tick} tickLine={false} axisLine={false} width={56} domain={["auto", "auto"]} />
                <Tooltip
                  isAnimationActive={false}
                  cursor={{ stroke: "var(--axis)", strokeWidth: 1 }}
                  content={({ active, label }) => {
                    const row = rows.find((r) => r.quarter === label);
                    if (!active || !row) return null;
                    return (
                      <div className="readout">
                        <div className="readout-month">{formatQuarter(row.quarter)}, {row.n} deals reporting</div>
                        <div className="readout-row"><i className="band-key" /><strong>{format(row.p75)}</strong><span>75th percentile</span></div>
                        <div className="readout-row"><LineKey style={MEDIAN} /><strong>{format(row.p50)}</strong><span>Median</span></div>
                        <div className="readout-row"><i className="band-key" /><strong>{format(row.p25)}</strong><span>25th percentile</span></div>
                      </div>
                    );
                  }}
                />
                <Area dataKey="band" stroke="none" fill="var(--series-1)" fillOpacity={0.12} isAnimationActive={false} activeDot={false} />
                <Line dataKey="p50" type="linear" stroke="var(--series-1)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" dot={false} activeDot={{ r: 4, stroke: "var(--surface)", strokeWidth: 2 }} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <details>
            <summary>Data table ({rows.length} quarters)</summary>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr><th>Quarter</th><th className="num">Deals reporting</th><th className="num">25th percentile</th><th className="num">Median</th><th className="num">75th percentile</th></tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.quarter}>
                      <td>{formatQuarter(row.quarter)}</td>
                      <td className="num">{row.n}</td>
                      <td className="num">{format(row.p25)}</td>
                      <td className="num">{format(row.p50)}</td>
                      <td className="num">{format(row.p75)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </section>
  );
}
