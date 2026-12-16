import { formatMonth } from "../format";
import { ChartCard } from "./ChartCard";
import { type ChartSeries, LinePlot } from "./LinePlot";
import { ROLLING_MONTHS } from "./rolling";
import { chartRows, type ViewRow } from "./view";
import type { ZoomControl } from "./zoom";

interface Props {
  /** The rows shown: the zoom has already been applied. */
  rows: ViewRow[];
  series: ChartSeries[];
  /** The first month of the selected range: what drawdown is measured from. Volatility is not measured from it. */
  from: string;
  zoom: ZoomControl;
}

/** How deep each index fell, and how volatile it was at the time: drawdown above, rolling volatility below, over the same months. */
export function DrawdownTab({ rows, series, from, zoom }: Props) {
  return (
    <ChartCard
      title="Drawdown"
      note={`How far each index is below the highest point it has reached since ${formatMonth(from)}. At 0% it is at a new high.`}
      zoom={zoom}
    >
      <LinePlot rows={chartRows(rows, "drawdown")} series={series} zoom={zoom} size="half" syncId="drawdown" />
      <h2>Rolling {ROLLING_MONTHS}-month volatility</h2>
      <p className="note">How much returns varied in the {ROLLING_MONTHS} months up to and including each month, as a yearly figure.</p>
      <LinePlot
        rows={chartRows(rows, "rollingVolatility")}
        series={series}
        zoom={zoom}
        size="half"
        syncId="drawdown"
        // The first 11 months of the file, for one.
        empty={`No figures for these months: none of them has ${ROLLING_MONTHS} months of returns behind it.`}
      />
    </ChartCard>
  );
}
