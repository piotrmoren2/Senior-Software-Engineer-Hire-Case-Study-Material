"""JSON endpoints. main.py mounts this router under /api."""
from typing import Annotated, Any

from fastapi import APIRouter, Body, HTTPException, Query, UploadFile
from pydantic import BaseModel, Field

from bench_service.domain import analytics, submissions, validation
from bench_service.domain.schema import (MEASURES, BenchmarkSeries, Contribution, Deal, DealFilters, Metric, ScoringInput,
                                         Sector, SkippedRow)
from bench_service.domain.scoring import ScoringRules
from bench_service.domain.submissions import Review
from bench_service.infrastructure.dependencies import StoreDep

router = APIRouter()

RulesQuery = Annotated[ScoringRules, Query()]


class MetricInfo(BaseModel):
    id: str
    label: str
    unit: str           # "x", "pct" (stored as a decimal), "bps" or "par"
    entry_hint: str     # the unit to show beside a field where a value is typed
    group: str          # the heading this metric is listed under


class Options(BaseModel):
    """What a client needs to build its controls."""

    metrics: list[MetricInfo]
    filters: dict[str, list]    # filter name -> the values it can take
    sectors: list[str]          # the sectors a deal may have
    scoring: ScoringRules       # the default thresholds for a reading


class NewContribution(BaseModel):
    rows: list[dict[str, Any]]              # the "addable" rows of a review, sent back unchanged
    include_warnings: bool = False          # also add rows that carry a warning
    source: str | None = Field(None, max_length=200)


class ContributionResult(BaseModel):
    contribution: Contribution | None       # None: no row was new, so nothing was recorded
    skipped: list[SkippedRow] = []          # rows not added because they are already in the benchmark, and why


@router.get("/options")
def options(store: StoreDep) -> Options:
    metrics = [MetricInfo(id=column, label=m.label, unit=m.unit, entry_hint=m.entry_hint, group=m.group)
               for column, m in MEASURES.items()]
    return Options(metrics=metrics, filters=analytics.filter_options(store.load()),
                   sectors=[sector.value for sector in Sector], scoring=ScoringRules())


@router.get("/benchmark")
def benchmark(store: StoreDep, filters: Annotated[DealFilters, Query()],
              metric: Metric = Metric.leverage) -> BenchmarkSeries:
    deals = analytics.filter_deals(store.load(), filters.active())
    return analytics.quartiles_by_quarter(deals, metric.value)


@router.post("/scores/file")
def score_file(store: StoreDep, file: UploadFile, rules: RulesQuery) -> Review:
    """Check and score an uploaded CSV of deals. Rows with errors are reported and left out."""
    result = validation.read_csv(validation.decode(file.file.read()), Deal)
    return submissions.review(result, store.load(), can_add=True, rules=rules, source=file.filename)


@router.post("/scores/deal")
def score_deal(store: StoreDep, deal: Annotated[dict[str, Any], Body()], rules: RulesQuery) -> Review:
    """Check and score one typed-in deal: a sector and whichever metrics are known. It cannot be added."""
    result = validation.validate_records([deal], ScoringInput)
    return submissions.review(result, store.load(), can_add=False, rules=rules)


@router.get("/contributions")
def list_contributions(store: StoreDep) -> list[Contribution]:
    """Every recorded addition to the benchmark, newest first."""
    return store.contributions()


@router.post("/contributions")
def add_contribution(store: StoreDep, body: NewContribution) -> ContributionResult:
    """Add rows to the benchmark as one recorded contribution. Every row is checked again first.

    Safe to send twice, and safe when several people send the same deals at once: a deal and quarter
    is stored once. A row that was already there is not added and comes back in ``skipped`` with the reason.
    """
    rows = submissions.rows_to_add(body.rows, body.include_warnings)
    outcome = store.add(rows, source=body.source)
    return ContributionResult(contribution=outcome.contribution, skipped=submissions.explain_skipped(outcome.skipped))


@router.post("/contributions/{contribution_id}/undo")
def undo_contribution(store: StoreDep, contribution_id: int) -> Contribution:
    """Take one contribution's rows back out of the benchmark."""
    try:
        return store.undo(contribution_id)
    except LookupError:
        raise HTTPException(status_code=404, detail="There is no such contribution.")
