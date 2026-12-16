import { useMemo } from "react";
import { LineKey } from "../components/LineKey";
import { formatMonth, formatPercent } from "../format";
import type { Dataset, IndexInfo } from "./data";
import { deviation, mostUnusualMonth, UNUSUAL_AT, underneath, usualMonth } from "./drivers";
import type { SeriesStyle } from "./seriesStyle";

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

interface Props {
  dataset: Dataset;
  /** The selected range. Months outside it are left empty. */
  months: string[];
  styles: Map<string, SeriesStyle>;
  /** The index shown, and the month picked in it (null: open on the most unusual one). The caller holds both. */
  focusId: string;
  onFocus: (id: string) => void;
  picked: string | null;
  onPick: (month: string) => void;
}

/** A cell's colour: blue for a gain, red for a loss, stronger the bigger the move is for this index. */
function shade(value: number, largest: number): string {
  const strength = Math.round(8 + 52 * Math.min(1, Math.abs(value) / largest));
  return `color-mix(in srgb, var(${value < 0 ? "--loss" : "--gain"}) ${strength}%, var(--surface))`;
}

/**
 * One index, month by month: a row per year, a column per month, each cell shaded by its return.
 * It shows how much history there is and where it is missing, and makes strong and weak months stand out.
 * Picking a month shows what moved underneath the index that month. It opens on the most unusual month.
 */
export function MonthlyGrid({ dataset, months, styles, focusId, onFocus, picked, onPick }: Props) {
  const focus = dataset.indexes.find((index) => index.id === focusId)!;
  const returns = dataset.returns.get(focusId)!;
  const usual = useMemo(() => usualMonth(returns), [returns]);
  const largest = useMemo(() => Math.max(...[...returns.values()].map((value) => Math.abs(value ?? 0))), [returns]);

  const inRange = new Set(months);
  const years = [...new Set(months.map((month) => month.slice(0, 4)))];
  const valueOf = (month: string) => returns.get(month) ?? null;
  const pickedIsShown = picked !== null && inRange.has(picked) && valueOf(picked) !== null;
  const month = pickedIsShown ? picked : mostUnusualMonth(returns, months, usual);

  /** A year's return: its months in the range that have a value, compounded. */
  const yearTotal = (year: string) => {
    const values = months.filter((m) => m.startsWith(year)).map(valueOf).filter((value): value is number => value !== null);
    return { count: values.length, value: values.length ? values.reduce((growth, value) => growth * (1 + value), 1) - 1 : null };
  };

  return (
    <section className="card">
      <div className="card-head">
        <h2>Month by month</h2>
        <label className="inline-field">
          Index
          <select value={focusId} onChange={(event) => onFocus(event.target.value)}>
            {dataset.indexes.map((index) => (
              <option key={index.id} value={index.id}>
                {index.level === "sub_strategy" ? "   " : ""}
                {index.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="table-scroll tall">
        <table className="heat-grid">
          <thead>
            <tr>
              <th scope="col">Year</th>
              {MONTH_NAMES.map((name) => (
                <th key={name} scope="col">{name}</th>
              ))}
              <th scope="col">Year</th>
            </tr>
          </thead>
          <tbody>
            {years.map((year) => {
              const total = yearTotal(year);
              return (
                <tr key={year}>
                  <th scope="row">{year}</th>
                  {MONTH_NAMES.map((name, i) => {
                    const cell = `${year}-${String(i + 1).padStart(2, "0")}`;
                    if (!inRange.has(cell)) return <td key={cell} />;
                    const value = valueOf(cell);
                    if (value === null) {
                      return (
                        <td key={cell} className="heat-missing" title={`${name} ${year}: no data`}>
                          -
                        </td>
                      );
                    }
                    const unusual = Math.abs(deviation(value, usual)) >= UNUSUAL_AT;
                    const label = `${name} ${year}: ${formatPercent(value)}${unusual ? ", an unusual month" : ""}`;
                    return (
                      <td key={cell}>
                        <button type="button" className={`heat-cell${unusual ? " unusual" : ""}`} style={{ background: shade(value, largest) }} aria-pressed={cell === month} aria-label={label} title={label} onClick={() => onPick(cell)}>
                          {(value * 100).toFixed(1)}
                        </button>
                      </td>
                    );
                  })}
                  <td className={`heat-year${total.count < 12 ? " partial" : ""}`} title={`${year}: ${total.count} month(s) compounded`}>
                    {total.value === null ? "-" : (total.value * 100).toFixed(1)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="note">
        Monthly return in %, with each year's compounded return at the end (lighter when it covers fewer than 12 months). Blue is a gain and red a
        loss; the stronger the colour, the bigger the move for this index. An outlined month is at least {UNUSUAL_AT} standard deviations from its usual
        month. "-" means no data. Pick a month to see what moved underneath.
      </p>

      {month && <MonthDrivers dataset={dataset} focus={focus} month={month} styles={styles} onFocus={onFocus} />}
    </section>
  );
}

interface DriversProps {
  dataset: Dataset;
  focus: IndexInfo;
  month: string;
  styles: Map<string, SeriesStyle>;
  onFocus: (id: string) => void;
}

/** How far a month was from the usual one, in words: "3.8 standard deviations below". */
const away = (distance: number) => `${Math.abs(distance).toFixed(1)} standard deviations ${distance < 0 ? "below" : "above"}`;

/** One month of one index, set against its usual month, and the indexes underneath it for the same month. */
function MonthDrivers({ dataset, focus, month, styles, onFocus }: DriversProps) {
  const returns = dataset.returns.get(focus.id)!;
  const value = returns.get(month)!;
  const usual = usualMonth(returns);
  const distance = deviation(value, usual);
  const { rows, areChildren } = underneath(dataset.indexes, focus);

  const items = rows.map((index) => {
    const own = dataset.returns.get(index.id)!;
    const itsValue = own.get(month) ?? null;
    return { index, value: itsValue, distance: itsValue === null ? null : deviation(itsValue, usualMonth(own)) };
  });
  const known = items.filter((item) => item.value !== null);
  const average = known.length ? known.reduce((sum, item) => sum + item.value!, 0) / known.length : null;
  const scale = Math.max(Math.abs(value), ...known.map((item) => Math.abs(item.value!)));

  return (
    <div className="drivers" aria-live="polite">
      <h3>
        {formatMonth(month)}: {focus.name} {value < 0 ? "fell" : "rose"} {formatPercent(Math.abs(value), 1)}
      </h3>
      <p>
        A usual month for it is {formatPercent(usual.mean, 1)}, give or take {formatPercent(usual.spread, 1)}. This one was {away(distance)} that
        {Math.abs(distance) >= UNUSUAL_AT ? ", which makes it unusual." : "."}
      </p>

      <h4>{areChildren ? "What moved underneath it" : "Nothing sits under a sub-strategy. Beside it that month"}</h4>
      {items.map((item) => (
        <div key={item.index.id} className="driver-row">
          <span className="keyed">
            <LineKey style={styles.get(item.index.id)!} />
            <button type="button" className="link" title={`Show ${item.index.name} month by month`} onClick={() => onFocus(item.index.id)}>
              {item.index.name}
            </button>
          </span>
          <span className="driver-bar" aria-hidden="true">
            <span className="driver-half loss">{item.value !== null && item.value < 0 && <i style={{ width: `${(Math.abs(item.value) / scale) * 100}%` }} />}</span>
            <span className="driver-half gain">{item.value !== null && item.value >= 0 && <i style={{ width: `${(item.value / scale) * 100}%` }} />}</span>
          </span>
          <strong className="num">{formatPercent(item.value, 1)}</strong>
          <span className="hint">{item.distance === null ? "no data" : `${away(item.distance)} its usual month`}</span>
        </div>
      ))}
      {areChildren && average !== null && (
        <p className="note">
          Their simple average was {formatPercent(average, 1)}; {focus.name} returned {formatPercent(value, 1)}. The file has no weights, so this
          shows what moved, not an exact attribution.
        </p>
      )}
    </div>
  );
}
