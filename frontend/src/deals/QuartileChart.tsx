import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { LineKey } from "../components/LineKey";
import { formatQuarter, formatValue } from "../format";
import { formatGridline, gridlines } from "../gridlines";
import type { BenchmarkSeries, MetricInfo } from "./api";
import { cardClass } from "./WhenLoaded";

const MEDIAN = { color: "var(--series-1)" };
const BOOK = { color: "var(--series-composite)", dash: "5 4" };
const tick = { fill: "var(--text-secondary)", fontSize: 12 };

interface Props {
  metric: MetricInfo;
  series: BenchmarkSeries;
  /** The same metric with no filter set, drawn as a reference line. Null when no filter is set. */
  book: BenchmarkSeries | null;
  stale: boolean;
}

/** How a metric has moved, quarter by quarter: the median and the middle half of the selected deals. */
export function QuartileChart({ metric, series, book, stale }: Props) {
  const bookMedian = new Map(book?.quarters.map((quarter, i) => [quarter, book.p50[i]]));
  const rows = series.quarters.map((quarter, i) => ({
    quarter,
    n: series.n[i],
    p25: series.p25[i],
    p50: series.p50[i],
    p75: series.p75[i],
    band: [series.p25[i], series.p75[i]],
    book: bookMedian.get(quarter) ?? null,
  }));
  const format = (value: number | null) => formatValue(value, metric.unit);
  const valueLines = gridlines(rows.flatMap((row) => [row.p25, row.p75, row.book]));
  // One tick per year, on its first quarter.
  const ticks = rows.map((row) => row.quarter).filter((quarter) => quarter.slice(5, 7) === "03");

  return (
    <section className={cardClass(stale, true)}>
      <h2>{metric.label} over time</h2>
      <p className="note">
        {series.deals} deals, {rows.length} quarters. Quarters where fewer than 3 deals report the metric are left out.
      </p>
      {rows.length === 0 ? (
        <p>No quarter has enough deals for this selection.</p>
      ) : (
        <>
          <div className="legend">
            <span><LineKey style={MEDIAN} /> Median{book ? " of the selected deals" : ""}</span>
            <span><i className="band-key" /> Middle half of them (25th to 75th percentile)</span>
            {book && <span><LineKey style={BOOK} /> Median of the whole book</span>}
          </div>
          <div className="chart-area">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={rows} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--grid)" />
                <XAxis dataKey="quarter" ticks={ticks} tickFormatter={(q: string) => q.slice(0, 4)} tick={tick} tickLine={false} axisLine={{ stroke: "var(--axis)" }} />
                <YAxis tickFormatter={(value: number) => formatGridline(value, metric.unit)} tick={tick} tickLine={false} axisLine={false} width={56} ticks={valueLines} domain={[valueLines[0], valueLines[valueLines.length - 1]]} />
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
                        {book && <div className="readout-row"><LineKey style={BOOK} /><strong>{format(row.book)}</strong><span>Whole book median</span></div>}
                      </div>
                    );
                  }}
                />
                <Area dataKey="band" stroke="none" fill="var(--series-1)" fillOpacity={0.12} isAnimationActive={false} activeDot={false} />
                {book && <Line dataKey="book" type="linear" stroke={BOOK.color} strokeDasharray={BOOK.dash} strokeWidth={2} strokeLinecap="round" dot={false} activeDot={false} isAnimationActive={false} />}
                <Line dataKey="p50" type="linear" stroke="var(--series-1)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" dot={false} activeDot={{ r: 4, stroke: "var(--surface)", strokeWidth: 2 }} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </section>
  );
}

/** The figures the chart draws, as a table. */
export function QuartileTable({ metric, series, stale }: Omit<Props, "book">) {
  const format = (value: number) => formatValue(value, metric.unit);
  return (
    <section className={cardClass(stale, true)}>
      <h2>Data ({series.quarters.length} quarters)</h2>
      <p className="note">{metric.label} by quarter, for the selected deals: exactly what the Over time chart draws.</p>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Quarter</th>
              <th className="num">Deals reporting</th>
              <th className="num">25th percentile</th>
              <th className="num">Median</th>
              <th className="num">75th percentile</th>
            </tr>
          </thead>
          <tbody>
            {series.quarters.map((quarter, i) => (
              <tr key={quarter}>
                <td>{formatQuarter(quarter)}</td>
                <td className="num">{series.n[i]}</td>
                <td className="num">{format(series.p25[i])}</td>
                <td className="num">{format(series.p50[i])}</td>
                <td className="num">{format(series.p75[i])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
