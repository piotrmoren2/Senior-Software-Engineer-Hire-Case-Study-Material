"""Where the app finds its files."""
from pathlib import Path

# This file is <project>/bench_service/infrastructure/config.py
PROJECT_DIR = Path(__file__).resolve().parents[2]

BENCHMARK_PATH = PROJECT_DIR / "data" / "benchmark.csv"
TEMPLATES_DIR = PROJECT_DIR / "templates"
