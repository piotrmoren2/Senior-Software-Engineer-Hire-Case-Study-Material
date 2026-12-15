import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { LineKey } from "../components/LineKey";
import { formatMonth, formatPercent } from "../format";
import type { SeriesStyle } from "./seriesStyle";

export interface ChartSeries {
  id: string;
  name: string;
  style: SeriesStyle;
}

/** One row per month: the month, then a value for each series id (null where there is none). */
export type ChartRow = { month: string } & Record<string, number | null | string>;

interface Props {
  title: string;
  note?: string;
  rows: ChartRow[];
  series: ChartSeries[];
}

const tick = { fill: "var(--text-secondary)", fontSize: 12 };

/** Past two years of data the axis marks each January with its year. Shorter ranges show months. */
function yearTicks(rows: ChartRow[]): string[] | undefined {
  if (rows.length <= 24) return undefined;
  return rows.map((row) => row.month).filter((month) => month.endsWith("-01"));
}

/** A line per series over the months, with a crosshair that reads every series at the hovered month. */
export function ReturnChart({ title, note, rows, series }: Props) {
  const ticks = yearTicks(rows);
  return (
    <section className="card fill">
      <h2>{title}</h2>
      {note && <p className="note">{note}</p>}
      {/* The height comes from styles.css: inside a tab the chart fills the view, elsewhere .chart-area sets it. */}
      <div className="chart-area">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--grid)" />
            <XAxis
              dataKey="month"
              ticks={ticks}
              tickFormatter={ticks ? (month: string) => month.slice(0, 4) : formatMonth}
              tick={tick}
              tickLine={false}
              axisLine={{ stroke: "var(--axis)" }}
              minTickGap={24}
            />
            <YAxis tickFormatter={(value: number) => formatPercent(value, 0)} tick={tick} tickLine={false} axisLine={false} width={48} />
            <ReferenceLine y={0} stroke="var(--axis)" />
            <Tooltip
              isAnimationActive={false}
              cursor={{ stroke: "var(--axis)", strokeWidth: 1 }}
              content={({ active, label }) => (active ? <Readout row={rows.find((row) => row.month === label)} series={series} /> : null)}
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
    </section>
  );
}

/** The tooltip: the month, then every series with its value first and its name after. */
function Readout({ row, series }: { row?: ChartRow; series: ChartSeries[] }) {
  if (!row) return null;
  return (
    <div className="readout">
      <div className="readout-month">{formatMonth(row.month)}</div>
      {series.map((line) => (
        <div key={line.id} className="readout-row">
          <LineKey style={line.style} />
          <strong>{formatPercent(row[line.id] as number | null)}</strong>
          <span>{line.name}</span>
        </div>
      ))}
    </div>
  );
}
