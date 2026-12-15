import { formatMonth, formatPercent } from "../format";
import type { ViewRow } from "./view";

/** The same rows the charts draw and the export writes, as a table. */
export function DataTable({ rows }: { rows: ViewRow[] }) {
  return (
    <section className="card fill">
      <h2>Data ({rows.length} rows)</h2>
      <p className="note">One row per index per month: exactly what the charts draw and what Export CSV writes.</p>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Month</th>
              <th>Index</th>
              <th className="num">Monthly return</th>
              <th className="num">Cumulative return</th>
              <th className="num">Drawdown</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={`${row.indexId}-${row.month}`}>
                <td>{formatMonth(row.month)}</td>
                <td>{row.indexName}</td>
                <td className="num">{formatPercent(row.monthly)}</td>
                <td className="num">{formatPercent(row.cumulative)}</td>
                <td className="num">{formatPercent(row.drawdown)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
