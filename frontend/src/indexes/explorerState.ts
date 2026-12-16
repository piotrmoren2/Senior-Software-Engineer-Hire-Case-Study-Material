// What the HF indexes screen is showing: the tab, the selected indexes, the date range, the zoom, and
// where the month-by-month view is. And how that is written in the address. Pure functions and types: no React.
import type { Dataset } from "./data";
import { monthsBetween } from "./returns";
import { type MonthWindow, windowBetween } from "./zoom";

/** The tabs, in the order they are shown. The screen opens on the first. */
export const VIEWS = [
  { id: "cumulative", label: "Cumulative" },
  { id: "monthly", label: "Monthly" },
  { id: "excess", label: "Excess return" },
  { id: "drawdown", label: "Drawdown and volatility" },
  { id: "risk", label: "Return and risk" },
  { id: "months", label: "Month by month" },
  { id: "data", label: "Data" },
] as const;
export type View = (typeof VIEWS)[number]["id"];

export interface ExplorerState {
  view: View;
  /** Ids of the ticked indexes. */
  selected: ReadonlySet<string>;
  /** The selected range: its first and last month. Returns compound from the first. */
  from: string;
  to: string;
  /** The months of the range the charts show. null: all of them. */
  zoom: MonthWindow | null;
  /** The month-by-month view: the index it is on, and the month picked in it (null: the most unusual one). */
  focusId: string;
  picked: string | null;
}

/** What the screen opens on: the composite against its four strategies, cumulative, over the whole history. */
export function defaultState(dataset: Dataset): ExplorerState {
  return {
    view: VIEWS[0].id,
    selected: new Set(dataset.indexes.filter((index) => index.level !== "sub_strategy").map((index) => index.id)),
    from: dataset.months[0],
    to: dataset.months[dataset.months.length - 1],
    zoom: null,
    focusId: dataset.indexes[0].id,
    picked: null,
  };
}

/** An empty selection has to be written out: an address that says nothing about the indexes means the default ones. */
const NO_INDEXES = "none";

/** Every part of a state as it is written in an address: its name, then its values with commas between them. */
function addressParts(dataset: Dataset, state: ExplorerState): string[] {
  // In the dataset's order, so a selection has one address, whatever was ticked first.
  const ids = dataset.indexes.map((index) => index.id).filter((id) => state.selected.has(id));
  const parts: Record<string, string[]> = {
    view: [state.view],
    indexes: ids.length > 0 ? ids : [NO_INDEXES],
    from: [state.from],
    to: [state.to],
    zoom: state.zoom ? [state.zoom.from, state.zoom.to] : [],
    focus: [state.focusId],
    month: state.picked ? [state.picked] : [],
  };
  // Not with URLSearchParams, which writes a comma as %2C: a link should be readable.
  return Object.entries(parts).map(([name, values]) => `${name}=${values.map(encodeURIComponent).join(",")}`);
}

/**
 * The address of a state: the text after "#". Parts at their default are left out, so the opening view is
 * just "/" and a link is no longer than what was changed.
 */
export function toAddress(dataset: Dataset, state: ExplorerState): string {
  const defaults = addressParts(dataset, defaultState(dataset));
  const changed = addressParts(dataset, state).filter((part) => !defaults.includes(part));
  return changed.length === 0 ? "/" : `/?${changed.join("&")}`;
}

/**
 * The state an address stands for: the inverse of toAddress. Links get cut, edited and go stale, so a part
 * that makes no sense is ignored and its default used. No link is an error.
 */
export function parseState(dataset: Dataset, query: URLSearchParams): ExplorerState {
  const defaults = defaultState(dataset);
  const valuesOf = (name: string) => query.get(name)?.split(",") ?? [];

  const named = valuesOf("indexes");
  const ids = dataset.indexes.map((index) => index.id).filter((id) => named.includes(id));
  const isSelection = ids.length > 0 || query.get("indexes") === NO_INDEXES;

  const asked = { from: query.get("from") ?? defaults.from, to: query.get("to") ?? defaults.to };
  const isRange = dataset.months.includes(asked.from) && dataset.months.includes(asked.to) && asked.from <= asked.to;
  const { from, to } = isRange ? asked : defaults;

  const [zoomFrom = "", zoomTo = ""] = valuesOf("zoom");
  return {
    view: VIEWS.find((view) => view.id === query.get("view"))?.id ?? defaults.view,
    selected: isSelection ? new Set(ids) : defaults.selected,
    from,
    to,
    zoom: windowBetween(monthsBetween(dataset.months, from, to), zoomFrom, zoomTo),
    focusId: dataset.indexes.find((index) => index.id === query.get("focus"))?.id ?? defaults.focusId,
    // It may lie outside the range: the grid passes over it, and has it back when the range takes it in again.
    picked: dataset.months.find((month) => month === query.get("month")) ?? defaults.picked,
  };
}
