import { formatMonth, formatPercent, formatPoints } from "../format";
import type { ViewRow } from "./view";

/** The same rows the charts draw and the export writes, as a table. */
export function DataTable({ rows }: { rows: ViewRow[] }) {
  return (
    <section className="card fill">
      <h2>Data ({rows.length} rows)</h2>
      <p className="note">One row per index per month: exactly what the charts draw and what Export CSV writes.</p>
      <div className="table-scroll">
        <table className="wrap-head">
          <thead>
            <tr>
              <th>Month</th>
              <th>Index</th>
              <th className="num">Monthly return</th>
              <th className="num">Cumulative return</th>
              <th className="num">Drawdown</th>
              <th className="num">Excess return</th>
              <th className="num">Rolling 12-month volatility</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={`${row.indexId}-${row.month}`}>
                <td className="nowrap">{formatMonth(row.month)}</td>
                <td className="nowrap">{row.indexName}</td>
                <td className="num">{formatPercent(row.monthly)}</td>
                <td className="num">{formatPercent(row.cumulative)}</td>
                <td className="num">{formatPercent(row.drawdown)}</td>
                <td className="num">{formatPoints(row.excess)}</td>
                <td className="num">{formatPercent(row.rollingVolatility)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
