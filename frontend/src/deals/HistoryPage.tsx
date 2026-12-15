import { useState } from "react";
import { formatTimestamp } from "../format";
import { api, type Contribution } from "./api";
import { useLoad } from "./useLoad";

/** Every addition to the benchmark, newest first, each with a way to take it back out. */
export function HistoryPage() {
  const [version, setVersion] = useState(0);
  const history = useLoad(() => api.contributions(), [version]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const undo = async (contribution: Contribution) => {
    if (!window.confirm(`Remove the ${contribution.rows_added} row(s) that contribution #${contribution.id} added?`)) return;
    try {
      await api.undo(contribution.id);
      setError(null);
      setMessage(`Contribution #${contribution.id} was undone. Its rows are no longer in the benchmark.`);
      setVersion((v) => v + 1);
    } catch (failure) {
      setError((failure as Error).message);
    }
  };

  return (
    <>
      <div className="page-head">
        <h2>History</h2>
      </div>
      {message && <p className="card" role="status">{message}</p>}
      {(error ?? history.error) && <p className="card error" role="alert">{error ?? history.error}</p>}

      {history.data && (
        <section className={`card ${history.loading ? "stale" : ""}`}>
          <h3>What has been added to the benchmark</h3>
          {history.data.length === 0 ? (
            <p>Nothing has been added yet. The benchmark holds only the starting book.</p>
          ) : (
            <>
              <div className="table-scroll tall">
                <table>
                  <thead>
                    <tr><th className="num">#</th><th>Added (UTC)</th><th>From file</th><th className="num">Rows</th><th>Status</th><th></th></tr>
                  </thead>
                  <tbody>
                    {history.data.map((contribution) => (
                      <tr key={contribution.id} className={contribution.undone_at ? "undone" : undefined}>
                        <td className="num">{contribution.id}</td>
                        <td>{formatTimestamp(contribution.created_at)}</td>
                        <td>{contribution.source ?? "-"}</td>
                        <td className="num">{contribution.rows_added}</td>
                        <td>{contribution.undone_at ? `undone ${formatTimestamp(contribution.undone_at)}` : "in the benchmark"}</td>
                        <td>
                          {contribution.undone_at ? "-" : (
                            <button type="button" className="quiet" onClick={() => undo(contribution)}>Undo</button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="note">
                Undo removes exactly the rows that one contribution added. A row belongs to the contribution that added it first: if a later file held
                the same deal and quarter, that row was skipped there, so undoing the first removes it. The starting book is not listed here and cannot
                be undone. Who added a contribution is not recorded yet, because the tool has no sign-in.
              </p>
            </>
          )}
        </section>
      )}
    </>
  );
}
