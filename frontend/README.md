# Benchmarking front end

One React app for both tools:

- **HF indexes** (the Part 1 exercise): compare hedge fund strategy indexes over a date range, see monthly and
  cumulative returns, and export the numbers behind the view to CSV.
- **Deal benchmark, Score a deal, History** (the Part 2 exercise): the screens of the deal benchmarking tool.
  They call the API in `../backend`.

This is a deliberately minimal version. It covers the core of each tool and little beyond it yet.

## Run it

```
npm install
npm run dev        # http://localhost:5173
```

Needs Node 20 or newer. Other commands: `npm test` (unit tests), `npm run build` (type check and production build).

The **HF indexes** screen needs nothing else: its data file is 91 KB, so it ships with the page and every
calculation runs in the browser.

The **deal** screens need the benchmarking API running on port 5000 (see `../backend/README.md`).
In development this app passes every `/api` call on to it, so the browser only talks to one address.

## HF indexes

- **Indexes:** tick any of the 13 indexes, grouped by strategy. The screen opens on the composite and its four strategies.
- **Date range:** a first and a last month.
- **Charts:** monthly return and cumulative return, for the selected indexes and range.
- **Export CSV:** one line per index per month with the monthly and cumulative return, exactly as shown.
- **Data table:** the same rows on the page, for reading values without hovering.

### Calculation choices

- **Cumulative return** compounds from the first month of the selected range: `product(1 + monthly_return) - 1`.
  Changing the start month restarts the compounding.
- **Missing values are never filled in.** A blank monthly return is left as a gap. Cumulative return cannot be
  compounded through an unknown month, so from the first missing month onwards it is shown as unknown.

### Gaps in the data

The file is a complete grid of 13 indexes over 106 months (January 2018 to October 2026): no missing rows and no
duplicates. The only gap is **Special Situations**, which has blank returns for September and October 2026.
A test in `src/indexes/returns.test.ts` asserts exactly this, so a changed data file is noticed. When a selected
index has a gap inside the selected range, the screen says so above the charts.

## Deal screens

- **Deal benchmark:** how a metric has moved across the book, quarter by quarter (median and the middle half of
  deals), with filters.
- **Score a deal:** upload a CSV or type one deal in. The screen reports every problem by line and column, scores
  the valid deals against their peers, and lets the valid rows be added to the benchmark. The two thresholds for
  calling a value high or low are set on this screen, and changing one re-scores at once.
- **History:** every addition to the benchmark, each with an undo.

All checking, scoring and storage happen in the API. These screens only show what it returns.

## Where things are

| Path | What it is |
|---|---|
| `src/App.tsx`, `src/router.ts` | The page frame, the navigation, and which screen the address shows |
| `src/indexes/` | The HF index explorer: data loading, calculations (pure functions), export, and its components |
| `src/deals/` | The deal screens, and `api.ts`: one function per API endpoint with the shapes it returns |
| `src/components/`, `src/format.ts`, `src/styles.css` | Shared pieces: line keys, number and date formatting, colours and layout |
| `src/indexes/returns.test.ts` | Unit tests for the calculations, the data file and the export |

## Not built yet

Zooming a chart, volatility and drawdown measures, drilling into what drove an unusual month, tests for the deal
screens, and hosting.
