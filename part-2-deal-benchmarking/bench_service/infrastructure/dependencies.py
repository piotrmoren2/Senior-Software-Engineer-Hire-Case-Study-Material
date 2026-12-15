"""Things routes ask for instead of creating themselves, so tests can swap them."""
from functools import lru_cache
from typing import Annotated

import pandas as pd
from fastapi import Depends, Request
from fastapi.concurrency import run_in_threadpool
from starlette.datastructures import UploadFile

from bench_service.infrastructure.config import BENCHMARK_PATH
from bench_service.infrastructure.store import BenchmarkStore


@lru_cache
def get_store() -> BenchmarkStore:
    """The one store for this process. It has to be shared because it owns the write lock."""
    return BenchmarkStore(BENCHMARK_PATH)


StoreDep = Annotated[BenchmarkStore, Depends(get_store)]


async def submitted_deals(request: Request) -> pd.DataFrame:
    """The deals sent with the score form: the uploaded CSV if there is one, otherwise the typed-in fields."""
    form = await request.form()
    upload = form.get("file")
    if isinstance(upload, UploadFile) and upload.filename:
        return await run_in_threadpool(pd.read_csv, upload.file)
    return pd.DataFrame([{name: value for name, value in form.items() if name != "file"}])


SubmittedDeals = Annotated[pd.DataFrame, Depends(submitted_deals)]
