"""Things routes ask for instead of creating themselves, so tests can swap them."""
from functools import lru_cache
from typing import Annotated

from fastapi import Depends

from bench_service.infrastructure.config import DATABASE_URL
from bench_service.infrastructure.database import make_engine
from bench_service.infrastructure.store import BenchmarkStore


@lru_cache
def get_store() -> BenchmarkStore:
    """The one store for this process. It owns the pool of database connections."""
    return BenchmarkStore(make_engine(DATABASE_URL))


StoreDep = Annotated[BenchmarkStore, Depends(get_store)]
