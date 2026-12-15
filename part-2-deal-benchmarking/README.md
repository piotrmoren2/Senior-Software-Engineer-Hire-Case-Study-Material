# Deal Benchmarking: engineering exercise

A small Flask app that a deal team built for themselves. It works, people use it, and it is about to become
something the wider team depends on. You are the software engineer who inherits it.

**Read `BRIEF.md` first.** It has the context, the two cases, and what we ask you to hand back.

## What's in the box

| Path | What it is |
|---|---|
| `app.py` | The whole backend: benchmark API, scoring, "add to benchmark" |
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
python app.py                   # http://127.0.0.1:5000
```

Python 3.10+. The "Add to benchmark" button writes to `data/benchmark.csv`; keep a copy of the original if you want to reset.

## What to hand back

1. Your improved version of the code (zip or a git repo link).
2. (To talk through) how you will enable review and manage new feature development

Use whatever stack and tools you like, including AI assistants. We care about the decisions and the reasoning and software practises.
