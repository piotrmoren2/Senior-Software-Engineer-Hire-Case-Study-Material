"""Where the app finds its files and its database."""
import os
from pathlib import Path

# This file is <project>/bench_service/infrastructure/config.py
PROJECT_DIR = Path(__file__).resolve().parents[2]

SEED_PATH = PROJECT_DIR / "data" / "benchmark.csv"   # the starting book; the app never writes to it
TEMPLATES_DIR = PROJECT_DIR / "templates"

# The default matches docker-compose.yml and is for local development only.
DATABASE_URL = os.environ.get("DATABASE_URL", "postgresql+psycopg://bench:bench@localhost:5432/bench")
