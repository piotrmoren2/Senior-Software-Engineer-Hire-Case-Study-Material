import { CartesianGrid, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from "recharts";
import { LineKey } from "../components/LineKey";
import { formatQuarter, formatValue } from "../format";
import { formatGridline, gridlines } from "../gridlines";
import { api, type Filters, type MetricInfo, type MetricPair, type PairPoint } from "./api";
import { useLoad } from "./useLoad";
import { cardClass, WhenLoaded } from "./WhenLoaded";

const MEDIAN = { color: "var(--text-secondary)", dash: "4 4" };
const tick = { fill: "var(--text-secondary)", fontSize: 12 };
const axisTitle = { fill: "var(--text-secondary)", fontSize: 12 };

interface Props {
  /** The metric across the page, drawn left to right. */
  x: MetricInfo;
  /** The metric it is set against, drawn bottom to top. */
  y: MetricInfo;
  metrics: MetricInfo[];
  onY: (id: string) => void;
  filters: Filters;
}

/**
 * Of the deals above the median for x, how many are also above the median for y.
 * A deal exactly on a median is not above it.
 */
export function highOnBoth(points: { x: number; y: number }[], xMedian: number, yMedian: number): { high: number; alsoHigh: number } {
  const high = points.filter((point) => point.x > xMedian);
  return { high: high.length, alsoHigh: high.filter((point) => point.y > yMedian).length };
}

/**
 * Two metrics set against each other, one dot per recent deal: is more of one met with more of the other?
 * With leverage against margin, that is whether the extra risk is paid for.
 */
export function MetricPairChart({ x, y, metrics, onY, filters }: Props) {
  const load = useLoad(() => api.pair(x.id, y.id, filters), [x.id, y.id, filters]);

  return (
    <WhenLoaded load={load}>
      {(data, stale) => (
        <section className={cardClass(stale, true)}>
          <div className="card-head">
            <h2>
              {x.label} against {y.label}
            </h2>
            <label className="inline-field">
              Against
              <select value={y.id} onChange={(event) => onY(event.target.value)}>
                {metrics.filter((metric) => metric.id !== x.id).map((metric) => (
                  <option key={metric.id} value={metric.id}>{metric.label}</option>
                ))}
              </select>
            </label>
          </div>
          {data.points.length === 0 ? <p>No recent deal in this selection reports both metrics.</p> : <Dots data={data} x={x} y={y} />}
        </section>
      )}
    </WhenLoaded>
  );
}

function Dots({ data, x, y }: { data: MetricPair; x: MetricInfo; y: MetricInfo }) {
  const { points, recent } = data;
  const xMedian = data.x_median!;
  const yMedian = data.y_median!;
  const { high, alsoHigh } = highOnBoth(points, xMedian, yMedian);
  const formatX = (value: number) => formatValue(value, x.unit);
  const formatY = (value: number) => formatValue(value, y.unit);
  const xLines = gridlines(points.map((point) => point.x));
  const yLines = gridlines(points.map((point) => point.y));
  const byX = [...points].sort((a, b) => b.x - a.x);

  return (
    <>
      <p className="note">
        {points.length} of the {recent.deals} deals that reported between {formatQuarter(recent.first_quarter!)} and {formatQuarter(recent.last_quarter!)}{" "}
        report both, each at its latest figure. Of the {high} above the median for {x.label}, {alsoHigh} are also above the median for {y.label}.
        {x.high && y.high && ` Higher ${x.label} means ${x.high}; higher ${y.label} means ${y.high}.`}
      </p>
      <div className="legend">
        <span><i className="dot-key" /> One deal</span>
        <span><LineKey style={MEDIAN} /> Median of each metric ({formatX(xMedian)} and {formatY(yMedian)})</span>
      </div>
      <div className="chart-area">
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 8, right: 16, bottom: 20, left: 8 }}>
            <CartesianGrid stroke="var(--grid)" />
            <XAxis
              type="number"
              dataKey="x"
              ticks={xLines}
              domain={[xLines[0], xLines[xLines.length - 1]]}
              tickFormatter={(value: number) => formatGridline(value, x.unit)}
              tick={tick}
              tickLine={false}
              axisLine={{ stroke: "var(--axis)" }}
              label={{ value: x.label, position: "insideBottom", offset: -12, ...axisTitle }}
            />
            <YAxis
              type="number"
              dataKey="y"
              ticks={yLines}
              domain={[yLines[0], yLines[yLines.length - 1]]}
              tickFormatter={(value: number) => formatGridline(value, y.unit)}
              tick={tick}
              tickLine={false}
              axisLine={false}
              width={72}
              label={{ value: y.label, angle: -90, position: "insideLeft", ...axisTitle }}
            />
            <ReferenceLine x={xMedian} stroke={MEDIAN.color} strokeDasharray={MEDIAN.dash} />
            <ReferenceLine y={yMedian} stroke={MEDIAN.color} strokeDasharray={MEDIAN.dash} />
            <Tooltip
              isAnimationActive={false}
              cursor={false}
              content={({ active, payload }) => {
                const point = payload?.[0]?.payload as PairPoint | undefined;
                if (!active || !point) return null;
                return (
                  <div className="readout">
                    <div className="readout-month">
                      {point.company} ({point.deal_id}), {point.sector}
                    </div>
                    <div className="readout-row plain"><strong>{formatX(point.x)}</strong><span>{x.label}</span></div>
                    <div className="readout-row plain"><strong>{formatY(point.y)}</strong><span>{y.label}</span></div>
                  </div>
                );
              }}
            />
            {/* Each dot has a ring in the surface colour so overlapping dots stay countable, and a wider invisible target for the pointer. */}
            <Scatter
              data={points}
              isAnimationActive={false}
              shape={({ cx, cy }: { cx?: number; cy?: number }) => (
                <g>
                  <circle cx={cx} cy={cy} r={11} fill="transparent" />
                  <circle cx={cx} cy={cy} r={5} fill="var(--series-1)" fillOpacity={0.8} stroke="var(--surface)" strokeWidth={1.5} />
                </g>
              )}
            />
          </ScatterChart>
        </ResponsiveContainer>
      </div>
      <details>
        <summary>The deals as a table ({points.length})</summary>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Deal</th>
                <th>Company</th>
                <th>Sector</th>
                <th className="num">{x.label}</th>
                <th className="num">{y.label}</th>
              </tr>
            </thead>
            <tbody>
              {byX.map((point) => (
                <tr key={point.deal_id}>
                  <td>{point.deal_id}</td>
                  <td>{point.company}</td>
                  <td>{point.sector}</td>
                  <td className="num">{formatX(point.x)}</td>
                  <td className="num">{formatY(point.y)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
