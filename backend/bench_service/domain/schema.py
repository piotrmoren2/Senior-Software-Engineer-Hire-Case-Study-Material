"""The benchmark's columns as the code knows them. The code's version of data/schema.md.

One class, ``Deal``, says what a row is: its columns, their types and allowed values, the usual
ranges, which columns are metrics, and how each metric reads. The metric list, the filter list,
upload checking and the score page all come from here.
"""
import calendar
import re
from dataclasses import dataclass
from datetime import date, datetime, timezone
from enum import Enum
from typing import Annotated, Any, ClassVar, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from bench_service.domain.validation import Plausible


@dataclass(frozen=True)
class Measure:
    """Put on a field to make it a metric: something the tool charts and scores.

    ``high`` and ``low`` say, from the lender's side, what it means when a deal sits well above
    or well below its peers. ``high_is`` says whether the high side is "good", "bad" or "neutral".
    """

    label: str
    unit: str           # "x" (turns), "pct" (stored as a decimal), "bps" or "par" (% of par)
    group: str          # the heading metrics of one kind are shown under
    high: str = ""
    low: str = ""
    high_is: str = "neutral"

    def format(self, value) -> str:
        if value is None:
            return "-"
        if self.unit == "x":
            return f"{value:.2f}x"
        if self.unit == "pct":
            return f"{value * 100:.1f}%"
        if self.unit == "bps":
            return f"{value:.0f} bps"
        return f"{value:.2f}"

    @property
    def entry_hint(self) -> str:
        """The unit to show beside a field where a value is typed. A percentage is typed as a decimal: 0.45 is 45%."""
        return {"x": "x", "pct": "decimal", "bps": "bps", "par": "% of par"}[self.unit]


# How a metric reads is a judgement. These are a first version: the deal team should own them.
RISK = dict(high="more risk", low="less risk", high_is="bad")
RETURN = dict(high="more return", low="less return", high_is="good")

# The headings metrics are grouped under wherever they are listed for entry.
LEVERAGE, PRICING, PERFORMANCE = "Leverage and value", "Pricing", "Performance"


def _choices(name: str, values: list) -> type[Enum]:
    return Enum(name, {v: v for v in values}, type=str)


Fund = _choices("Fund", ["Fund A", "Fund B", "Fund C", "Fund D", "Fund E"])
Sector = _choices("Sector", ["Business Services", "Consumer & Leisure", "Energy & Resources",
                             "Financials & Real Estate", "Healthcare", "Industrials", "Technology & Media",
                             "Transport & Infrastructure"])
SecurityType = _choices("SecurityType", ["Senior", "Unitranche", "Subordinated", "Mixed"])
Covenant = _choices("Covenant", ["Full", "Loose", "Cov-lite"])

# The Plausible ranges below are wide on purpose. They exist to catch unit mistakes (24.4 typed for an LTV
# of 0.244), not to judge deals. They are a first guess from the existing book: the deal team should own them.
DECIMAL = "This column is a decimal, so 45% is written 0.45."


class ScoringInput(BaseModel):
    """What scoring needs: the sector to compare within, and whichever metrics are known.

    The metrics are listed here in the order they are shown everywhere: by group, then within the group.
    """

    model_config = ConfigDict(allow_inf_nan=False)

    sector: Sector
    leverage: Annotated[float | None, Plausible(0, 15), Measure("Leverage", "x", LEVERAGE, **RISK)] = None
    ltv: Annotated[float | None, Plausible(0, 2, DECIMAL), Measure("LTV", "pct", LEVERAGE, **RISK)] = None
    ev_ebitda: Annotated[float | None, Plausible(0, 50), Measure("EV / EBITDA", "x", LEVERAGE)] = None
    margin_bps: Annotated[float | None, Plausible(0, 2000), Measure("Margin", "bps", PRICING, **RETURN)] = None
    all_in_bps: Annotated[float | None, Plausible(0, 3000), Measure("All-in rate", "bps", PRICING, **RETURN)] = None
    # "yield" is a Python keyword, so the attribute has a trailing underscore and the column keeps its name.
    yield_: Annotated[float | None, Field(alias="yield"), Plausible(0, 1, DECIMAL), Measure("Yield", "pct", PRICING, **RETURN)] = None
    oid: Annotated[float | None, Plausible(0, 1, DECIMAL), Measure("OID", "pct", PRICING, **RETURN)] = None
    mark: Annotated[float | None, Plausible(0, 120),
                    Measure("Mark", "par", PERFORMANCE, high="marked above peers", low="marked below peers", high_is="good")] = None
    gross_irr: Annotated[float | None, Plausible(-1, 1, DECIMAL), Measure("Gross IRR", "pct", PERFORMANCE, **RETURN)] = None
    gross_moc: Annotated[float | None, Plausible(0, 5), Measure("Gross MOC", "x", PERFORMANCE, **RETURN)] = None


class Deal(ScoringInput):
    """One row of the benchmark: a deal at a quarter-end.

    A blank number means "not reported", so every number is optional.
    """

    key: ClassVar[tuple[str, ...]] = ("deal_id", "quarter")

    deal_id: str
    company: str
    fund: Fund
    quarter: date
    country: str
    security_type: SecurityType
    covenant: Covenant | None = None
    risk_category: Annotated[int | None, Field(ge=1, le=5)] = None
    carrying_value_eur: Annotated[float | None, Field(ge=0)] = None
    ebitda_eur_m: float | None = None
    ev_eur_m: Annotated[float | None, Field(ge=0)] = None
    floor_bps: Annotated[float | None, Plausible(0, 500)] = None

    @field_validator("deal_id", mode="before")
    @classmethod
    def _one_spelling(cls, value):
        """Ids are matched as text, so a deal must always be written one way: n001 and N001 are the same deal."""
        return value.strip().upper() if isinstance(value, str) else value

    @field_validator("deal_id")
    @classmethod
    def _id_shape(cls, value: str) -> str:
        if not re.fullmatch(r"[A-Z]\d{3,}", value):
            raise ValueError("must be one letter followed by at least 3 digits, such as N001")
        return value

    @field_validator("quarter")
    @classmethod
    def _quarter_end(cls, value: date) -> date:
        if value.month % 3 != 0 or value.day != calendar.monthrange(value.year, value.month)[1]:
            raise ValueError("must be a quarter-end date such as 2026-09-30")
        return value


def _measures(model) -> dict:
    """Column name -> Measure, for every field that carries one, in the order the class lists them."""
    found = {}
    for name, info in model.model_fields.items():
        for meta in info.metadata:
            if isinstance(meta, Measure):
                found[info.alias or name] = meta
    return found


MEASURES = _measures(ScoringInput)
METRICS = list(MEASURES)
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


class Difference(BaseModel):
    """One column where a submitted deal and the row already stored under the same key disagree."""

    column: str
    stored: Any
    submitted: Any


class SkippedRow(BaseModel):
    """A row that was not added because its deal and quarter are already in the benchmark."""

    deal_id: str
    quarter: str
    reason: Literal["identical", "different"]   # the stored row has the same figures, or different ones
    differences: list[Difference] = []


class Contribution(BaseModel):
    """One recorded addition to the benchmark. Its rows can be taken back out as a unit."""

    id: int
    created_at: datetime
    source: str | None = None    # the uploaded file's name, as the browser reported it
    rows_added: int
    undone_at: datetime | None = None

    @field_validator("created_at", "undone_at")
    @classmethod
    def _in_utc(cls, value: datetime | None) -> datetime | None:
        """Times are shown as UTC whatever time zone the database session happens to use."""
        return value.astimezone(timezone.utc) if value is not None and value.tzinfo else value

    @property
    def undone(self) -> bool:
        return self.undone_at is not None


class BenchmarkSeries(BaseModel):
    """Quartiles of one metric per quarter. Quarters with fewer than 3 reported values are left out."""

    quarters: list[str]
    n: list[int]
    p25: list[float]
    p50: list[float]
    p75: list[float]
    deals: int
