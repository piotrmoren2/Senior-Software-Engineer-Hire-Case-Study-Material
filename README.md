# Benchmarking

Two exercises from `software-engineering-assessment.pdf`, built as one product: a React front end and a
Python API.

| Folder | What it is | Exercise |
|---|---|---|
| `frontend/` | The React app: every screen of both tools | Part 1 (HF index explorer), and the screens of Part 2 |
| `backend/` | The deal benchmarking API (FastAPI, Postgres) | Part 2 (deal benchmarking) |

The assessment pack shipped these as `part-1-hf-index-explorer` and `part-2-deal-benchmarking`. They were
renamed when the two parts came to share one front end.

## Run it with Docker

The whole product, with the demo data loaded, in one command (needs only Docker):

```
docker compose up -d --build       # then open http://localhost:8080
```

It starts three containers: Postgres, the API, and a web server that serves the front end and passes
`/api` calls to the API. On its first start the API creates its tables and loads the starting book.
`docker compose down` stops it and keeps the data; `docker compose down -v` deletes the data too.

| File | What it is |
|---|---|
| `docker-compose.yml` | The three containers and how they are wired. The same file runs on a laptop and on the server |
| `backend/Dockerfile` | The API image: code, migrations and the starting book. Installs the exact versions in `backend/constraints.txt` |
| `frontend/Dockerfile` | Builds the front end, then puts it in a Caddy web server image |
| `frontend/Caddyfile` | The web server's rules: static files, `/api` to the API, upload size limit, HTTPS when given a host name |
| `deploy/azure/` | Scripts that create a small Azure server (`provision.ps1`) and put a release on it (`deploy.ps1`) |

## The live demo

https://hf-deal-benchmarking.polandcentral.cloudapp.azure.com

The same three containers on one small Azure machine (a B1s Linux VM, about 15 USD a month), with the demo
data loaded. Anyone with the link can use every screen, including adding deals and undoing additions; it asks
search engines not to index it. The API's own documentation is at `/docs`.

How it got there, from `deploy/azure/` (PowerShell, with the Azure CLI signed in):

```
./provision.ps1 -DnsLabel hf-deal-benchmarking -SshSource <your IP>     # once: creates the machine
./deploy.ps1 -HostName hf-deal-benchmarking.polandcentral.cloudapp.azure.com -SshKey <deploy key>   # every release
az group delete --name rg-benchmarking-demo                             # removes everything and stops the cost
```

Choices made for a demo, and what a real service would do instead:

| For the demo | For a real service |
|---|---|
| One machine runs everything, database included | A managed database with backups; the app on a container service |
| Images are built on a laptop and copied over SSH | CI builds the images and pushes them to a registry; the server pulls |
| The API migrates and seeds its own database on start | Migrations run once as their own step before the new version starts |
| No sign-in: the link is the only gate | Sign-in, so "who added this" in History is a person |
| The web server gets its HTTPS certificate by itself (Caddy, Let's Encrypt) | The same, or the platform's own certificates |

## Run it for development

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
