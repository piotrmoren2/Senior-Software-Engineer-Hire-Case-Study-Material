# Walkthrough

A tour of the product in screenshots: Part 1 (HF indexes), then Part 2 (deal benchmarking), with the two
cases from the brief shown before and after. Everything here can be clicked through on the live demo:
https://hf-deal-benchmarking.polandcentral.cloudapp.azure.com

The screenshots were taken from a fresh `docker compose up`, with the data the pack shipped.

## Part 1: HF indexes

### The comparison

The screen opens on the composite and its four strategies over the whole history, as cumulative return.
The index picker on the right is also the legend, so there is one place to look for "which line is which".
Tick or untick an index, or change the date range, and every tab follows.

![Cumulative return of the composite and the four strategies](screenshots/hf-cumulative.png)

**Monthly** shows the same selection month by month. Hovering reads every index at that month.

![Monthly return](screenshots/hf-monthly.png)

Cumulative return compounds from the first month of the selected range. Moving the start month restarts it,
and the chart says which month it started from.

**Excess return** answers the question behind the comparison: who is ahead of the composite, by how much, and since
when. Each line is an index's cumulative return minus the composite's, in percentage points. The composite is the zero
line, in its own colour. Event Driven has been ahead in every month since January 2018. Macro was ahead for one year, from
February 2022 to February 2023, and is now 23.8 points behind.

![Excess return against the composite](screenshots/hf-excess.png)

### Looking closer

Drag across any chart, or move the two handles under it, to zoom. Here the cumulative chart is zoomed to 2020 and 2021.

![The cumulative chart zoomed to 2020 and 2021](screenshots/hf-zoom.png)

The zoom changes which months are shown and no figure: the note still says "Compounded from Jan 2018", and every line
enters 2020 at the level it had reached by then. Selecting 2020 as the date range is the other thing one can want, and
it does restart the compounding. The zoom is stated beside the date range on every tab, because the Data tab and the
export follow it.

### Volatility and drawdowns

**Drawdown and volatility** shows two charts over the same months. Above, how far each index is below the highest
point it has reached since the start of the range. Below, its volatility over the 12 months up to each month. Hovering
a month reads both.

![Drawdown, and rolling 12-month volatility under it](screenshots/hf-drawdown.png)

March 2020 is in both. Above, the fall. Below, the composite's volatility goes from 3.7% in February to 5.8% in April,
stays at about 5% or more for a year, and is back at 3.7% in March 2021, when March 2020 leaves the 12 months.

**Return and risk** puts the same story in numbers: total return, return a year, volatility a year, the worst
month, and the deepest drawdown with the months it ran from and to and the month the index was back at its peak.

![Return and risk table](screenshots/hf-risk.png)

### What drove an unusual month

**Month by month** shows one index as a grid, a row per year. A month at least two standard deviations from
that index's usual month is outlined. The screen opens on the most unusual one: for the composite that is
March 2020. Under the grid it shows what the indexes underneath did that month. Clicking one of them opens its
own grid, so the question can be followed from the composite to a strategy to its sub-strategies.

![Month by month for the composite, with March 2020 broken down](screenshots/hf-month-by-month.png)

The panel does not claim an attribution. The file has no weights, and the four strategies averaged -2.9% that
month while the composite returned -3.4%. It says so.

### Missing data

The file is a complete grid except for one index: Special Situations has no return for September and October
2026. The grid shows those months as "-", the year's total is printed lighter because it covers fewer than
twelve months, and a notice appears in the controls column whenever a selected index has a gap in the range.

![Special Situations with its two missing months](screenshots/hf-gap.png)

Nothing is filled in. The monthly line of that index has a gap there, and its other lines stop at August 2026.

### The export

**Export CSV** writes exactly what the **Data** tab shows: one line per index per month, for the selected
indexes and the months shown, with every measure on the screen.

![The Data tab](screenshots/hf-data.png)

The first lines of the file, and the line for a missing month ([the whole file](sample-export.csv)):

```
date,index_id,index_name,monthly_return,cumulative_return,drawdown,cumulative_excess_return,rolling_volatility_12m
2018-01-31,HF-COMP,HF Composite,-0.00184023,-0.00184023,-0.00184023,0.00000000,
2018-02-28,HF-COMP,HF Composite,0.01419823,0.01233187,0.00000000,0.00000000,
...
2026-09-30,HF-ED-SS,Special Situations,,,,,
```

Returns stay decimals, as in the source file, so they go straight into Excel formulas. A missing value is an
empty cell, not a zero.

### Sending a view to a colleague

**Copy link** puts the address of the view on the clipboard. The address holds the tab, the indexes, the range, the
zoom, and the index and month picked in the grid, so whoever opens it sees the same thing:

```
https://hf-deal-benchmarking.polandcentral.cloudapp.azure.com/#/?view=excess&indexes=HF-COMP,HF-EQ,HF-MA&zoom=2022-01,2023-12
```

A link that was cut or has gone stale still opens: a part that makes no sense is ignored, and its default used.

## Part 2: the deal benchmark

The inherited app had one chart. The screen now looks at the book from four sides, because a score such as
"high for its sector" is only worth as much as the group behind it.

**Over time:** the median and the middle half of deals, quarter by quarter. With a filter set (Healthcare here),
the whole book's median is drawn as a dashed line, so a slice is read against the book.

![Leverage over time for Healthcare against the whole book](screenshots/deals-over-time.png)

**By group:** one line per sector on a shared scale, for the deals a new deal would be scored against. A sector
with fewer than 10 deals reporting the metric is drawn in grey and says so: a deal there is scored against the
whole book instead. For leverage that is 6 of the 8 sectors.

![Leverage by sector](screenshots/deals-by-group.png)

**Two metrics:** one dot per deal. With leverage against margin it asks whether extra risk is paid for. The
sentence above the chart states a count that can be checked by counting dots.

![Leverage against margin](screenshots/deals-two-metrics.png)

**Coverage:** how much data stands behind the numbers. A blank is left out of every median and every score, so
the grid shows where the book is thinner than its size suggests. Leverage is filled in on 82% of rows.

![Coverage by year and metric](screenshots/deals-coverage.png)

## Case 1: score a clean file

`samples/new_deals_clean.csv` holds two new deals. The brief describes the first as high-leverage and tightly
priced, and the second as unremarkable.

### Before

![The original app's answer for the clean file](screenshots/before-case-1.png)

The original app calls N001's leverage HIGH at the 92nd percentile. What it does not say:

- **Which deals it was compared with.** The cohort is the rows of the same sector since a date written in the
  code (`2025-09-30`).
- **How many.** The 92nd percentile rests on 12 rows from 5 deals. One deal is counted four times and two are
  counted three times, once for every quarter they reported.
- **Whether HIGH is good or bad.** Leverage, EV / EBITDA and gross MOC all get the same red HIGH.
- **The tight pricing.** A margin of 334 bps sits at the 20th percentile and gets no flag at all.

### Now

![The same file scored now](screenshots/score-case-1-clean.png)

- **The cohort is stated,** above each deal: 6 Business Services deals, and all 64 deals in the book, that
  reported between 2025-09-30 and 2026-06-30. Each deal counts once, at its latest figure. A deal is never
  its own peer.
- **The size of each group is in every line:** "above 4 of 5" sector peers, "above 82% of 55" in the book.
- **Too few peers is said out loud.** Six sector peers is too few to call a value unusual, so readings rest
  on the whole book, and each reading names the group it rests on.
- **A reading says which way is which:** "Low: less return", from the lender's side.
- **The tight margin is caught:** 334 bps is above only 9% of the 64 deals in the book.

One thing changes that is worth being clear about: the tool no longer calls N001's leverage high. It is above 4
of the 5 sector peers that report leverage, and above 82% of the book. That is high, but not in the top tenth,
which is where the default threshold draws the line. Both thresholds are on the screen. With "80% of at least 5
peers" the reading becomes "High: more risk", resting on the sector. I would rather show the position and the
size of the group than print a confident label on five data points.

## Case 2: a messy file, then "Add to benchmark"

`samples/new_deals_messy.csv` has four rows: an IRR typed as `6.3%`, an LTV typed as `24.4`, a blank sector,
and one deal entered twice for the same quarter with two different leverage figures.

### Before

![The original app's answer for the messy file](screenshots/before-case-2.png)

The page crashes. The server's log says `could not convert string to float: '6.3%'`; the analyst is told
nothing about what to fix. Taking the file apart shows what the "Add to benchmark" button would do with
anything that does not crash the page:

| What was sent | What the original app did |
|---|---|
| The whole messy file | Internal Server Error. Nothing is reported, nothing is added |
| The two rows for N005 (one deal, one quarter, leverage 9.19 and 9.79) | Scored, and both stored. The benchmark now holds the deal twice |
| The LTV of 24.4 (with the IRR corrected so the page survives) | Shown as "percentile 100, HIGH", and stored |
| The clean file, added twice | Stored twice: four rows for two deals |

After that there is no record of what was added, when, or from which file. The benchmark file is rewritten in
place on every add. The only way back is to restore the spare copy the pack ships, which also throws away
every legitimate addition.

### Now

![The messy file scored now](screenshots/score-case-2-messy.png)

- **Every problem is reported in one pass,** by line and column, with the value and what to type instead.
- **A wrong unit is caught twice over.** `6.3%` is refused with the decimal to type. `24.4` is flagged as
  outside the usual range for an LTV. That is a warning, not an error: a row with only warnings is held back
  unless the analyst chooses to include it.
- **Two rows for one deal and quarter with different figures are both refused.** Neither can be trusted over
  the other.
- **Only the bad rows are left out.** A file with good and bad rows scores and offers the good ones.
- **Nothing from this file can be added.**

Adding the clean file records a contribution:

![The result of adding](screenshots/score-added.png)

![The History screen](screenshots/history.png)

- **A deal and quarter is stored once.** The database enforces it, so it holds when several people upload the
  same deals at the same moment. Sending a file twice adds nothing and says why: already there with the same
  figures, or with different ones, naming the columns that differ.
- **Every addition is on the History screen,** with its file name, time and row count.
- **Undo takes out exactly the rows that one contribution added,** and keeps the record that it happened.

What it would have cost: every later deal is compared against the polluted group. An LTV of 24.4 becomes the
top of the range for its sector, and a deal entered twice counts as two peers. Before, nobody would have found
out. Now the bad rows do not get in, and what does get in can be seen and taken back out.

Still missing: who added a contribution (the tool has no sign-in), and correcting a figure that is already
stored (today that is an undo and a new upload).
