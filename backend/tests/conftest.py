"""Fixtures shared by the tests.

Tests that touch the database use a TEST database, never the development one. Its name must end in
"_test", and its address is put in DATABASE_URL before the application is imported, so nothing in this
process can reach another database by accident. The tests empty that database.

    pytest                      everything (needs Postgres: docker compose up -d db)
    pytest -m "not database"    only the tests that need no database
"""
import os
from pathlib import Path

import pytest

TEST_DATABASE_URL = os.environ.get("TEST_DATABASE_URL", "postgresql+psycopg://bench:bench@localhost:5432/bench_test")
if not TEST_DATABASE_URL.rsplit("/", 1)[-1].endswith("_test"):
    raise RuntimeError("TEST_DATABASE_URL must name a database ending in _test, because the tests empty it.")
os.environ["DATABASE_URL"] = TEST_DATABASE_URL

import pandas as pd
import sqlalchemy as sa
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient

from bench_service.domain import validation
from bench_service.domain.schema import Deal
from bench_service.infrastructure.database import make_engine
from bench_service.infrastructure.dependencies import get_store
from bench_service.infrastructure.store import BenchmarkStore
from bench_service.main import app

BACKEND = Path(__file__).resolve().parents[1]
DATABASE_FIXTURES = {"engine", "store", "client"}
DEAL_COLUMN_NAMES = [info.alias or name for name, info in Deal.model_fields.items()]


def pytest_collection_modifyitems(items):
    """Mark every test that uses the database, so they can be left out with: pytest -m "not database"."""
    for item in items:
        if DATABASE_FIXTURES & set(item.fixturenames):
            item.add_marker(pytest.mark.database)


def _read(path: str) -> str:
    return (BACKEND / path).read_text(encoding="utf-8-sig")


# --- the files the exercise came with ---------------------------------------------------------------

@pytest.fixture(scope="session")
def clean_text() -> str:
    """samples/new_deals_clean.csv: two well-formed new deals."""
    return _read("samples/new_deals_clean.csv")


@pytest.fixture(scope="session")
def messy_text() -> str:
    """samples/new_deals_messy.csv: four rows, each with a problem."""
    return _read("samples/new_deals_messy.csv")


@pytest.fixture(scope="session")
def clean_rows(clean_text) -> list[Deal]:
    return validation.read_csv(clean_text, Deal).rows


@pytest.fixture(scope="session")
def seed_rows() -> list[Deal]:
    """The starting book, read through the same Deal class as any upload."""
    result = validation.read_csv(_read("data/benchmark.csv"), Deal)
    assert not result.errors, "data/benchmark.csv does not pass the Deal class"
    return result.rows


@pytest.fixture(scope="session")
def book() -> pd.DataFrame:
    """The starting book as a table, read straight from the file with nothing of ours in between.

    The calculations are checked against this, so a test does not use the code under test to prepare its own answer.
    A column the Deal class has but the file does not have yet (a field added after the file was made) is
    left blank, which is what the database returns for it. So adding a field does not break every test here.
    """
    frame = pd.read_csv(BACKEND / "data" / "benchmark.csv")
    for column in DEAL_COLUMN_NAMES:
        if column not in frame:
            frame[column] = float("nan")
    return frame


# --- the database -----------------------------------------------------------------------------------

@pytest.fixture(scope="session")
def alembic_config() -> Config:
    config = Config(str(BACKEND / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND / "migrations"))
    return config


@pytest.fixture(scope="session")
def engine(alembic_config):
    """The test database, with its tables made by the real migrations."""
    _create_database_if_missing()
    command.upgrade(alembic_config, "head")
    engine = make_engine(TEST_DATABASE_URL)
    yield engine
    engine.dispose()


@pytest.fixture
def store(engine, seed_rows) -> BenchmarkStore:
    """A benchmark that holds exactly the starting book, and no history."""
    store = BenchmarkStore(engine)
    store.reset()
    store.seed(seed_rows)
    return store


@pytest.fixture
def client(store):
    """The API, called in-process, reading and writing the test benchmark."""
    app.dependency_overrides[get_store] = lambda: store
    with TestClient(app) as client:
        yield client
    app.dependency_overrides.clear()


def _create_database_if_missing() -> None:
    """Make the test database on first use. Without a reachable Postgres the database tests are skipped,
    except in CI, where a missing database must fail the run instead of quietly passing."""
    url = sa.make_url(TEST_DATABASE_URL)
    server = sa.create_engine(url.set(database="postgres"), isolation_level="AUTOCOMMIT")
    try:
        with server.connect() as conn:
            if not conn.execute(sa.text("SELECT 1 FROM pg_database WHERE datname = :name"), {"name": url.database}).scalar():
                conn.execute(sa.text(f'CREATE DATABASE "{url.database}"'))
    except sa.exc.OperationalError:
        if os.environ.get("CI"):
            raise
        pytest.skip("Postgres cannot be reached. Start it with: docker compose up -d db")
    finally:
        server.dispose()
