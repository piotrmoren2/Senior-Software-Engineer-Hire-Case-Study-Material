// A minimal router: the page is chosen by the part of the address after "#", e.g. #/history?added=3.
import { useMemo, useSyncExternalStore } from "react";

export interface Route {
  path: string;
  query: URLSearchParams;
}

export function parseRoute(hash: string): Route {
  const [path, query = ""] = hash.replace(/^#/, "").split("?");
  return { path: path || "/", query: new URLSearchParams(query) };
}

function onAddressChange(listener: () => void): () => void {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
}

/** The route now. It is read from the address itself, so there is no copy to keep in step, and it is the same object until the address changes. */
export function useRoute(): Route {
  const hash = useSyncExternalStore(onAddressChange, () => window.location.hash);
  return useMemo(() => parseRoute(hash), [hash]);
}

/** Go to another address. The browser's Back button returns from it. */
export function navigate(to: string): void {
  window.location.hash = to;
}

/** Rewrite the current address. This is not a step for the Back button. */
export function replaceRoute(to: string): void {
  window.history.replaceState(null, "", `#${to}`);
  // The browser sends no event for this, as it does for navigate, so send the one that every useRoute listens for.
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}
