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

The brief lists four questions an analyst asks of these indexes. The screen is built around them.

| The analyst's question | What answers it |
|---|---|
| How have the strategies performed against the composite, month by month and cumulatively? | The **Cumulative** and **Monthly** tabs. The screen opens on the composite and its four strategies |
| How much history is there, and is any missing? | The **Month by month** tab (a blank cell is a missing month) and a notice under the index picker |
| When a month was unusually strong or weak, what drove it? | Unusual months are outlined in the **Month by month** grid. Picking a month shows what moved underneath that index |
| How volatile has each strategy been, and how deep were its worst drawdowns? | The **Drawdown** and **Return and risk** tabs |

The screen shows one view at a time, as tabs, with the controls beside it. On a wide screen a view is sized to
the window, so comparing two views is one click and not a scroll. The view is part of the address
(`#/?view=drawdown`), so it survives a reload, the browser's Back button steps through views, and a view can be
linked to. The selected indexes and date range apply to every view and are kept when switching.

The controls:

- **Indexes:** tick any of the 13 indexes, grouped by strategy. The picker is also the chart legend.
- **Date range:** a first and a last month, picked from a calendar of months, with 1Y, 3Y, 5Y and All shortcuts.
- **Export CSV:** one line per index per month with the monthly return, cumulative return and drawdown, exactly as shown.
- **Data tab:** the same rows on the page, for reading values without hovering.

### Calculation choices

- **Cumulative return** compounds from the first month of the selected range: `product(1 + monthly_return) - 1`.
  Changing the start month restarts the compounding.
- **Missing values are never filled in.** A blank monthly return is left as a gap. Cumulative return cannot be
  compounded through an unknown month, so from the first missing month onwards it is shown as unknown. Drawdown
  and the risk figures follow the same rule: they use the months up to the first missing one, and the table says
  how many months that is.
- **Drawdown** is how far an index is below the highest level it has reached since the start of the range. The
  level at the start counts as the first peak, so a range that opens with a loss starts in drawdown.
- **Return a year** is `(1 + total return) ^ (12 / months) - 1`. **Volatility a year** is the sample standard
  deviation of monthly returns times the square root of 12. Both need at least 12 months, because annualising a
  few months misleads.
- **An unusual month** is one at least 2 standard deviations from the index's own average month. The average and
  the spread come from the index's whole history, not the selected range, so a month does not stop being unusual
  when the range moves.
- **"What moved underneath" is not an attribution.** The file has no weights, and a parent index only roughly
  tracks the average of the indexes below it. In March 2020 the four strategies averaged -2.9% while the composite
  returned -3.4%. So the panel shows each index underneath, its return that month and how unusual that was for
  it, and states the gap. It does not claim how much each one contributed.
- **Gains are blue and losses red** in the grid, with the stronger colour for the bigger move. Blue and red stay
  distinguishable for colour-blind readers where green and red do not, and every cell also prints its number.

### Gaps in the data

The file is a complete grid of 13 indexes over 106 months (January 2018 to October 2026): no missing rows and no
duplicates. The only gap is **Special Situations**, which has blank returns for September and October 2026.
A test in `src/indexes/returns.test.ts` asserts exactly this, so a changed data file is noticed. When a selected
index has a gap inside the selected range, the screen says so under the index picker.

## Deal screens

- **Deal benchmark:** the book from four sides, as tabs, with the metric and the filters beside them (the same
  layout as HF indexes). See below.
- **Score a deal:** upload a CSV or type one deal in. The screen reports every problem by line and column, scores
  the valid deals against their peers, and lets the valid rows be added to the benchmark. The two thresholds for
  calling a value high or low are set on this screen, and changing one re-scores at once.
- **History:** every addition to the benchmark, each with an undo.

All checking, scoring and storage happen in the API. These screens only show what it returns.

### The Deal benchmark tabs

A score says "this deal is high for its sector". That is only worth as much as the group behind it, so the
screen is built to show the group.

| Tab | The question it answers |
|---|---|
| **Over time** | How has the metric moved? The median and the middle half of deals, quarter by quarter. With a filter set, the whole book's median is drawn as a dashed line, so a slice is read against the book |
| **By group** | How do the sectors (or funds, countries, ...) differ, and is each one big enough to compare with? One line per group on a shared scale |
| **Two metrics** | Does more of one come with more of the other? One dot per deal. With leverage against margin: is the extra risk paid for? |
| **Coverage** | How much data stands behind the numbers? Deals and rows per year, and the share of rows that fill each metric in |
| **Data** | The Over time figures as a table |

Choices worth knowing:

- **By group and Two metrics use the scorer's own book.** The API builds them from the same function that picks
  a deal's peers (deals that reported in the last four quarters, each counted once at its latest figure). So the
  screen cannot drift from what a score is compared with.
- **A group too small to score against says so.** Scoring falls back from the sector to the whole book when
  fewer than 10 sector peers report a metric. In the seed data that is 6 of the 8 sectors for leverage. By group
  marks those groups in words and in grey.
- **"High" is spelled out.** The scale reads "Leverage: higher means more risk". The wording comes from the
  `Deal` class in the API, the same place the score screen takes it from.
- **Two metrics states a count, not a correlation.** "Of the 27 deals above the median for Leverage, 14 are also
  above the median for Margin" can be checked by counting dots. A coefficient cannot.
- **Coverage counts blanks because blanks are silent.** A blank is left out of every median and every score.
  Leverage is filled in on 82% of rows, so "64 recent deals" is 55 for leverage.

## Where things are

| Path | What it is |
|---|---|
| `src/App.tsx`, `src/router.ts` | The page frame, the navigation, and which screen the address shows |
| `src/indexes/` | The HF index explorer: data loading, export, and its components |
| `src/indexes/returns.ts`, `risk.ts`, `drivers.ts` | The calculations, as pure functions: returns, drawdown and risk figures, unusual months |
| `src/deals/` | The deal screens, and `api.ts`: one function per API endpoint with the shapes it returns |
| `src/components/`, `src/format.ts`, `src/styles.css` | Shared pieces: tabs, line keys, number and date formatting, colours and layout |
| `src/indexes/*.test.ts`, `src/deals/*.test.ts` | Unit tests for the calculations, the data file and the export |

## Not built yet

Zooming a chart, tests for the deal screens, and hosting.
