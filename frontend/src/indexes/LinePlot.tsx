import { type MouseEvent as ReactMouseEvent, useEffect, useRef, useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { LineKey } from "../components/LineKey";
import { formatMonth, formatPercent } from "../format";
import { digitsNeeded, gridlines } from "../gridlines";
import type { SeriesStyle } from "./seriesStyle";
import type { ChartRow } from "./view";
import { windowBetween, type ZoomControl } from "./zoom";

export interface ChartSeries {
  id: string;
  name: string;
  style: SeriesStyle;
}

interface Props {
  /** One row per month shown: the zoom has already been applied. */
  rows: ChartRow[];
  series: ChartSeries[];
  /** Dragging across the plot zooms to the months dragged over. */
  zoom: ZoomControl;
  /** How a value is written: with its usual digits in the tooltip, and on the axis with the digits the gridline needs. */
  format?: (value: number | null, digits?: number) => string;
  /** "half": two plots share one card, one above the other. */
  size?: "full" | "half";
  /** Fit the value axis to the values shown. Without it the axis always includes 0. */
  fit?: boolean;
  /** The style of the series that 0 stands for, where there is one: the zero line is drawn in it. Without it the line has the colour of the axis. */
  zeroStyle?: SeriesStyle;
  /** Plots with the same name share their crosshair: hovering a month in one reads it in the others too. */
  syncId?: string;
  /** What to say when no month shown has a figure. An empty chart would look broken. */
  empty?: string;
}

/** Where the plot sits in its box, in pixels: the value axis is on its left ("+12.5 pp" has to fit), and on its right is room for the last month's name. */
export const PLOT_INSET = { left: 56, right: 16 };

/** A press that moves less than this many pixels is a click by an unsteady hand, not a drag. */
const MIN_DRAG = 4;

const tick = { fill: "var(--text-secondary)", fontSize: 12 };

/** Past two years of data the axis marks each January with its year. Shorter ranges show months. */
function yearTicks(rows: ChartRow[]): string[] | undefined {
  if (rows.length <= 24) return undefined;
  return rows.map((row) => row.month).filter((month) => month.endsWith("-01"));
}

/** A line per series over the months, with a crosshair that reads every series at the hovered month. */
export function LinePlot({ rows, series, zoom, format = formatPercent, size = "full", fit = false, zeroStyle, syncId, empty = "No figures for these months." }: Props) {
  const ticks = yearTicks(rows);
  const values = rows.flatMap((row) => series.map((line) => row[line.id] as number | null));
  const valueLines = gridlines(fit ? values : [0, ...values]);
  const { stretch, startDrag } = useDragToZoom(rows, zoom);
  const area = size === "half" ? "chart-area half" : "chart-area";
  if (values.every((value) => value === null)) {
    return (
      <div className={`${area} empty`}>
        <p>{empty}</p>
      </div>
    );
  }
  return (
    // The height comes from styles.css: inside a tab the plot fills the view, elsewhere .chart-area sets it.
    // Dragging is an extra for the mouse. The slider under the plots does the same for the keyboard, touch and screen readers.
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions
    <div className={area} onMouseDown={startDrag}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={rows} margin={{ top: 8, right: PLOT_INSET.right, bottom: 0, left: 0 }} syncId={syncId}>
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis
            dataKey="month"
            ticks={ticks}
            tickFormatter={ticks ? (month: string) => month.slice(0, 4) : formatMonth}
            tick={tick}
            tickLine={false}
            axisLine={{ stroke: "var(--axis)" }}
            tickMargin={6} // Keeps the first month clear of the lowest value, which is written right above it.
            minTickGap={24}
          />
          <YAxis
            ticks={valueLines}
            domain={[valueLines[0], valueLines[valueLines.length - 1]]}
            tickFormatter={(value: number) => format(value, digitsNeeded(value * 100))}
            tick={tick}
            tickLine={false}
            axisLine={false}
            width={PLOT_INSET.left}
          />
          <ReferenceLine y={0} stroke={zeroStyle?.color ?? "var(--axis)"} strokeDasharray={zeroStyle?.dash} strokeWidth={zeroStyle ? 2 : 1} />
          {stretch && <ReferenceArea x1={stretch.start} x2={stretch.end} fill="var(--accent)" fillOpacity={0.14} />}
          <Tooltip
            isAnimationActive={false}
            cursor={{ stroke: "var(--axis)", strokeWidth: 1 }}
            content={({ active, label }) => (active ? <Readout row={rows.find((row) => row.month === label)} series={series} format={format} /> : null)}
          />
          {series.map((line) => (
            <Line
              key={line.id}
              dataKey={line.id}
              name={line.name}
              type="linear"
              stroke={line.style.color}
              strokeDasharray={line.style.dash}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              dot={false}
              activeDot={{ r: 4, stroke: "var(--surface)", strokeWidth: 2 }}
              connectNulls={false}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/**
 * Zooming by dragging across a plot with the mouse: the stretch dragged over so far, and the handler that starts a drag.
 *
 * The month is worked out from where the pointer is. The chart's own mouse events name it too, but a frame late and only
 * inside the plot, so a quick drag past the edge would stop months short of it. The drag is followed on the window, because
 * the button may be let go anywhere on the page.
 */
function useDragToZoom(rows: ChartRow[], zoom: ZoomControl) {
  const [stretch, setStretch] = useState<{ start: string; end: string } | null>(null);
  /** What a drag listens to on the window. Aborting it ends the drag. */
  const listeners = useRef<AbortController>(null);
  const stop = () => {
    listeners.current?.abort();
    setStretch(null);
  };
  // A plot can go in the middle of a drag (Back, with the button still down). Letting go on another screen must not zoom.
  useEffect(() => () => listeners.current?.abort(), []);

  const startDrag = (press: ReactMouseEvent<HTMLElement>) => {
    if (press.button !== 0) return;
    press.preventDefault(); // Or the drag would select the text it passes over.

    const box = press.currentTarget.getBoundingClientRect();
    const monthAt = (x: number) => {
      const share = (x - box.left - PLOT_INSET.left) / (box.width - PLOT_INSET.left - PLOT_INSET.right);
      return rows[Math.round(Math.min(Math.max(share, 0), 1) * (rows.length - 1))].month;
    };
    const start = monthAt(press.clientX);
    const endAt = (x: number) => (Math.abs(x - press.clientX) < MIN_DRAG ? start : monthAt(x));

    const follow = (move: MouseEvent) => {
      if (move.buttons === 0) return stop(); // The button came up where the page could not see it.
      const end = endAt(move.clientX);
      setStretch((now) => (now?.end === end ? now : { start, end }));
    };
    const release = (event: MouseEvent) => {
      stop();
      const dragged = windowBetween(zoom.months, start, endAt(event.clientX));
      if (!dragged) return; // A click, or the whole range, which is what is shown already.
      // The chart would keep its crosshair where the pointer is, which is another month now. Told that the pointer has left, it shows none until the next move.
      event.target?.dispatchEvent(new MouseEvent("mouseout", { bubbles: true }));
      zoom.onChange(dragged);
    };
    listeners.current = new AbortController();
    const { signal } = listeners.current;
    window.addEventListener("mousemove", follow, { signal });
    window.addEventListener("mouseup", release, { signal });
    window.addEventListener("keydown", (event) => event.key === "Escape" && stop(), { signal });
  };

  return { stretch, startDrag };
}

/** The tooltip: the month, then every series with its value first and its name after. */
function Readout({ row, series, format }: { row?: ChartRow; series: ChartSeries[]; format: NonNullable<Props["format"]> }) {
  if (!row) return null;
  return (
    <div className="readout">
      <div className="readout-month">{formatMonth(row.month)}</div>
      {series.map((line) => (
        <div key={line.id} className="readout-row">
          <LineKey style={line.style} />
          <strong>{format(row[line.id] as number | null)}</strong>
          <span>{line.name}</span>
        </div>
      ))}
    </div>
  );
}
