import type { ReactNode } from "react";
import { ZoomSlider } from "./ZoomSlider";
import type { ZoomControl } from "./zoom";

interface Props {
  title: string;
  note?: string;
  zoom: ZoomControl;
  /** One plot, or two with a heading between them. */
  children: ReactNode;
}

/** A card of plots that share one zoom: the title, the plots, and under them the slider that sets the months shown. */
export function ChartCard({ title, note, zoom, children }: Props) {
  return (
    <section className="card fill">
      <div className="card-head chart-head">
        <h2>{title}</h2>
        {/* Hidden and not left out, so that nothing moves when it appears. */}
        <button type="button" className="quiet" style={{ visibility: zoom.window ? "visible" : "hidden" }} onClick={() => zoom.onChange(null)}>
          Reset zoom
        </button>
      </div>
      {note && <p className="note">{note}</p>}
      {children}
      <ZoomSlider zoom={zoom} />
    </section>
  );
}
