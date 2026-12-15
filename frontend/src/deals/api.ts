// The deal benchmarking API: its shapes and one function per endpoint.
// The shapes mirror the Python models in bench_service (see the API docs at /docs).

export type Unit = "x" | "pct" | "bps" | "par";

export interface MetricInfo {
  id: string;
  label: string;
  unit: Unit;
  /** The unit to show beside a field where a value is typed. */
  entry_hint: string;
  /** The heading this metric is listed under. Metrics arrive group by group. */
  group: string;
}

export interface ScoringRules {
  min_peers: number;
  extreme_percent: number;
}

export interface Options {
  metrics: MetricInfo[];
  filters: Record<string, (string | number)[]>;
  sectors: string[];
  scoring: ScoringRules;
}

export interface BenchmarkSeries {
  quarters: string[];
  n: number[];
  p25: number[];
  p50: number[];
  p75: number[];
  deals: number;
}

export interface Issue {
  line: number | null;
  column: string | null;
  value: string | number | null;
  message: string;
  level: "error" | "warning";
}

export interface Position {
  peers: number;
  below: number;
  above: number;
  percent_below: number;
}

export interface PeerGroup {
  deals: number;
  first_quarter: string | null;
  last_quarter: string | null;
}

export interface MetricScore {
  metric: string;
  label: string;
  value: string;
  median: string;
  lowest: string;
  highest: string;
  in_sector: Position | null;
  in_book: Position | null;
  reading: string;
  tone: "good" | "bad" | "neutral" | "";
  basis: "sector" | "book" | "";
}

/** One column where a submitted deal and the row already stored under the same deal and quarter disagree. */
export interface Difference {
  column: string;
  stored: string | number | null;
  submitted: string | number | null;
}

export interface DealScore {
  deal_id: string;
  company: string;
  sector: string;
  sector_peers: PeerGroup;
  book: PeerGroup;
  few_sector_peers: boolean;
  scores: MetricScore[];
  in_benchmark: boolean;
  differs_from_stored: Difference[];
}

/** A row that was not added because its deal and quarter are already in the benchmark. */
export interface SkippedRow {
  deal_id: string;
  quarter: string;
  reason: "identical" | "different";
  differences: Difference[];
}

export interface AddResult {
  /** null when no row was new, so nothing was recorded. */
  contribution: Contribution | null;
  skipped: SkippedRow[];
}

export interface Review {
  total: number;
  rejected: number;
  issues: Issue[];
  results: DealScore[];
  can_add: boolean;
  addable: Record<string, unknown>[];
  addable_with_warnings: number;
  already_in_benchmark: number;
  rules: ScoringRules;
  source: string | null;
}

export interface Contribution {
  id: number;
  created_at: string;
  source: string | null;
  rows_added: number;
  undone_at: string | null;
}

/** Call the API and return its JSON. A failed call throws an Error whose message can be shown as it is. */
async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, init);
  } catch {
    throw new Error("The benchmarking service cannot be reached. Is it running?");
  }
  if (response.ok) return response.json() as Promise<T>;
  const body = await response.json().catch(() => null);
  const detail = body?.detail;
  if (typeof detail === "string") throw new Error(detail);
  if (Array.isArray(detail)) throw new Error(detail.map((d) => `${d.loc?.slice(1).join(".")}: ${d.msg}`).join("; "));
  throw new Error(`The benchmarking service answered ${response.status}.`);
}

const json = (body: unknown): RequestInit => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const query = (values: Record<string, string | number>) => new URLSearchParams(Object.entries(values).map(([k, v]) => [k, String(v)])).toString();

export const api = {
  options: () => call<Options>("/options"),

  /** Quartiles of a metric per quarter. Filters with an empty value are not sent. */
  benchmark: (metric: string, filters: Record<string, string>) =>
    call<BenchmarkSeries>(`/benchmark?${query({ metric, ...Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== "")) })}`),

  scoreFile: (file: File, rules: ScoringRules) => {
    const form = new FormData();
    form.append("file", file);
    return call<Review>(`/scores/file?${query({ ...rules })}`, { method: "POST", body: form });
  },

  scoreDeal: (deal: Record<string, string>, rules: ScoringRules) => call<Review>(`/scores/deal?${query({ ...rules })}`, json(deal)),

  contributions: () => call<Contribution[]>("/contributions"),

  addContribution: (rows: Record<string, unknown>[], includeWarnings: boolean, source: string | null) =>
    call<AddResult>("/contributions", json({ rows, include_warnings: includeWarnings, source })),

  undo: (id: number) => call<Contribution>(`/contributions/${id}/undo`, { method: "POST" }),
};
