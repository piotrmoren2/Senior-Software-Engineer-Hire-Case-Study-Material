"""The benchmark's columns as the code knows them: which are metrics, and which can be filtered on.

Column meanings and units are documented in data/schema.md.
"""
from enum import Enum

from pydantic import BaseModel

METRICS = ["leverage", "ltv", "ev_ebitda", "mark", "gross_irr", "gross_moc", "margin_bps", "all_in_bps", "yield", "oid"]

# Built from the list because "yield" is a Python keyword and cannot be written as a class attribute.
Metric = Enum("Metric", {m: m for m in METRICS}, type=str)


class DealFilters(BaseModel):
    """Optional filters on the benchmark. Each field is a column name."""

    fund: str | None = None
    sector: str | None = None
    country: str | None = None
    security_type: str | None = None
    covenant: str | None = None
    risk_category: int | None = None

    def active(self) -> dict:
        """The filters that were actually set, as column -> value."""
        return {column: value for column, value in self.model_dump().items() if value not in (None, "")}


FILTERS = list(DealFilters.model_fields)


class BenchmarkSeries(BaseModel):
    """Quartiles of one metric per quarter. Quarters with fewer than 3 reported values are left out."""

    quarters: list[str]
    n: list[int]
    p25: list[float]
    p50: list[float]
    p75: list[float]
    deals: int
