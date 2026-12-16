import { useEffect, useState } from "react";

export interface Loaded<T> {
  data: T | null;
  error: string | null;
  /** True while a newer answer is on its way. The previous data stays, so the screen does not jump. */
  loading: boolean;
}

/** Run `load` now and again whenever `deps` change. Only the latest call's answer is kept. */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[]): Loaded<T> {
  const [state, setState] = useState<Loaded<T>>({ data: null, error: null, loading: true });
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    let current = true;
    // Starting a request is what this effect is for, and "loading" says that it has started.
    // oxlint-disable-next-line react/set-state-in-effect
    setState((previous) => ({ ...previous, loading: true }));
    load().then(
      (data) => current && setState({ data, error: null, loading: false }),
      (error: Error) => current && setState({ data: null, error: error.message, loading: false }),
    );
    return () => {
      current = false;
    };
    // The caller says what a reload depends on, so the list cannot be checked here (nor two lines up, where the effect starts).
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}
