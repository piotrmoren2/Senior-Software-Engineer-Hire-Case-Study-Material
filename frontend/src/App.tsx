import { BenchmarkPage } from "./deals/BenchmarkPage";
import { HistoryPage } from "./deals/HistoryPage";
import { ScorePage } from "./deals/ScorePage";
import { IndexExplorer } from "./indexes/IndexExplorer";
import { useRoute } from "./router";

const PAGES = [
  { path: "/", label: "HF indexes" },
  { path: "/benchmark", label: "Deal benchmark" },
  { path: "/score", label: "Score a deal" },
  { path: "/history", label: "History" },
];

/** One front end for both tools: the index explorer (data ships with the page) and deal benchmarking (calls the API). */
export function App() {
  const route = useRoute();
  return (
    <>
      <header className="app-header">
        <h1>Benchmarking</h1>
        <nav>
          {PAGES.map((page) => (
            <a key={page.path} href={`#${page.path}`} aria-current={route.path === page.path ? "page" : undefined}>
              {page.label}
            </a>
          ))}
        </nav>
        <span className="credit">Piotr Moren 12.2026</span>
      </header>
      <main>
        {route.path === "/benchmark" ? (
          <BenchmarkPage />
        ) : route.path === "/score" ? (
          <ScorePage />
        ) : route.path === "/history" ? (
          <HistoryPage />
        ) : (
          <IndexExplorer />
        )}
      </main>
    </>
  );
}
