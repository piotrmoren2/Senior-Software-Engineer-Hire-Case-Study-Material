import { LineKey } from "../components/LineKey";
import { formatMonth, formatPercent } from "../format";
import type { ChartSeries } from "./LinePlot";
import { MIN_MONTHS_TO_ANNUALISE, type RiskStats } from "./risk";

interface Props {
  /** The first month of the selected range, for the note under the table. */
  from: string;
  /** The charts are zoomed. These figures are not: they always cover the whole range. */
  zoomed: boolean;
  rows: { series: ChartSeries; stats: RiskStats }[];
}

/** Return and risk over the selected range, one line per selected index. */
export function RiskTable({ from, zoomed, rows }: Props) {
  return (
    <section className="card">
      <h2>Return and risk</h2>
      <div className="table-scroll tall">
        <table className="wrap-head">
          <thead>
            <tr>
              <th>Index</th>
              <th className="num">Months</th>
              <th className="num">Total return</th>
              <th className="num">Return a year</th>
              <th className="num">Volatility a year</th>
              <th className="num">Worst month</th>
              <th className="num">Deepest drawdown</th>
              <th>From peak to trough</th>
              <th>Back at the peak</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ series, stats }) => {
              const fall = stats.maxDrawdown;
              return (
                <tr key={series.id}>
                  <td>
                    <span className="keyed">
                      <LineKey style={series.style} />
                      {series.name}
                    </span>
                  </td>
                  <td className="num">{stats.months}</td>
                  <td className="num">{formatPercent(stats.totalReturn, 1)}</td>
                  <td className="num">{formatPercent(stats.annualisedReturn, 1)}</td>
                  <td className="num">{formatPercent(stats.annualisedVolatility, 1)}</td>
                  <td className="num">{stats.worst ? `${formatPercent(stats.worst.value, 1)} (${formatMonth(stats.worst.month)})` : "-"}</td>
                  <td className="num">{fall ? formatPercent(fall.depth, 1) : "-"}</td>
                  {/* When the table is squeezed, this is the one cell that wraps, and only between its two halves. */}
                  <td>
                    {fall ? (
                      <>
                        <span className="nowrap">{fall.peak ? formatMonth(fall.peak) : "start of range"} to</span>{" "}
                        <span className="nowrap">{formatMonth(fall.trough)}</span>
                      </>
                    ) : (
                      "-"
                    )}
                  </td>
                  <td className="nowrap">{fall ? (fall.recovery ? formatMonth(fall.recovery) : "not yet") : "-"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="note">
        Over the months from {formatMonth(from)} up to each index's first missing month. Yearly figures need at least {MIN_MONTHS_TO_ANNUALISE} months.
        Volatility is the standard deviation of monthly returns, times the square root of 12. A drawdown is the fall from the highest point reached
        so far.{zoomed && " The zoom does not change these figures: they cover the whole selected range."}
      </p>
    </section>
  );
}
