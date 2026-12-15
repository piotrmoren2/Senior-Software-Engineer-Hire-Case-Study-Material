// How each index is drawn. The style belongs to the index, not to its position in the current
// selection, so ticking or unticking another index never changes a line's colour.
import type { LineStyle } from "../components/LineKey";
import type { IndexInfo } from "./data";

export type SeriesStyle = LineStyle;

// Colours come in a fixed, validated order and are never cycled or generated.
const STRATEGY_COLORS = ["var(--series-1)", "var(--series-2)", "var(--series-3)", "var(--series-4)"];
const SUB_STRATEGY_DASHES = ["6 4", "2 4"];

/**
 * The composite is neutral ink. Each strategy takes the next colour. A sub-strategy keeps its
 * strategy's colour and is told apart by its dash pattern, so a family reads as a family.
 */
export function seriesStyles(indexes: IndexInfo[]): Map<string, SeriesStyle> {
  const styles = new Map<string, SeriesStyle>();
  const strategies = indexes.filter((index) => index.level === "strategy");
  if (strategies.length > STRATEGY_COLORS.length) {
    throw new Error(`${strategies.length} strategies but only ${STRATEGY_COLORS.length} colours: add colours, do not reuse them`);
  }
  for (const index of indexes) {
    if (index.level === "composite") {
      styles.set(index.id, { color: "var(--series-composite)" });
    } else if (index.level === "strategy") {
      styles.set(index.id, { color: STRATEGY_COLORS[strategies.indexOf(index)] });
    }
  }
  for (const strategy of strategies) {
    const children = indexes.filter((index) => index.parentId === strategy.id);
    if (children.length > SUB_STRATEGY_DASHES.length) {
      throw new Error(`${strategy.name} has ${children.length} sub-strategies but only ${SUB_STRATEGY_DASHES.length} dash patterns`);
    }
    children.forEach((child, position) => {
      styles.set(child.id, { color: styles.get(strategy.id)!.color, dash: SUB_STRATEGY_DASHES[position] });
    });
  }
  return styles;
}
