# Deal Benchmarking: engineering exercise

A small Flask app that a deal team built for themselves. It works, people use it, and it is about to become
something the wider team depends on. You are the software engineer who inherits it.

**Read `BRIEF.md` first.** It has the context, the two cases, and what we ask you to hand back.

## What's in the box

| Path | What it is |
|---|---|
| `bench_service/` | The backend (FastAPI): app assembly (`main.py`), JSON API (`api.py`), pages (`pages.py`) |
| `bench_service/domain/` | What the tool knows and calculates: metrics and filters (`schema.py`), quartiles and scoring (`analytics.py`) |
| `bench_service/infrastructure/` | Plumbing: data access (`store.py`), file paths (`config.py`), wiring for routes (`dependencies.py`) |
| `templates/` | The two pages (`index.html`, `score.html`) |
| `data/benchmark.csv` | The benchmark: one row per deal per quarter (synthetic, ~2,500 rows, 320 deals) |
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
uvicorn bench_service.main:app --reload --port 5000    # http://127.0.0.1:5000
```

Python 3.10+. The JSON API is documented at http://127.0.0.1:5000/docs.

The "Add to benchmark" button appends to `data/benchmark.csv`. To reset it: `git restore data/benchmark.csv`.

## What to hand back

1. Your improved version of the code (zip or a git repo link).
2. (To talk through) how you will enable review and manage new feature development

Use whatever stack and tools you like, including AI assistants. We care about the decisions and the reasoning and software practises.
