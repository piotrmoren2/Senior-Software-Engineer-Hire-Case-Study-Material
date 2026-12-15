import { useState } from "react";
import { formatMonth, formatPercent } from "../format";
import type { ViewRow } from "./view";

/** The same rows the charts draw and the export writes, as a table. Closed until asked for. */
export function DataTable({ rows }: { rows: ViewRow[] }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="card" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>Data table ({rows.length} rows)</summary>
      {open && (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Month</th>
                <th>Index</th>
                <th className="num">Monthly return</th>
                <th className="num">Cumulative return</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={`${row.indexId}-${row.month}`}>
                  <td>{formatMonth(row.month)}</td>
                  <td>{row.indexName}</td>
                  <td className="num">{formatPercent(row.monthly)}</td>
                  <td className="num">{formatPercent(row.cumulative)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </details>
  );
}
