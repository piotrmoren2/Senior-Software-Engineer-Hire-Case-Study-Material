import { useEffect, useState } from "react";
import { FileDrop } from "./FileDrop";
import { type AddResult, api, type DealScore, type Difference, type Options, type Review, type ScoringRules } from "./api";
import { useLoad } from "./useLoad";

type Submission = { kind: "file"; file: File } | { kind: "deal"; deal: Record<string, string> };

/** Score deals against the benchmark: upload a CSV or type one deal in, read the report, then add what is valid. */
export function ScorePage() {
  const options = useLoad(() => api.options(), []);
  const [rules, setRules] = useState<ScoringRules | null>(null);
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [submission, setSubmission] = useState<Submission | null>(null);
  // Counts submissions, so what an earlier "Add" reported is cleared when something new is submitted.
  const [attempt, setAttempt] = useState(0);
  const submit = (next: Submission) => (setSubmission(next), setAttempt((n) => n + 1));
  const [review, setReview] = useState<Review | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const activeRules = rules ?? options.data?.scoring ?? null;
  // The two numbers themselves, for the effect below to depend on. The object holding them is new on
  // every render, so depending on it would score again on every render.
  const minPeers = activeRules?.min_peers;
  const extremePercent = activeRules?.extreme_percent;

  // Score when something is submitted, and again when the thresholds change, so the readings always match them.
  useEffect(() => {
    if (!submission || minPeers === undefined || extremePercent === undefined) return;
    const thresholds = { min_peers: minPeers, extreme_percent: extremePercent };
    let current = true;
    // Starting a request is what this effect is for, and "busy" says that it has started.
    // oxlint-disable-next-line react/set-state-in-effect
    setBusy(true);
    const request = submission.kind === "file" ? api.scoreFile(submission.file, thresholds) : api.scoreDeal(submission.deal, thresholds);
    request.then(
      (result) => current && (setReview(result), setError(null), setBusy(false)),
      (failure: Error) => current && (setReview(null), setError(failure.message), setBusy(false)),
    );
    return () => {
      current = false;
    };
  }, [submission, minPeers, extremePercent]);

  if (options.error) return <p className="card error" role="alert">{options.error}</p>;
  if (!options.data || !activeRules) return <p className="card">Loading...</p>;

  return (
    <>
      <div className="page-head">
        <h2>Score a deal</h2>
      </div>

      <div className="score-inputs">
        <section className="card upload-card">
          <h3>Upload a CSV</h3>
          <p className="note">One row per deal per quarter, with the benchmark's columns. Deals from a file can be added to the benchmark.</p>
          <FileDrop
            current={submission?.kind === "file" ? submission.file : null}
            busy={busy}
            onFile={(file) => submit({ kind: "file", file })}
          />
        </section>

        <TypedDealForm options={options.data} values={typed} onChange={setTyped} onSubmit={() => submit({ kind: "deal", deal: { ...typed, sector: typed.sector ?? options.data!.sectors[0] } })} />
      </div>

      <RulesForm rules={activeRules} onChange={setRules} />

      {error && <p className="card error" role="alert">{error}</p>}
      {review && (
        <div className={busy ? "stale" : undefined}>
          <ReviewReport review={review} attempt={attempt} />
        </div>
      )}
    </>
  );
}

/** A typical value for each unit, shown faintly in an empty field. */
const EXAMPLES: Record<string, string> = { x: "5.2", pct: "0.45", bps: "450", par: "98.5" };

/**
 * One deal typed in by hand. The sector leads, because it decides the peers. The metrics follow in
 * columns, one per group, each field with its name on the left and its unit on the right.
 */
function TypedDealForm({ options, values, onChange, onSubmit }: { options: Options; values: Record<string, string>; onChange: (values: Record<string, string>) => void; onSubmit: () => void }) {
  const set = (name: string, value: string) => onChange({ ...values, [name]: value });
  const groups = [...new Set(options.metrics.map((metric) => metric.group))];
  return (
    <form className="card typed-deal" onSubmit={(event) => (event.preventDefault(), onSubmit())}>
      <h3>Or type in one deal</h3>
      <p className="note">
        Scored only: a typed-in deal has no id or quarter, so it cannot be added. Leave a metric blank if it is not known. Percentages are typed as
        decimals: 0.45 means 45%.
      </p>
      <label className="field-row sector-row">
        <span>Sector</span>
        <select value={values.sector ?? options.sectors[0]} onChange={(event) => set("sector", event.target.value)}>
          {options.sectors.map((sector) => (
            <option key={sector}>{sector}</option>
          ))}
        </select>
      </label>
      <div className="field-groups">
        {groups.map((group) => (
          <div key={group} className="field-group" role="group" aria-label={group}>
            <h4>{group}</h4>
            {options.metrics
              .filter((metric) => metric.group === group)
              .map((metric) => (
                <label key={metric.id} className="field-row">
                  <span>{metric.label}</span>
                  <span className="unit-input">
                    <input inputMode="decimal" placeholder={`e.g. ${EXAMPLES[metric.unit]}`} value={values[metric.id] ?? ""} onChange={(event) => set(metric.id, event.target.value)} />
                    <span>{metric.entry_hint}</span>
                  </span>
                </label>
              ))}
          </div>
        ))}
      </div>
      <button type="submit">Score deal</button>
    </form>
  );
}

/** What was typed as a whole number between low and high. Anything that is not a number gives the fallback. */
function number(value: string, low: number, high: number, fallback: number): number {
  const parsed = Math.round(Number(value));
  return Number.isFinite(parsed) && value !== "" ? Math.min(high, Math.max(low, parsed)) : fallback;
}

/** The two thresholds behind a reading. Changing one re-scores what is on screen. */
function RulesForm({ rules, onChange }: { rules: ScoringRules; onChange: (rules: ScoringRules) => void }) {
  return (
    <fieldset className="rules">
      <legend>When to call a value high or low</legend>
      <label>
        The deal is above or below at least
        <input type="number" min={50} max={100} value={rules.extreme_percent} onChange={(event) => onChange({ ...rules, extreme_percent: number(event.target.value, 50, 100, rules.extreme_percent) })} />
        % of its peers
      </label>
      <label>
        and at least
        <input type="number" min={3} max={200} value={rules.min_peers} onChange={(event) => onChange({ ...rules, min_peers: number(event.target.value, 3, 200, rules.min_peers) })} />
        peers report the metric
      </label>
    </fieldset>
  );
}

function ReviewReport({ review, attempt }: { review: Review; attempt: number }) {
  return (
    <>
      <section className="card">
        <h3>What was read</h3>
        <p>
          {review.total} row(s) submitted: {review.results.length} valid, {review.rejected} left out.
        </p>
        {review.issues.length > 0 && (
          <>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr><th>Line</th><th>Column</th><th>Value</th><th>Problem</th><th>Result</th></tr>
                </thead>
                <tbody>
                  {review.issues.map((issue, i) => (
                    <tr key={i}>
                      <td>{issue.line ?? "-"}</td>
                      <td>{issue.column ?? "-"}</td>
                      <td>{issue.value ?? "-"}</td>
                      <td>{issue.message}</td>
                      <td><span className={`tone tone-${issue.level === "error" ? "bad" : "warn"}`}>{issue.level === "error" ? "left out" : "check"}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="note">A row with any "left out" problem is not scored and cannot be added. "check" marks an unusual value: on its own it does not stop a row.</p>
          </>
        )}
      </section>

      {review.results.map((deal, i) => (
        <DealCard key={`${deal.deal_id}-${i}`} deal={deal} />
      ))}

      {review.results.length > 0 && (
        <p className="card note">
          "Above 4 of 5" means four of the five peers that report the metric have a lower value. A reading appears only when a deal is above or below at
          least {review.rules.extreme_percent}% of a group of {review.rules.min_peers} or more: sector peers when there are enough, otherwise all recent
          deals. Readings are from the lender's side.
        </p>
      )}

      <AddPanel key={attempt} review={review} />
    </>
  );
}

function DealCard({ deal }: { deal: DealScore }) {
  return (
    <section className="card">
      <h3>{deal.deal_id} {deal.company} ({deal.sector})</h3>
      {deal.in_benchmark &&
        (deal.differs_from_stored.length === 0 ? (
          <p className="note">Already in the benchmark for this quarter with the same figures, so it will not be added again.</p>
        ) : (
          <p className="notice">
            <strong>Already in the benchmark with different figures:</strong> {describe(deal.differs_from_stored)}. It will not be added: replacing
            stored figures is not supported yet.
          </p>
        ))}
      <p>
        Compared with <strong>{deal.sector_peers.deals} {deal.sector} deal(s)</strong> and with all <strong>{deal.book.deals} deal(s)</strong> in the book
        that reported between {deal.book.first_quarter ?? "-"} and {deal.book.last_quarter ?? "-"}. Each deal counts once, at its latest figures.
      </p>
      {deal.few_sector_peers && (
        <p className="notice"><strong>Few sector peers:</strong> {deal.sector_peers.deals} is too few to call a value unusual, so readings below rest on all recent deals.</p>
      )}
      <div className="table-scroll tall">
        <table>
          <thead>
            <tr>
              <th>Metric</th><th className="num">This deal</th><th className="num">Sector median</th><th className="num">Sector range</th>
              <th>Among sector peers</th><th>Among all recent deals</th><th>Reading</th>
            </tr>
          </thead>
          <tbody>
            {deal.scores.map((score) => (
              <tr key={score.metric}>
                <td>{score.label}</td>
                <td className="num">{score.value}</td>
                <td className="num">{score.median}</td>
                <td className="num">{score.lowest === "-" ? "-" : `${score.lowest} to ${score.highest}`}</td>
                <td>{score.in_sector?.peers ? `above ${score.in_sector.below} of ${score.in_sector.peers}` : "-"}</td>
                <td>{score.in_book?.peers ? `above ${score.in_book.percent_below}% of ${score.in_book.peers}` : "-"}</td>
                <td>
                  {score.reading ? (
                    <>
                      <span className={`tone tone-${score.tone}`}>{score.reading}</span>
                      {score.basis === "book" && <span className="hint"> (vs all recent deals)</span>}
                    </>
                  ) : (
                    "-"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

const show = (value: string | number | null) => (value === null ? "blank" : String(value));

/** "leverage is 6.66 there and 9.99 here; ltv is ..." */
function describe(differences: Difference[]): string {
  return differences.map((d) => `${d.column} is ${show(d.stored)} there and ${show(d.submitted)} here`).join("; ");
}

function AddPanel({ review }: { review: Review }) {
  const [includeWarnings, setIncludeWarnings] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<AddResult | null>(null);

  if (!review.can_add) return null;
  if (result) return <AddOutcome result={result} />;
  if (review.addable.length === 0) return <p className="card">Nothing to add to the benchmark from this file.</p>;

  const ready = review.addable.length - review.addable_with_warnings;
  const add = async () => {
    setBusy(true);
    try {
      setResult(await api.addContribution(review.addable, includeWarnings, review.source));
    } catch (failure) {
      setError((failure as Error).message);
      setBusy(false);
    }
  };

  return (
    <section className="card">
      <h3>Add to the benchmark</h3>
      <p>
        {ready} row(s) ready to add.
        {review.already_in_benchmark > 0 && ` ${review.already_in_benchmark} already in the benchmark.`}
        {review.rejected > 0 && ` ${review.rejected} left out.`}
      </p>
      {review.addable_with_warnings > 0 && (
        <label className="check">
          <input type="checkbox" checked={includeWarnings} onChange={(event) => setIncludeWarnings(event.target.checked)} />
          Also add the {review.addable_with_warnings} row(s) marked "check"
        </label>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <button type="button" disabled={busy || (ready === 0 && !includeWarnings)} onClick={add}>
        Add to benchmark
      </button>
    </section>
  );
}

/** What the add did: how many rows went in, and why any others did not. */
function AddOutcome({ result }: { result: AddResult }) {
  const { contribution, skipped } = result;
  const anyDifferent = skipped.some((row) => row.reason === "different");
  return (
    <section className="card" role="status">
      <h3>{contribution ? `Added ${contribution.rows_added} row(s) to the benchmark` : "Nothing was added"}</h3>
      {contribution && (
        <p>
          Recorded as contribution #{contribution.id}. It can be undone in the <a href="#/history">history</a>.
        </p>
      )}
      {skipped.length > 0 && (
        <>
          <p>{skipped.length} row(s) were not added, because the benchmark already holds that deal and quarter:</p>
          <ul>
            {skipped.map((row) => (
              <li key={`${row.deal_id}-${row.quarter}`}>
                <strong>{row.deal_id}</strong>, {row.quarter}:{" "}
                {row.reason === "identical" ? (
                  "stored with the same figures."
                ) : (
                  <>
                    <span className="tone tone-warn">stored with different figures</span> ({describe(row.differences)}).
                  </>
                )}
              </li>
            ))}
          </ul>
          {anyDifferent && <p className="note">The stored figures were kept. Replacing them is not supported yet.</p>}
        </>
      )}
    </section>
  );
}
