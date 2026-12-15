# Benchmarking

Two exercises from `software-engineering-assessment.pdf`, built as one product: a React front end and a
Python API.

| Folder | What it is | Exercise |
|---|---|---|
| `frontend/` | The React app: every screen of both tools | Part 1 (HF index explorer), and the screens of Part 2 |
| `backend/` | The deal benchmarking API (FastAPI, Postgres) | Part 2 (deal benchmarking) |

The assessment pack shipped these as `part-1-hf-index-explorer` and `part-2-deal-benchmarking`. They were
renamed when the two parts came to share one front end.

## Run it

The HF index explorer needs only the front end:

```
cd frontend
npm install
npm run dev        # http://localhost:5173
```

The deal screens also need the API and its database. In a second terminal (needs Docker and Python 3.10+):

```
cd backend
python -m venv .venv
.venv\Scripts\activate          # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
docker compose up -d db
alembic upgrade head
python -m bench_service.seed
uvicorn bench_service.main:app --reload --port 5000
```

Each folder's README has the detail: `frontend/README.md` and `backend/README.md`. The original brief for
Part 2 is `backend/BRIEF.md`.
