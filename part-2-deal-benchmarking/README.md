# Deal Benchmarking: engineering exercise

A small Flask app that a deal team built for themselves. It works, people use it, and it is about to become
something the wider team depends on. You are the software engineer who inherits it.

**Read `BRIEF.md` first.** It has the context, the two cases, and what we ask you to hand back.

## What's in the box

| Path | What it is |
|---|---|
| `bench_service/` | The backend (FastAPI): app assembly (`main.py`), JSON API (`api.py`), pages (`pages.py`) |
| `bench_service/domain/` | What the tool knows and calculates: the `Deal` class (`schema.py`), upload checking (`validation.py`, `submissions.py`), quartiles (`analytics.py`), scoring (`scoring.py`) |
| `bench_service/infrastructure/` | Plumbing: database tables (`database.py`), data access (`store.py`), settings (`config.py`), wiring for routes (`dependencies.py`) |
| `migrations/`, `alembic.ini` | Database migrations (Alembic) |
| `docker-compose.yml` | Postgres for local development |
| `templates/` | The pages (`index.html`, `score.html`, `contributions.html`) |
| `data/benchmark.csv` | The starting benchmark, loaded into the database once: one row per deal per quarter (synthetic). The app never writes to it |
| `data/schema.md` | Column definitions and units |
| `samples/new_deals_clean.csv` | Two new deals, well formed (Case 1) |
| `samples/new_deals_messy.csv` | A realistic upload with problems (Case 2) |
| `BRIEF.md` | The exercise |

The data is **synthetic**. It is generated to look like a private-credit direct-lending book (similar ranges,
correlations and quarter-to-quarter behaviour) but no row describes a real company or loan.

## Run it

```
python -m venv .venv
.venv\Scripts\activate          # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
docker compose up -d db                 # Postgres on localhost:5432 (needs Docker)
alembic upgrade head                    # create or update the tables
python -m bench_service.seed            # load data/benchmark.csv into an empty database
uvicorn bench_service.main:app --reload --port 5000    # http://127.0.0.1:5000
```

Python 3.10+. The JSON API is documented at http://127.0.0.1:5000/docs.

The database address comes from the `DATABASE_URL` environment variable. Without it the app uses the
development database that `docker-compose.yml` starts.

"Add to benchmark" records each addition; the History page lists them and can undo one. To start over
completely: `python -m bench_service.seed --reset`.

## What to hand back

1. Your improved version of the code (zip or a git repo link).
2. (To talk through) how you will enable review and manage new feature development

Use whatever stack and tools you like, including AI assistants. We care about the decisions and the reasoning and software practises.
