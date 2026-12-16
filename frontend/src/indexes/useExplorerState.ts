import { useMemo } from "react";
import { navigate, parseRoute, replaceRoute, useRoute } from "../router";
import { dataset } from "./data";
import { type ExplorerState, parseState, toAddress, type View } from "./explorerState";

interface Explorer {
  state: ExplorerState;
  /** Change part of what is shown. Not a step for the Back button: ticking five boxes should not take five presses to leave. */
  change: (patch: Partial<Omit<ExplorerState, "view">>) => void;
  /** Open another tab, keeping everything else. The Back button returns from it, to the tab as it was left. */
  show: (view: View) => void;
}

/** What the address says at this moment. A change starts from here and not from what was last drawn, so two changes in one event add up. */
const latest = () => parseState(dataset, parseRoute(window.location.hash).query);

/**
 * What the screen is showing, and how to change it. It is kept in the address and nowhere else, so whatever
 * is on screen survives a reload and can be sent as a link.
 */
export function useExplorerState(): Explorer {
  const { query } = useRoute();
  const state = useMemo(() => parseState(dataset, query), [query]);
  return {
    state,
    change: (patch) => replaceRoute(toAddress(dataset, { ...latest(), ...patch })),
    show: (view) => navigate(toAddress(dataset, { ...latest(), view })),
  };
}
