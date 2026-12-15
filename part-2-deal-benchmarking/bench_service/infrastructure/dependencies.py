"""Things routes ask for instead of creating themselves, so tests can swap them."""
from dataclasses import dataclass
from functools import lru_cache
from typing import Annotated

from fastapi import Depends, Request
from fastapi.concurrency import run_in_threadpool
from starlette.datastructures import UploadFile

from bench_service.domain import validation
from bench_service.domain.schema import Deal, ScoringInput
from bench_service.infrastructure.config import DATABASE_URL
from bench_service.infrastructure.database import make_engine
from bench_service.infrastructure.store import BenchmarkStore


@lru_cache
def get_store() -> BenchmarkStore:
    """The one store for this process. It owns the pool of database connections."""
    return BenchmarkStore(make_engine(DATABASE_URL))


StoreDep = Annotated[BenchmarkStore, Depends(get_store)]


@dataclass
class Submission:
    """The deals sent with the score form, already checked."""

    result: validation.ParseResult
    from_file: bool            # only an uploaded file carries what a benchmark row needs (deal id, quarter)
    source: str | None = None  # the uploaded file's name


async def submitted_deals(request: Request) -> Submission:
    """An uploaded CSV is read as full deals. Without one, the typed-in fields are read as a single scoring input."""
    form = await request.form()
    upload = form.get("file")
    if isinstance(upload, UploadFile) and upload.filename:
        text = _decode(await upload.read())
        return Submission(await run_in_threadpool(validation.read_csv, text, Deal), from_file=True, source=upload.filename)
    typed = {name: value for name, value in form.items() if name != "file"}
    return Submission(validation.validate_records([typed], ScoringInput), from_file=False)


def _decode(raw: bytes) -> str:
    """UTF-8 first; Excel on Windows often saves CSV as cp1252."""
    try:
        return raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        return raw.decode("cp1252", errors="replace")


SubmittedDeals = Annotated[Submission, Depends(submitted_deals)]
