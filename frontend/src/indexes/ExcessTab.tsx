import { formatMonth, formatPoints } from "../format";
import { ChartCard } from "./ChartCard";
import { type ChartSeries, LinePlot } from "./LinePlot";
import { chartRows, type ViewRow } from "./view";
import type { ZoomControl } from "./zoom";

interface Props {
  /** The rows shown: the zoom has already been applied. */
  rows: ViewRow[];
  series: ChartSeries[];
  /** The first month of the selected range: what both returns compound from. */
  from: string;
  /** What the others are set against. Its style is given whether or not it is ticked: the zero line is drawn in it. */
  composite: ChartSeries;
  zoom: ZoomControl;
}

/**
 * How far each ticked index is ahead of the composite, or behind it. The composite set against itself is always 0,
 * so it gets no line of its own, ticked or not: it is the zero line.
 */
export function ExcessTab({ rows, series, from, composite, zoom }: Props) {
  const others = series.filter((line) => line.id !== composite.id);
  if (others.length === 0) {
    return <p className="card">Tick a strategy or sub-strategy to set it against {composite.name}.</p>;
  }
  return (
    <ChartCard
      title={`Excess return against ${composite.name}`}
      note={`Cumulative return minus ${composite.name}'s, in percentage points (pp), both compounded from ${formatMonth(from)}. ${composite.name} is the zero line.`}
      zoom={zoom}
    >
      {/* Zoomed or not, the axis keeps 0 in sight (no `fit`, unlike Cumulative): here the zero line is what the others are measured from. */}
      <LinePlot rows={chartRows(rows, "excess")} series={others} zoom={zoom} format={formatPoints} zeroStyle={composite.style} />
    </ChartCard>
  );
}
