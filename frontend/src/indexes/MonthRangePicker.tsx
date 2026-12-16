import { useState } from "react";
import { formatMonth } from "../format";
import { lastMonths } from "./returns";
import type { ZoomControl } from "./zoom";

interface Props {
  /** Every month that has data, oldest first ("2021-03"). Other months cannot be picked. */
  months: string[];
  from: string;
  to: string;
  onChange: (from: string, to: string) => void;
  /** The zoom within the range. It is stated here because this box is in sight on every tab. */
  zoom: ZoomControl;
}

type End = "from" | "to";

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const PRESETS = [
  { label: "1Y", months: 12 },
  { label: "3Y", months: 36 },
  { label: "5Y", months: 60 },
  { label: "All", months: Infinity },
];

/**
 * The first and last month of the range, picked from a calendar of months. The data is monthly,
 * so the calendar shows months, a year at a time, and not days.
 *
 * Clicking "From" or "To" opens the calendar for that end. After the first month is picked it moves on
 * to the last month, so a whole range takes two clicks. Picking a start after the end (or the reverse)
 * moves the other end with it.
 */
export function MonthRangePicker({ months, from, to, onChange, zoom }: Props) {
  const [editing, setEditing] = useState<End | null>(null);
  const [year, setYear] = useState(Number(from.slice(0, 4)));
  const available = new Set(months);
  const firstYear = Number(months[0].slice(0, 4));
  const lastYear = Number(months[months.length - 1].slice(0, 4));

  const open = (end: End) => {
    if (editing === end) return setEditing(null);
    setEditing(end);
    setYear(Number((end === "from" ? from : to).slice(0, 4)));
  };

  const pick = (month: string) => {
    if (editing === "from") {
      onChange(month, month > to ? month : to);
      setEditing("to");
      setYear(Number((month > to ? month : to).slice(0, 4)));
    } else {
      onChange(month < from ? month : from, month);
      setEditing(null);
    }
  };

  const field = (end: End, label: string, value: string) => (
    <div className="month-field">
      <span id={`range-${end}-label`}>{label}</span>
      <button type="button" aria-labelledby={`range-${end}-label range-${end}-value`} aria-expanded={editing === end} aria-controls="month-calendar" onClick={() => open(end)}>
        <span id={`range-${end}-value`}>{formatMonth(value)}</span>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3.5" y="5" width="17" height="15" rx="2" />
          <path d="M3.5 10h17M8 3v4M16 3v4" />
        </svg>
      </button>
    </div>
  );

  return (
    // Escape closes the calendar from wherever the focus is inside the group, so the key is caught on the group.
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <fieldset className="date-range" onKeyDown={(event) => event.key === "Escape" && setEditing(null)}>
      <legend>Date range</legend>
      {field("from", "From", from)}
      {field("to", "To", to)}

      <div className="range-presets" role="group" aria-label="Quick ranges">
        {PRESETS.map((preset) => {
          const range = lastMonths(months, preset.months);
          const active = range[0] === from && range[range.length - 1] === to;
          return (
            <button key={preset.label} type="button" className="quiet" aria-pressed={active} onClick={() => (onChange(range[0], range[range.length - 1]), setEditing(null))}>
              {preset.label}
            </button>
          );
        })}
      </div>

      {zoom.window && (
        <div className="zoom-note">
          <span>
            Zoomed to {formatMonth(zoom.window.from)} to {formatMonth(zoom.window.to)}
          </span>
          {/* The full name does not fit on the line, so it is only read out. */}
          <button type="button" className="link" aria-label="Reset zoom" onClick={() => zoom.onChange(null)}>
            Reset
          </button>
        </div>
      )}

      {editing && (
        <div id="month-calendar" className="month-calendar" role="group" aria-label={editing === "from" ? "Pick the first month" : "Pick the last month"}>
          <div className="month-calendar-head">
            <button type="button" className="quiet" aria-label="Previous year" disabled={year <= firstYear} onClick={() => setYear(year - 1)}>
              ‹
            </button>
            <strong aria-live="polite">
              {editing === "from" ? "First month" : "Last month"}: {year}
            </strong>
            <button type="button" className="quiet" aria-label="Next year" disabled={year >= lastYear} onClick={() => setYear(year + 1)}>
              ›
            </button>
          </div>
          <div className="month-grid">
            {MONTH_NAMES.map((name, i) => {
              const month = `${year}-${String(i + 1).padStart(2, "0")}`;
              const isEnd = month === from || month === to;
              const state = isEnd ? "end" : month > from && month < to ? "inside" : "";
              return (
                <button key={month} type="button" className={`month-cell ${state}`} disabled={!available.has(month)} aria-pressed={isEnd} aria-label={`${name} ${year}`} onClick={() => pick(month)}>
                  {name}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </fieldset>
  );
}
