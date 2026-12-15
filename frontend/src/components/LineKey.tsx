export interface LineStyle {
  /** A CSS colour (a custom property from styles.css, so light and dark mode swap in one place). */
  color: string;
  /** SVG dash pattern. Undefined draws a solid line. */
  dash?: string;
}

/** A short stroke drawn the way a series is drawn, so a name can be matched to its line. */
export function LineKey({ style }: { style: LineStyle }) {
  return (
    <svg className="line-key" width="24" height="8" viewBox="0 0 24 8" aria-hidden="true">
      <line x1="1" y1="4" x2="23" y2="4" stroke={style.color} strokeWidth="2" strokeDasharray={style.dash} strokeLinecap="round" />
    </svg>
  );
}
