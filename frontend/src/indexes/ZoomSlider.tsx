import { useEffect, useRef } from "react";
import { formatMonth } from "../format";
import { PLOT_INSET } from "./LinePlot";
import { MIN_ZOOM_MONTHS, windowBetween, type ZoomControl } from "./zoom";

/**
 * The months shown, as the stretch between two handles on a track. The track is the whole selected range and runs
 * exactly under the plot. A handle stops before it meets the other one.
 */
export function ZoomSlider({ zoom }: { zoom: ZoomControl }) {
  const { months, window } = zoom;
  if (months.length <= MIN_ZOOM_MONTHS) return null; // There is no shorter stretch to show.

  const end = months.length - 1;
  const first = window ? months.indexOf(window.from) : 0;
  const last = window ? months.indexOf(window.to) : end;
  const apart = MIN_ZOOM_MONTHS - 1;

  return (
    <div className="zoom-slider" role="group" aria-label="Zoom" style={{ marginLeft: PLOT_INSET.left, marginRight: PLOT_INSET.right }}>
      <div className="zoom-track">
        <i style={{ left: `${(first / end) * 100}%`, right: `${(1 - last / end) * 100}%` }} />
        <Handle label="First month shown" zoom={zoom} at={first} min={0} max={last - apart} other={months[last]} />
        <Handle label="Last month shown" zoom={zoom} at={last} min={first + apart} max={end} other={months[first]} />
      </div>
      <div className="zoom-months" style={{ gridTemplateColumns: `${first}fr minmax(max-content, ${last - first}fr) ${end - last}fr` }}>
        <div>
          <span>{formatMonth(months[first])}</span>
          {!window && <span className="zoom-hint">Drag across the chart or move a handle to zoom</span>}
          <span>{formatMonth(months[last])}</span>
        </div>
      </div>
    </div>
  );
}

interface HandleProps {
  label: string;
  zoom: ZoomControl;
  /** Positions in the range: where the handle is, and the first and last one it can be moved to. */
  at: number;
  min: number;
  max: number;
  /** The month at the other handle, which stays where it is. */
  other: string;
}

/**
 * One handle: a range input of which only the thumb can be seen and grabbed (styles.css). Being native, it works with the
 * arrow keys, by touch and in a screen reader. It covers the part of the track its handle can travel, so it is the
 * browser that stops the handle before the other one.
 */
function Handle({ label, zoom, at, min, max, other }: HandleProps) {
  const { months } = zoom;
  const input = useRef<HTMLInputElement>(null);
  const keyHeld = useRef(false);

  const windowAt = (position: string) => windowBetween(months, months[Number(position)], other);
  const percent = (count: number) => `${(count / (months.length - 1)) * 100}%`;

  const letGo = () => {
    keyHeld.current = false;
    // The input is gone when its tab was left with the handle still held (Back). Then there is nothing to settle.
    if (input.current) zoom.onChange(windowAt(input.current.value));
  };

  // React's onChange is the browser's "input" event, sent at every step of a move. Letting go of the handle is the browser's
  // "change" event, for which React has no prop.
  useEffect(() => {
    const handle = input.current!;
    const onChange = () => keyHeld.current || letGo();
    handle.addEventListener("change", onChange);
    return () => handle.removeEventListener("change", onChange);
  });

  return (
    <input
      ref={input}
      type="range"
      aria-label={label}
      aria-valuetext={formatMonth(months[at])}
      min={min}
      max={max}
      value={at}
      style={{ left: percent(min), width: `calc(${percent(max - min)} + var(--handle-width))` }}
      onChange={(event) => zoom.onMove(windowAt(event.target.value))}
      // An arrow key held down sends "change" at every step too, about 30 times a second. That handle is let go when the key comes up.
      onKeyDown={(event) => event.repeat && (keyHeld.current = true)}
      onKeyUp={() => keyHeld.current && letGo()}
      onBlur={() => keyHeld.current && letGo()}
    />
  );
}
