# Benchmarking

My answer to both parts of `software-engineering-assessment.pdf`, built as one product:

- **Part 1, HF Index Explorer:** a screen for comparing hedge fund strategy indexes.
- **Part 2, Deal Benchmarking:** the inherited Flask app, rebuilt to the point a team can rely on it and build on it.

**Live demo:** https://hf-deal-benchmarking.polandcentral.cloudapp.azure.com (every screen works, with the demo data loaded)

**Run it yourself** (needs only Docker):

```
docker compose up -d --build       # then open http://localhost:8080
```

## What was asked for, and where it is

| Asked for | Where |
|---|---|
| Part 1: an app you can run from the README | The command above, or the live demo |
| Part 1: local setup, calculation choices, what I built and why, what I left out, what comes next | [Part 1](#part-1-hf-index-explorer) below |
| Part 1: how gaps in the data were found and handled | [Gaps in the data](#gaps-in-the-data) |
| Part 1: screenshots or a walkthrough of the comparison, the export and the added features | [docs/WALKTHROUGH.md](docs/WALKTHROUGH.md) |
| Part 2: the improved code | This repository. `backend/` is the API, `frontend/` holds its screens |
| Part 2: the two cases, run on the original app, and what I did about them | [The two cases](#the-two-cases-before-and-after), with screenshots in the walkthrough |
| Part 2: how a team reviews, contributes and runs it | [CONTRIBUTING.md](CONTRIBUTING.md) |

The pack shipped two folders, `part-1-hf-index-explorer` and `part-2-deal-benchmarking`. They became `frontend/`
and `backend/` when both parts came to share one front end. The original brief for Part 2 is kept as
[backend/BRIEF.md](backend/BRIEF.md), and the original app is the first commit in the history.

## Part 1: HF Index Explorer

![The HF indexes screen: cumulative return of the composite and its four strategies](docs/screenshots/hf-cumulative.png)

### What it does

The brief lists four questions the analyst asks. The screen has one tab per answer, with the index picker and
the date range beside them. The picker is also the chart's legend.

| The analyst's question | What answers it |
|---|---|
| How have the strategies performed against the composite, month by month and cumulatively? | **Cumulative** and **Monthly** draw them together. **Excess return** shows how far each is ahead or behind. The screen opens on the composite and its four strategies |
| How much history is there, and is any missing? | **Month by month**: a row per year, a blank cell for a missing month. A notice appears when a selected index has a gap |
| When a month was unusually strong or weak, what drove it? | Unusual months are outlined in **Month by month**. Picking one shows what the indexes underneath did |
| How volatile has each strategy been, and how deep were its worst drawdowns? | **Drawdown and volatility** shows when. **Return and risk** gives the figures |
| "They take the numbers into Excel" | **Export CSV** writes what the **Data** tab shows |

The minimum requirements are all there: select indexes and a date range, chart monthly and cumulative return,
export the data behind the view.

Every chart can be zoomed: drag across it, or move the two handles under it. Whatever is on screen is in the
address, so **Copy link** sends a colleague exactly the same view.

### Calculation choices

- **Cumulative return** is `product(1 + monthly_return) - 1` from the first month of the selected range.
  Changing the start month restarts it, and the chart names the month it started from.
- **Zoom changes which months are shown, and no figure.** Everything is calculated over the selected range
  first, and the zoom is applied last. So a zoomed chart still compounds from the first month of the range, as
  the brief asks. The **Data** tab and the export follow the zoom, with the same figures: they are the numbers
  being looked at. The zoom is stated beside the date range on every tab, so it cannot be forgotten.
- **Excess return** is an index's cumulative return minus the composite's, in percentage points, both from the
  first month of the range. It is the plain difference and not a ratio, so it can be checked against the
  Cumulative tab: Equity Hedge made 51.77% and the composite 41.94%, so it is 9.83 points ahead.
- **Missing values are never filled in.** A blank month is a gap in the monthly line. Cumulative return cannot
  be compounded through an unknown month, so from the first missing month it is unknown too, and so are excess
  return and drawdown. The risk figures use the months up to the first missing one, and say how many that was.
  Rolling volatility is unknown while a missing month is among its 12.
- **Drawdown** is how far an index is below the highest level it has reached since the start of the range.
  The starting level counts as the first peak.
- **Return a year** is `(1 + total) ^ (12 / months) - 1`. **Volatility a year** is the sample standard deviation
  of monthly returns times the square root of 12. Both need 12 months: annualising a few months misleads.
- **Rolling volatility** is that same volatility, over the 12 months up to and including each month. It looks
  back past the start of the range, so a month's figure does not depend on the range. A bad month counts for
  twelve months and then drops out: the composite goes from 5.03% to 3.72% in March 2021, when March 2020 leaves.
- **An unusual month** is at least 2 standard deviations from that index's own average month, measured over
  its whole history, so a month does not stop being unusual when the date range moves.
- **"What moved underneath" is not an attribution.** The file has no weights. In March 2020 the four
  strategies averaged -2.9% while the composite returned -3.4%, and the screen says so.

All of these are plain functions with tests, in `frontend/src/indexes/`: `returns.ts`, `excess.ts`, `risk.ts`,
`rolling.ts`, `drivers.ts` and `zoom.ts`.

### Gaps in the data

**Found** by checking the file as a grid, before drawing anything: 13 indexes by 106 months (January 2018 to
October 2026) should be 1,378 rows. All 1,378 are there, with no duplicates. Then every blank value: there are
two, **Special Situations in September and October 2026**.

**Handled** by not hiding them:

- the monthly line breaks, and every other line stops at August 2026;
- the grid shows "-", the export has an empty cell (not a zero), and the risk table says it used 104 months, not 106;
- a notice says so whenever that index is selected over those months;
- a test asserts exactly this shape of the file, so a changed data file is noticed (`returns.test.ts`).

### Beyond the minimum: what I built and why

I spent the extra effort on the analyst's four questions. Most additions answer one of them. The zoom, the tabs
and the link make the answers easier to look into and to pass on.

| Added | Why |
|---|---|
| A default view (composite and four strategies, whole history, cumulative) | The first question is answered before anything is clicked |
| Excess return tab | The first question, answered directly: who is ahead of the composite, by how much, and since when |
| Zoom on every chart, with a reset | Looking closer at 2020 without changing what returns compound from. Selecting 2020 as the range would restart them |
| Drawdown and rolling volatility, one above the other, and a return and risk table | The fourth question. The table gives one volatility for the whole range; the chart shows when it was high, beside the falls it came with |
| Month by month grid | The second question at a glance: how much history, and where it is missing |
| Unusual months outlined, with what moved underneath | The third question. One click goes from the composite to a strategy to its sub-strategies |
| One view per tab, sized to the window | Comparing two views is a click, not a scroll |
| The whole view in the address, and Copy link | A question about a figure can come with the view it was seen in: the tab, the indexes, the range, the zoom, and the month picked in the grid |
| Date shortcuts (1Y, 3Y, 5Y, All) and a calendar of months | The data is monthly, so the picker is too |

### What I chose not to build

- **One chart with a measure switch,** as in the example dashboard. Each measure has its own tab instead, so
  each chart is as large as the window and the address says which one is open.
- **A true attribution** of the composite's return to its strategies. The file has no weights, so it would be
  made up.
- **An .xlsx export.** The CSV opens in Excel and keeps returns as decimals for formulas.
- **Risk figures for the zoomed months.** Return and risk always covers the selected range, and says so while a
  chart is zoomed. For the figures of a shorter stretch, select it as the range.
- **A choice of rolling window.** Twelve months is the usual one, and it is the same length the yearly figures need.

### What I would add next

1. Excess return month by month, with how many months each index beat the composite.
2. A button that turns the zoom into the date range, for when a stretch deserves its own calculation.
3. Rolling correlation with the composite: whether the strategies still move apart when it matters.
4. The filters of the Deal benchmark screen in the address too, as the HF indexes screen has them.
5. The browser tests in Firefox and Safari's engine as well. They run in Chromium today.

## Part 2: Deal Benchmarking

### What I inherited

An 85-line Flask file with four routes, reading and rewriting one CSV file, with no tests. It showed quartiles
of a metric over time, scored an uploaded deal against "the same sector since a date written in the code", and
appended whatever was sent to the benchmark file.

### The two cases, before and after

I ran both cases on the original app first. The screenshots of both versions are in the
[walkthrough](docs/WALKTHROUGH.md#case-1-score-a-clean-file).

**Case 1: score the clean file.** What would the analyst need in order to trust the answer?

| | The original app | Now |
|---|---|---|
| Who the deal was compared with | Not stated | Stated above each deal: 6 Business Services deals, and all 64 in the book, that reported in the last four quarters |
| How many | Not stated. "92nd percentile, HIGH" for leverage rested on 12 rows from 5 deals, three of them counted three or four times | In every line: "above 4 of 5 sector peers", "above 82% of 55 in the book". A deal counts once, and never as its own peer |
| When a group is too small | Flags regardless | Says "6 is too few to call a value unusual", and rests the readings on the whole book |
| Whether high is good or bad | A red HIGH for leverage and for gross MOC alike | "Low: less return", "High: more risk", from the lender's side |
| The tight pricing (334 bps) | Not flagged | "Low: less return": above only 9% of the book |

One result changes and I want to be plain about it: the tool no longer labels that deal's leverage as high. It
is above 82% of the book, which is high but not in the top tenth, where the default threshold sits. Both
thresholds are on the screen and re-score at once. I would rather show the position and the size of the group
than print a confident label on five data points.

**Case 2: a messy file, then "Add to benchmark".**

| | The original app | Now |
|---|---|---|
| Uploading the messy file | Internal Server Error. Nothing says what is wrong | Every problem by line and column, in one pass, with what to type instead |
| An IRR typed as `6.3%` | Crashes the page | Refused: "This column expects a decimal, so 6.3% is written 0.063" |
| An LTV typed as `24.4` | Scored as "percentile 100, HIGH" and stored | A warning. The row is held back unless someone chooses to include it |
| One deal twice in a file, with different figures | Both rows stored | Both refused: neither can be trusted over the other |
| The same file added twice | Stored twice | Stored once. The second attempt adds nothing and says why |
| Who finds out | Nobody: there is no record | The History screen lists every addition, with file name, time and row count |
| How to undo | Restore the spare copy of the file, losing every other addition too | Undo takes out exactly that contribution's rows |

What bad rows cost is that every later deal is compared against them: an LTV of 24.4 becomes the top of the
range for its sector, and a deal stored twice counts as two peers.

### What I changed, and why

| Decision | Why |
|---|---|
| **One class says what a deal is** (`Deal` in `backend/bench_service/domain/schema.py`): columns, types, allowed values, usual ranges, which columns are metrics and how each reads | The original had this knowledge spread over a list of names, a markdown file and people's heads. Now the upload check, the database table, the metric list and the screens' labels all come from one place, and adding a field is one line plus a generated migration ([worked example](CONTRIBUTING.md#worked-example-1-a-new-field-in-the-schema)) |
| **Rules apart from plumbing:** `domain/` knows nothing about HTTP or the database, `infrastructure/` is the only code that talks to Postgres, and a route only translates | The rules can be tested without a server, and two people can work on a rule and a screen without touching the same file |
| **A CSV file became a Postgres database,** with migrations | A file rewritten on every add cannot be shared by several users or server processes. The database also enforces "one row per deal and quarter" itself |
| **Every addition is a recorded contribution** | It makes an addition visible afterwards, and lets it be undone as a unit without touching anything else |
| **Errors and warnings are different things,** and only the bad rows of a file are left out | One mistyped cell should not block forty good rows. A value that is merely unusual should not be refused, and should not slip in unseen |
| **A score states its cohort,** counts deals (not rows), and gives a reading only above a threshold the analyst can see and change | This is Case 1: an answer the analyst can check |
| **Flask with HTML templates became a JSON API (FastAPI) and a React front end** | The API has typed, documented requests and answers (`/docs`), which is what lets a second team, or a script, use it. Part 1 needed a front end anyway, so both parts share one |
| **Tests, linters, CI, Docker, and a deployment script** | So a change is checked the same way on every machine, and a merge is a release ([Checks and CI](#checks-and-ci)) |

### What I left alone, on purpose

- **No sign-in.** History cannot say who added a contribution, and anyone with the address can add. It is the
  first thing a real rollout needs, and it is a decision about the company's identity provider, not about this code.
- **The readings and usual ranges are first guesses.** Whether high EV / EBITDA is good or bad, and whether an
  LTV above 2 is impossible, are the deal team's calls. They are in the `Deal` class, each marked as a first version.
- **Correcting a stored figure** is an undo and a new upload. The tool names the differing columns, but does not replace.
- **The whole benchmark is read for every request.** At 2,351 rows that is too fast to notice, and it keeps
  the calculations in one obvious place (pandas). At a hundred times the size it would move into SQL or a cache.
- **The "recent" window ends at the newest quarter in the book.** So the first upload for a new quarter moves
  it: adding the two sample deals shifts the window by one quarter and the recent book drops from 64 deals to 58.
  It is stated on screen, but the rule deserves a conversation with the deal team.
- **Performance figures of a brand-new deal are scored like any other.** A 0.0% IRR on a deal in its first
  quarter reads as "Low: less return", which is true of the number and tells the analyst nothing.

### How a team builds on it

[CONTRIBUTING.md](CONTRIBUTING.md) covers the loop for every change, where each kind of change belongs, two
worked examples (a new field in the schema, and a new view across the whole stack), how new data comes in, and
how the tool is released and run. I ran the schema example on a copy of the code to check that the steps are true.

## Checks and CI

Every check is one command, and the pipeline runs the same commands. Nothing passes in CI that a developer
cannot run first.

| Check | Where | Command |
|---|---|---|
| Backend lint (ruff) | `backend/` | `ruff check .` |
| Backend tests (pytest, 126) | `backend/` | `pytest`, or `pytest -m "not database"` for the 64 that need no Postgres |
| Front end lint (oxlint) | `frontend/` | `npm run lint` |
| Front end unit tests (vitest, 100) | `frontend/` | `npm test` |
| Types and build | `frontend/` | `npm run build` |
| The whole stack, running | repo root | `docker compose up -d --build --wait`, then `sh deploy/smoke-test.sh http://localhost:8080` |
| The main flows in a browser (Playwright, 30) | `frontend/` | `npm run test:e2e`, with the stack running. Once before: `npx playwright install --only-shell chromium` |

`.github/workflows/ci.yml` runs on every push and pull request:

```
backend  (lint, tests against Postgres) --+
                                          +--> stack (build images, start, smoke test, browser tests) --> deploy (main only)
frontend (lint, tests, types, build)    --+
```

The database tests run against a real Postgres. The browser tests click through the main flows of every screen:
both cases of the brief from upload to undo, the zoom, the export, and a view opened from its link. The smoke test
runs before and after deploying, and what is deployed is the exact images that were tested. [CONTRIBUTING.md](CONTRIBUTING.md#what-the-pipeline-guarantees)
explains each of those choices.

Deployment from CI is off until the repository is told where to deploy: a variable `DEPLOY_HOST` (the server's
host name) and a secret `DEPLOY_SSH_KEY` (the deploy key), under Settings > Secrets and variables > Actions.
Until then the deploy job is skipped and the rest of the pipeline still runs.

## The live demo and deployment

The same three containers on one small Azure machine (a B1s Linux VM, about 15 USD a month): Postgres, the API,
and a Caddy web server that serves the front end, passes `/api` to the API, and gets its own HTTPS certificate.
The API's documentation is at `/docs`. The site asks search engines not to index it.

From `deploy/azure/` (PowerShell, with the Azure CLI signed in):

```
./provision.ps1 -DnsLabel hf-deal-benchmarking -SshSource <your IP>     # once: creates the machine
./deploy.ps1 -HostName hf-deal-benchmarking.polandcentral.cloudapp.azure.com -SshKey <deploy key>   # every release
az group delete --name rg-benchmarking-demo                             # removes everything and stops the cost
```

Choices made for a demo, and what a real service would do instead:

| For the demo | For a real service |
|---|---|
| One machine runs everything, database included | A managed database with backups; the app on a container service |
| Images are built by CI (or a laptop) and copied over SSH | CI pushes the images to a registry; the server pulls |
| The API migrates and seeds its own database on start | Migrations run once as their own step before the new version starts |
| No sign-in: the address is the only gate | Sign-in, so "who added this" in History is a person |

## Run it for development

Docker runs the finished product. To work on it, the front end and the API each start with a few commands:
see [frontend/README.md](frontend/README.md#run-it) and [backend/README.md](backend/README.md#run-it). The HF
indexes screen needs only the front end; the deal screens also need the API and its Postgres.

## Where things are

| Path | What it is |
|---|---|
| `frontend/` | The React app: every screen of both parts. [frontend/README.md](frontend/README.md) |
| `frontend/src/indexes/` | Part 1: the index explorer, with its calculations as plain tested functions |
| `frontend/src/deals/` | The screens of Part 2: Deal benchmark, Score a deal, History |
| `frontend/e2e/` | The browser tests, one file per flow |
| `backend/` | The deal benchmarking API (FastAPI, Postgres). [backend/README.md](backend/README.md) |
| `backend/bench_service/domain/` | The rules: what a deal is, reading uploads, scoring, the benchmark's figures |
| `backend/bench_service/infrastructure/` | The database: tables, reading and writing, settings |
| `backend/tests/` | 126 tests, one file per area |
| `docker-compose.yml`, `backend/Dockerfile`, `frontend/Dockerfile`, `frontend/Caddyfile` | The product as three containers |
| `deploy/` | The smoke test, and the Azure scripts |
| `.github/` | The CI pipeline and the pull request template |
| `docs/` | The walkthrough, its screenshots, and a sample export |
| `CONTRIBUTING.md` | How a team works on it |

## Time and tools

**Time.** The brief suggests four hours for Part 1. It took about three and a half: the minimum requirements
(selecting indexes and a date range, the two charts, the export) in the first hour; the month calendar, drawdown
and risk, the month-by-month grid and the tabs in the second; then the zoom, excess return, rolling volatility, the
view in the address and the browser tests. Everything in this repository, both parts with the deployment, the
pipeline and this write-up, was done in about ten hours of working sessions within a day.

**AI assistance.** The pack allows any tools, including AI assistants, and that is what made those times
possible. I worked with Claude Code throughout. I set the direction and made the calls: what to change, what to
leave alone, and which of its proposals to take. It wrote the code and the tests, and drafted these documents.

The work was checked the same way whoever typed it:

- figures on the screens are tested against the same figures worked out separately;
- the tests were shown to fail when the code is broken on purpose;
- every figure in an exported file was compared with the same figure from pandas, zoomed and not;
- every job of the pipeline was run by hand first, the test jobs in Linux containers;
- the two cases were run on the original app before anything was claimed about it.

**Stack.** React 19, TypeScript, Vite, Recharts and plain CSS on the front. Python 3.13, FastAPI, pandas,
SQLAlchemy and Alembic on Postgres 17 at the back. Docker Compose, Caddy, GitHub Actions.
