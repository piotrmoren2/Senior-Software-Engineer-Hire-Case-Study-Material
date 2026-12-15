import { formatQuarter, formatValue } from "../format";
import { api, type Filters, type GroupSpreads, type MetricInfo, type Spread } from "./api";
import { useLoad } from "./useLoad";
import { cardClass, WhenLoaded } from "./WhenLoaded";

/** A column the deals can be grouped by: its name in the data and how it is labelled. */
export interface Grouping {
  id: string;
  label: string;
}

interface Props {
  metric: MetricInfo;
  filters: Filters;
  groupings: Grouping[];
  by: string;
  onBy: (by: string) => void;
}

/**
 * A metric group by group (sector by default) across the recent book: the deals a new deal is scored against.
 * Each group is a line on one shared scale, so groups can be compared at a glance, and a group too small
 * for a score to rest on says so.
 */
export function GroupRanges({ metric, filters, groupings, by, onBy }: Props) {
  const load = useLoad(() => api.groups(metric.id, by, filters), [metric.id, by, filters]);
  const grouping = groupings.find((candidate) => candidate.id === by)!;
  const filtered = Object.values(filters).some((value) => value !== "");

  return (
    <WhenLoaded load={load}>
      {(data, stale) => (
        <section className={cardClass(stale)}>
          <div className="card-head">
            <h2>
              {metric.label} by {grouping.label.toLowerCase()}
            </h2>
            <label className="inline-field">
              Group by
              <select value={by} onChange={(event) => onBy(event.target.value)}>
                {groupings.map((option) => (
                  <option key={option.id} value={option.id}>{option.label}</option>
                ))}
              </select>
            </label>
          </div>
          {data.book.reporting === 0 ? (
            <p>No deal in this selection reported {metric.label} in the last four quarters.</p>
          ) : (
            <Lines data={data} metric={metric} grouping={grouping} filtered={filtered} />
          )}
        </section>
      )}
    </WhenLoaded>
  );
}

function Lines({ data, metric, grouping, filtered }: { data: GroupSpreads; metric: MetricInfo; grouping: Grouping; filtered: boolean }) {
  const { book, groups, recent, min_peers: minPeers } = data;
  const format = (value: number | null) => formatValue(value, metric.unit);
  // Every line is drawn on the whole book's range, so a position means the same on each of them.
  const low = book.lowest!;
  const span = book.highest! - low || 1;
  const at = (value: number) => ((value - low) / span) * 100;
  const tooFew = groups.filter((group) => !group.enough_peers).length;

  return (
    <>
      <p className="note">
        {recent.deals} deals reported between {formatQuarter(recent.first_quarter!)} and {formatQuarter(recent.last_quarter!)}, each counted once at its
        latest figure{filtered ? ". A new deal is scored against the whole book, without these filters." : ": the deals a new deal is scored against."}
      </p>
      <div className="table-scroll tall">
        <table className="spread-table">
          <thead>
            <tr>
              <th>{grouping.label}</th>
              <th className="num">Deals reporting</th>
              <th className="spread-scale">
                <div>
                  <span>{format(book.lowest)}</span>
                  {/* Which way is which: a deal team reads "high leverage" and "high margin" in opposite ways. */}
                  <span>{metric.high ? `${metric.label}: higher means ${metric.high}` : metric.label}</span>
                  <span>{format(book.highest)}</span>
                </div>
              </th>
              <th className="num">Lowest</th>
              <th className="num">Median</th>
              <th className="num">Highest</th>
            </tr>
          </thead>
          <tbody>
            <Line spread={book} whole at={at} bookMedian={book.median!} format={format} minPeers={minPeers} />
            {groups.map((group) => (
              <Line key={group.name} spread={group} at={at} bookMedian={book.median!} format={format} minPeers={minPeers} />
            ))}
          </tbody>
        </table>
      </div>
      <div className="legend">
        <span><i className="spread-key box" /> Middle half of the group</span>
        <span><i className="spread-key median" /> Its median</span>
        <span><i className="spread-key range" /> Lowest to highest</span>
        <span><i className="spread-key book" /> Whole book median</span>
      </div>
      <p className="note">
        {grouping.id === "sector"
          ? `Scoring compares a deal with its own sector first. Where fewer than ${minPeers} sector peers report the metric, it uses the whole book instead: ${
              tooFew === 0 ? "no sector here is that small." : `that is ${tooFew} of the ${groups.length} sectors here.`
            }`
          : `Scoring compares a deal with its sector, not its ${grouping.label.toLowerCase()}. This grouping is for reading the book: a group marked "fewer than ${minPeers}" is too small to say much about.`}
      </p>
    </>
  );
}

interface LineProps {
  spread: Spread;
  /** The line for every group together. */
  whole?: boolean;
  /** Where a value sits on the shared scale, in percent. */
  at: (value: number) => number;
  bookMedian: number;
  format: (value: number | null) => string;
  minPeers: number;
}

function Line({ spread, whole, at, bookMedian, format, minPeers }: LineProps) {
  const hint = whole ? "" : spread.deals === 0 ? "no recent deals" : spread.reporting === 0 ? "none report it" : spread.enough_peers ? "" : `fewer than ${minPeers} report it`;
  const drawn = spread.median !== null;
  const summary = drawn
    ? `${spread.name}: lowest ${format(spread.lowest)}, middle half ${format(spread.p25)} to ${format(spread.p75)}, median ${format(spread.median)}, highest ${format(spread.highest)}`
    : `${spread.name}: ${hint}`;

  return (
    <tr className={whole ? "whole" : spread.enough_peers ? undefined : "thin"}>
      <th scope="row">
        {spread.name}
        {hint && <span className="hint">{hint}</span>}
      </th>
      <td className="num">
        {spread.reporting} of {spread.deals}
      </td>
      <td>
        <div className="spread-track" title={summary}>
          <i className="spread-book" style={{ left: `${at(bookMedian)}%` }} />
          {drawn && (
            <>
              <i className="spread-range" style={{ left: `${at(spread.lowest!)}%`, width: `${at(spread.highest!) - at(spread.lowest!)}%` }} />
              <i className="spread-box" style={{ left: `${at(spread.p25!)}%`, width: `${at(spread.p75!) - at(spread.p25!)}%` }} />
              <i className="spread-median" style={{ left: `${at(spread.median!)}%` }} />
            </>
          )}
        </div>
      </td>
      <td className="num">{format(spread.lowest)}</td>
      <td className="num">
        <strong>{format(spread.median)}</strong>
      </td>
      <td className="num">{format(spread.highest)}</td>
    </tr>
  );
}
