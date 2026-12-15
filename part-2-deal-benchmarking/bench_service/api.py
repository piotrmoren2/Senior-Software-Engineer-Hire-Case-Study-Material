"""JSON endpoints. main.py mounts this router under /api."""
from typing import Annotated

from fastapi import APIRouter, Query

from bench_service.domain import analytics
from bench_service.domain.schema import BenchmarkSeries, DealFilters, Metric
from bench_service.infrastructure.dependencies import StoreDep

router = APIRouter()


@router.get("/benchmark")
def benchmark(store: StoreDep, filters: Annotated[DealFilters, Query()],
              metric: Metric = Metric.leverage) -> BenchmarkSeries:
    deals = analytics.filter_deals(store.load(), filters.active())
    return analytics.quartiles_by_quarter(deals, metric.value)
