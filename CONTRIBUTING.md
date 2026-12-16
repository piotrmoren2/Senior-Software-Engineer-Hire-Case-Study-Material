# Contributing

How a team builds on this tool: the loop every change goes through, where each kind of change belongs, two
worked examples, and how the tool is released and run. It is written for someone who joins without having met
the rest of the team, in another time zone, with nobody awake to ask.

This is Part 2, item 2 of the brief: how others are enabled to contribute, and what the build and test process is.

## The agreement in one paragraph

Every change is a small pull request against `main`. It carries its own tests, passes the same checks on the
author's machine that CI runs, and is reviewed by one other person before it merges. A merge to `main` is a
release: CI deploys it and smoke-tests the live site. Rules about deals live in one class, so a change to what a
deal is happens in one place and the tools point at everything that must follow.

## Set up, once

With Docker only, the whole product runs with one command (see the README). To work on it:

```
# the API (in backend/)
python -m venv .venv && .venv\Scripts\activate         # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt -r requirements-dev.txt -c constraints.txt
docker compose up -d db                                 # Postgres for development and for the tests
alembic upgrade head && python -m bench_service.seed
uvicorn bench_service.main:app --reload --port 5000

# the front end (in frontend/)
npm ci
npm run dev                                             # http://localhost:5173
```

Nothing else is needed: no accounts, no shared services, no secrets. The data in the repository is synthetic.

## The loop for any change

1. **Branch from `main`.** One change per branch. If the description needs the word "and", it is two branches.
2. **Write the test with the change.** A test's name is a sentence stating a rule, for example
   `test_two_rows_for_one_deal_and_quarter_with_different_figures_are_both_refused`. Someone reading only the
   test names should learn what the tool promises.
3. **Run the checks before pushing.** They are the commands CI runs, so there are no surprises:

   | In | Command | Time |
   |---|---|---|
   | `backend/` | `ruff check .` | instant |
   | `backend/` | `pytest` (or `pytest -m "not database"` with no Postgres) | 8 s (1 s) |
   | `frontend/` | `npm run lint` | instant |
   | `frontend/` | `npm test` | 1 s |
   | `frontend/` | `npm run build` (type check and build) | 2 s |
   | repo root | `docker compose up -d --build --wait`, then `sh deploy/smoke-test.sh http://localhost:8080` | 1 min |
   | `frontend/` | `npm run test:e2e`, the main flows in a browser, with the stack running | 20 s |

   The browser tests need their browser once: `npx playwright install --only-shell chromium` in `frontend/`.

4. **Open a pull request.** The template asks what changed, why, and how it was checked. Write it for a reader
   who was not in the conversation: the reviewer may read it eight hours later with nobody to ask.
5. **CI runs** the same checks on Linux, against a real Postgres, then builds the images, smoke-tests the running
   stack and clicks through it in a browser.
6. **One review.** The reviewer checks the decision, not the formatting: the linters and tests have done that.
7. **Merge.** CI deploys the images it just tested and smoke-tests the live site.

To make steps 5 to 7 binding, `main` should be protected in the repository settings: require the CI jobs and
one approving review before merging. That is a setting, not a file, so it is not in this repository.

## Where a change belongs

| The change is about | It goes in | And is pinned down by |
|---|---|---|
| What a deal is: a column, its type, allowed values, usual range, whether it is a metric and how it reads | `backend/bench_service/domain/schema.py`, the `Deal` class | `tests/test_validation.py` |
| How a file or form is read and what is refused | `domain/validation.py`, `domain/submissions.py` | `tests/test_validation.py`, `tests/test_api.py` |
| Who a deal is compared with, and when that earns a reading | `domain/scoring.py` | `tests/test_scoring.py` |
| A figure the benchmark screen shows | `domain/analytics.py` | `tests/test_analytics.py`, against the same figure worked out separately |
| How data is stored, added and undone | `infrastructure/store.py`, `infrastructure/database.py`, a migration | `tests/test_store.py`, `tests/test_migrations.py` |
| What the API offers | `bench_service/api.py`: routes only, each a few lines | `tests/test_api.py` |
| What a screen shows | `frontend/src/deals/` or `frontend/src/indexes/` | unit tests beside the logic, and a browser test in `frontend/e2e/` when it is a flow someone relies on |

Two rules keep this map true:

- **`domain` knows nothing about HTTP or the database.** Its functions take and return plain data, so they are
  tested without a server. `infrastructure` is the only place that talks to Postgres.
- **A route does no work.** It reads the request, calls the domain, and returns the answer.

## Worked example 1: a new field in the schema

The deal team wants to track interest cover. This is the whole change. I ran these steps on a copy of the code
to make sure the description is true.

1. **Add one line to the `Deal` class** (`domain/schema.py`):

   ```python
   interest_cover: Annotated[float | None, Plausible(0, 30),
                             Measure("Interest cover", "x", LEVERAGE, high="less risk", low="more risk", high_is="good")] = None
   ```

   That line says it is an optional number, usually between 0 and 30, a metric shown in turns under "Leverage
   and value", and that a high value is good for the lender.

2. **Run the tests.** They fail, and the failures say what is missing: the migration test fails, and every
   database test stops with `column "interest_cover" of relation "deals" does not exist`. The table is built
   from the class, and the database has not been told yet.

3. **Let Alembic write the migration, then read it:**

   ```
   alembic revision --autogenerate -m "add interest cover"
   ```

   It produces one line, `op.add_column('deals', sa.Column('interest_cover', sa.Float(), nullable=True))`.
   A new column must be nullable or have a default, because the rows already stored have no value for it.

4. **Run the tests again.** One is left: `test_options_list_the_metrics_group_by_group`. It lists the metrics
   the API offers, on purpose, so that the API cannot change shape unnoticed. Add the new metric to it.

5. **Update `data/schema.md`,** the column guide the analysts read.

That is all. Nothing else is edited by hand, because everything else is derived from the class:

- the upload check accepts the column, and warns about a value outside 0 to 30;
- the starting book, which has no such column, still loads (the value is blank);
- the metric appears in the benchmark screen's metric list, the typed-in form under its heading, the coverage
  grid, and every score, with its unit and "higher means less risk";
- the front end is not touched: it builds those lists from what the API tells it.

What the tools cannot decide is the judgement in step 1: the usual range and which way is good. Those are the
deal team's call, and the pull request should name who made it.

## Worked example 2: a new view of the benchmark

How the **By group** tab was added, as the pattern for a feature that crosses the whole stack.

1. **The calculation, as a plain function** (`domain/analytics.py`): `spread_by_group(deals, metric, by, min_peers)`
   takes a table and returns a small typed result. It reuses `scoring.peer_group` to pick the deals, so the
   screen shows the same deals a score is compared with, whatever the scoring rules become.
2. **Its test, against a separate working** (`tests/test_analytics.py`): the test works out each sector's
   counts and quartiles again with pandas, from the file, and compares. A test that calls the function to get
   its own expected answer proves nothing.
3. **The endpoint** (`api.py`): a few lines that read the filters, call the function and return its result. The
   result type becomes the documented response at `/docs`.
4. **The list of endpoints in `tests/test_api.py`** gets the new address, on purpose.
5. **The front end:** one function in `frontend/src/deals/api.ts` with the response's shape, one component
   that draws it, one more tab.
6. **Checked as a user would:** in the browser at the sizes people use, and with a filter that leaves no deals. The
   claim the tab exists to make (which sectors are too small to score against) has a browser test of its own.

The order matters for working apart: steps 1 to 4 can merge and deploy before the screen exists, and a second
person can build step 5 against the documented response.

## New data coming in

| What arrives | How it gets in | What protects the benchmark |
|---|---|---|
| A new deal, or a new quarter for an existing deal | The Score screen: upload, review the report, add | Every row is checked against the `Deal` class, and checked again when it comes back to be added. Each addition is recorded and can be undone |
| A whole quarter for the book | The same screen. A file of any size goes through the same checks | A deal and quarter can be stored once: the database refuses a second. Sending a file twice adds nothing |
| A correction to a stored figure | Today: undo the contribution, upload the corrected file | The upload report names the stored deal and the columns that differ, before anyone adds |
| A change to the starting book | Edit `data/benchmark.csv` in a pull request | It is loaded through the same class, and the tests read it: a row that breaks a rule fails CI |

Rules for data, whoever writes the code:

- **A problem is an error or a warning, never silent.** An error leaves the row out. A warning (a value outside
  the usual range) holds the row back until someone chooses to include it.
- **Nothing is filled in.** A blank is "not reported", in the benchmark and in every calculation.
- **Every score says what it was compared with:** which deals, from which quarters, how many.
- **The usual ranges and the readings are first guesses.** They are in the `Deal` class with a comment saying
  so. The deal team owns them, and a change to one is a one-line pull request.

## What the pipeline guarantees

`.github/workflows/ci.yml` runs on every push and pull request. Its choices, and the reason for each:

- **Tests that need a database get a real one.** What they prove (a deal and quarter stored once when twenty
  people add it at the same moment) rests on the database, not on Python. They only touch a database whose
  name ends in `_test`, and they build its tables with the real migrations, so a missing migration fails the run.
- **A missing database fails CI and skips locally.** With no Postgres on a laptop the other 64 tests still run.
  In CI the same situation is an error, so the database tests cannot be silently left out.
- **The smoke test runs twice:** against the stack built in CI, and against the live site after deploying. It
  only reads and scores, so it leaves the data alone.
- **The browser tests run against the built product,** the same images with a real API and database, not against
  a page with its answers faked. They click through what people rely on: both cases from upload to undo, the zoom,
  the export, a view opened from its link, and every tab on a phone. They add to the benchmark, so they refuse
  any address that is not this machine, and each test puts back what it added, also when it fails.
- **A flaky test shows.** Nothing is retried, and nothing waits for a fixed time. When a browser test fails, CI keeps
  its report for a week: every step, with the page as it was.
- **What is deployed is what was tested.** The deploy job receives the exact images those tests passed. It
  runs `deploy/azure/deploy.ps1`, the same script a person runs, and refuses to talk to any machine that does
  not hold the server key in `deploy/azure/known_hosts`.
- **A lint rule that is switched off says why,** in `frontend/.oxlintrc.json` or beside the exception in the code.
- **Versions are pinned.** `backend/constraints.txt` and `frontend/package-lock.json` make a laptop, CI and the
  server install the same packages.

Not in the pipeline yet: the browser tests in Firefox and Safari's engine, a dependency audit, and a registry for
the images.

## Releasing and running it

- **Release:** merge to `main`. CI builds the two images, starts them with Postgres, runs the smoke test and the
  browser tests, copies those same images to the server, restarts the stack and runs the smoke test against the live site.
- **By hand:** `deploy/azure/deploy.ps1` does what CI does. It is the same script.
- **Database changes** are Alembic migrations, applied when the new version starts. They must be additive
  (a new nullable column, a new table), so the previous version of the code still runs against the new
  tables and a release can be rolled back.
- **Roll back:** deploy the previous commit again. The data is not touched by a release.
- **Is it up?** `sh deploy/smoke-test.sh https://<the site>`. It reads and scores, and never adds anything.
- **What is it doing?** `docker compose logs -f api` on the server.
- **Bad data got in:** the History screen, Undo. To start the demo data over:
  `docker compose exec api python -m bench_service.seed --reset`.

## What a team of more than one would add next

These are missing on purpose for a one-person exercise, and I would add them in this order:

1. **Sign-in,** so that History says who added a contribution, and adding can be limited to the deal team.
2. **Branch protection** on `main` (see above) and a `CODEOWNERS` file, so that a change to the `Deal` class
   always asks for someone from the deal team.
3. **Backups** of the database, and a restore that has been tried.
4. **A staging copy** that every pull request deploys to, so a reviewer can click the change.
5. **A registry** for the images, so the server pulls a version by name and a rollback is one command.
