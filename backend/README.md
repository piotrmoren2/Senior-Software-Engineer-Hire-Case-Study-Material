# Deal benchmarking API

The back end of Part 2: a JSON API over the fund's benchmark, which is one row per deal per quarter. It checks
uploads, scores deals against their peers, and records every addition so it can be undone. The screens are the
React app in `../frontend`.

The exercise this answers is in [BRIEF.md](BRIEF.md), unchanged. What I did about it, and why, is in the
[README at the top](../README.md#part-2-deal-benchmarking). This file is the reference for working on the API.

## What is in here

| Path | What it is |
|---|---|
| `bench_service/main.py`, `api.py` | The app and its routes. A route reads the request, calls the domain and returns the answer |
| `bench_service/domain/schema.py` | The `Deal` class: what a row is, its allowed values and usual ranges, which columns are metrics and how they read |
| `bench_service/domain/validation.py`, `submissions.py` | Reading a file or a form against that class, and deciding what may be added |
| `bench_service/domain/scoring.py` | Who a deal's peers are, where it sits among them, and when that earns a reading |
| `bench_service/domain/analytics.py` | The figures the benchmark screen shows: over time, by group, two metrics, coverage |
| `bench_service/infrastructure/` | The database: tables (`database.py`), reading and writing (`store.py`), settings (`config.py`), wiring (`dependencies.py`) |
| `bench_service/seed.py` | Loads the starting book into an empty database |
| `migrations/`, `alembic.ini` | Database migrations (Alembic) |
| `tests/` | 126 tests, one file per area |
| `data/benchmark.csv` | The starting book: 2,351 rows, 275 deals, 44 quarters. Read once into the database, never written to |
| `data/schema.md` | The column guide for the people who fill the files in |
| `samples/` | The two files of the brief's cases: a clean one and a messy one |
| `Dockerfile`, `constraints.txt` | The API as an image, and the exact package versions it installs |
| `docker-compose.yml` | Postgres only, for developing the API outside Docker |

The data is **synthetic**. It is made to look like a private-credit direct-lending book, but no row describes
a real company or loan.

## How it is put together

```
api.py            routes: translate HTTP, nothing else
   |
domain/           the rules: plain functions and classes, no HTTP, no database
   |
infrastructure/   the only code that talks to Postgres
```

- **One class is the schema.** `Deal` drives the upload check, the database table (its columns are generated
  from the class), the list of metrics, and the labels and units the screens show. A column is defined once.
- **The domain can be tested without a server.** 64 of the tests need no database at all.
- **The database guards the key.** A deal and quarter can be stored once. That is a unique constraint, so it
  holds for any number of users and server processes, whatever the code does.
- **An addition is a contribution.** Each row remembers which contribution added it. That is what History
  lists, and what Undo removes.

## The API

Documented at `/docs` when it runs. In short:

| Endpoint | What it does |
|---|---|
| `GET /api/options` | The metrics (label, unit, heading, what a high value means), the filter values, the sectors, the default thresholds |
| `GET /api/benchmark` | Quartiles of a metric per quarter, with filters |
| `GET /api/benchmark/groups` | How a metric spreads within each sector (or fund, country, ...) of the recent book |
| `GET /api/benchmark/pair` | Two metrics deal by deal, across the recent book |
| `GET /api/benchmark/coverage` | Deals and rows per year, and how many rows report each metric |
| `POST /api/scores/file` | Check and score an uploaded CSV. Rows with errors are reported and left out |
| `POST /api/scores/deal` | Check and score one typed-in deal. It cannot be added |
| `GET /api/contributions` | Every recorded addition, newest first |
| `POST /api/contributions` | Add rows as one contribution. Safe to send twice: a deal and quarter is stored once |
| `POST /api/contributions/{id}/undo` | Take one contribution's rows back out |

## Run it

```
python -m venv .venv
.venv\Scripts\activate          # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt -r requirements-dev.txt -c constraints.txt
docker compose up -d db                 # Postgres on localhost:5432 (needs Docker)
alembic upgrade head                    # create or update the tables
python -m bench_service.seed            # load data/benchmark.csv into an empty database
uvicorn bench_service.main:app --reload --port 5000    # the API, on http://127.0.0.1:5000
```

Python 3.10 or newer. For the screens, start the React app as well (`../frontend/README.md`) and open
http://localhost:5173. Or run everything in containers from the folder above: `docker compose up -d --build`.

The database address comes from the `DATABASE_URL` environment variable. Without it the API uses the
development database that `docker-compose.yml` starts. To start the data over: `python -m bench_service.seed --reset`.

## Test it

```
ruff check .                    # lint
pytest                          # 126 tests, about 8 seconds
pytest -m "not database"        # the 64 that need no Postgres, under a second
```

| File | What it pins down |
|---|---|
| `tests/test_validation.py` | Reading a file or a form: what is accepted, what is refused and why, what only earns a warning (Case 2) |
| `tests/test_scoring.py` | Who counts as a peer, and when a position earns a reading (Case 1) |
| `tests/test_analytics.py` | The benchmark screen's figures, each against the same figure worked out separately with pandas |
| `tests/test_store.py` | The database: seeding, recorded additions, undo, and twenty people adding the same deals at once |
| `tests/test_api.py` | Every endpoint, as the front end calls it |
| `tests/test_migrations.py` | The migrations build exactly the tables the code declares |

The database tests use the Postgres from `docker compose up -d db`, in a database named `bench_test` that they
create themselves and empty on every run. They refuse any database whose name does not end in `_test`, so the
development data cannot be wiped by a test. `tests/conftest.py` holds the fixtures and explains them.

`constraints.txt` pins the exact version of every package, so a laptop, CI and the server image all install
the same ones. `requirements.txt` stays short: it lists what the API needs, not which versions.

## Changing it

[CONTRIBUTING.md](../CONTRIBUTING.md) has the loop for a change and two worked examples. The short version for
the most common one, a new column: add the field to `Deal`, run `alembic revision --autogenerate`, update the
one test that lists the metrics, and update `data/schema.md`. Everything else follows from the class.
