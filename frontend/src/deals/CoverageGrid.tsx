import { api, type Coverage, type Filters } from "./api";
import { useLoad } from "./useLoad";
import { cardClass, WhenLoaded } from "./WhenLoaded";

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const percent = (share: number) => `${Math.round(share * 100)}%`;

/** A cell's colour: the more of its rows leave the metric blank, the stronger. A quarter blank is full strength. */
function shade(missing: number): string {
  return `color-mix(in srgb, var(--warning) ${Math.round(Math.min(1, missing * 4) * 55)}%, var(--cell))`;
}

/**
 * How much data stands behind the benchmark: deals and rows per year, and the share of rows that report
 * each metric. A blank is left out of every median and score, so a thinly reported metric rests on fewer
 * deals than the size of the book suggests.
 */
export function CoverageGrid({ filters }: { filters: Filters }) {
  const load = useLoad(() => api.coverage(filters), [filters]);
  return (
    <WhenLoaded load={load}>
      {(data, stale) => (
        <section className={cardClass(stale)}>
          <h2>How much data stands behind the benchmark</h2>
          {data.years.length === 0 ? <p>No deals match this selection.</p> : <Grid data={data} />}
        </section>
      )}
    </WhenLoaded>
  );
}

function Grid({ data }: { data: Coverage }) {
  const allRows = sum(data.rows);
  const overall = data.metrics.map((metric) => ({ ...metric, share: sum(metric.reported) / allRows }));
  const thinnest = overall.reduce((least, metric) => (metric.share < least.share ? metric : least));

  return (
    <>
      <p className="note">
        {allRows.toLocaleString("en-GB")} rows from {data.years[0]} to {data.years[data.years.length - 1]}. A row is one deal at one quarter-end.{" "}
        {thinnest.share < 1 ? `The least reported metric is ${thinnest.label}: it is filled in on ${percent(thinnest.share)} of rows.` : "Every metric is filled in on every row."}
      </p>
      <div className="table-scroll tall">
        <table className="coverage-grid">
          <thead>
            <tr>
              <th scope="col">Per year</th>
              {data.years.map((year) => (
                <th key={year} scope="col">{year}</th>
              ))}
              <th scope="col">All years</th>
            </tr>
          </thead>
          <tbody>
            <tr className="counts">
              <th scope="row">Deals</th>
              {data.deals.map((count, i) => (
                <td key={data.years[i]}>{count}</td>
              ))}
              <td />
            </tr>
            <tr className="counts">
              <th scope="row">Rows</th>
              {data.rows.map((count, i) => (
                <td key={data.years[i]}>{count}</td>
              ))}
              <td>{allRows.toLocaleString("en-GB")}</td>
            </tr>
            {overall.map((metric) => (
              <tr key={metric.metric}>
                <th scope="row">{metric.label}</th>
                {metric.reported.map((reported, i) => {
                  const share = reported / data.rows[i];
                  return (
                    <td key={data.years[i]} className="coverage-cell" style={{ background: shade(1 - share) }} title={`${metric.label}, ${data.years[i]}: on ${reported} of ${data.rows[i]} rows`}>
                      {percent(share)}
                    </td>
                  );
                })}
                <td className="coverage-cell total" style={{ background: shade(1 - metric.share) }} title={`${metric.label}, all years: on ${sum(metric.reported)} of ${allRows} rows`}>
                  {percent(metric.share)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="note">
        Each cell is the share of that year's rows on which the metric is filled in. The stronger the colour, the more rows leave it blank. A blank is
        left out of every median and every score, so a thinly reported metric rests on fewer deals than the book's size suggests.
      </p>
    </>
  );
}
