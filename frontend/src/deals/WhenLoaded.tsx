import type { ReactNode } from "react";
import type { Loaded } from "./useLoad";

interface Props<T> {
  load: Loaded<T>;
  /** Draws the answer. `stale` is true while a newer answer is on its way and this one is still shown. */
  children: (data: T, stale: boolean) => ReactNode;
}

/** A view of something loaded from the API: a line saying so while it loads, the error if it failed, else the view. */
export function WhenLoaded<T>({ load, children }: Props<T>) {
  if (load.error) {
    return (
      <p className="card error" role="alert">
        {load.error}
      </p>
    );
  }
  if (load.data === null) return <p className="card">Loading...</p>;
  return <>{children(load.data, load.loading)}</>;
}

/** The class of a card: "fill" stretches it to the bottom of its tab, "loading" dims it while a newer answer loads. */
export function cardClass(stale: boolean, fill = false): string {
  return `card${fill ? " fill" : ""}${stale ? " loading" : ""}`;
}
