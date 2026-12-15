"""Scoring: where a deal sits among its peers, said in a way an analyst can check.

Every score states what it was compared with: which deals, from which quarters, how many.

- Sector peers are deals in the same sector that reported in the last RECENT_QUARTERS quarters of the
  benchmark. The whole recent book (all sectors, same quarters) is shown beside them as a second reference.
- Each peer counts once, at its most recent reported value for each metric.
- A deal is never its own peer.
- A reading ("more risk", "less return", ...) appears only when the deal is above or below a set share of a
  group in which enough peers report that metric. Sector peers are used when there are enough of them;
  otherwise the whole recent book is, and the score says so. Both thresholds are ScoringRules, which the
  analyst can change on the score screen.
"""
import calendar
from typing import Literal

import pandas as pd
from pydantic import BaseModel, Field, computed_field

from bench_service.domain.schema import MEASURES, METRICS, Difference, Measure

RECENT_QUARTERS = 4


class ScoringRules(BaseModel):
    """When a position among peers earns a reading. The defaults are a starting point, not a house view."""

    min_peers: int = Field(10, ge=3, le=200, description="A reading needs at least this many peers reporting the metric")
    extreme_percent: int = Field(90, ge=50, le=100, description="A reading needs the deal above or below this share of them")


class PeerGroup(BaseModel):
    deals: int
    first_quarter: str | None
    last_quarter: str | None


class Position(BaseModel):
    """Where a value sits in a group: how many peers report the metric, and how many are lower or higher."""

    peers: int
    below: int
    above: int

    @computed_field
    @property
    def percent_below(self) -> int:
        return round(100 * self.below / self.peers) if self.peers else 0


class MetricScore(BaseModel):
    metric: str
    label: str
    value: str                      # formatted with its unit, "-" when not reported
    median: str                     # of the sector peers
    lowest: str
    highest: str
    in_sector: Position | None      # None when the deal has no value for this metric
    in_book: Position | None
    reading: str                    # "" when the deal is not at either end, or there are too few peers to say
    tone: Literal["good", "bad", "neutral", ""]
    basis: Literal["sector", "book", ""]   # which group the reading rests on


class DealScore(BaseModel):
    deal_id: str
    company: str
    sector: str
    sector_peers: PeerGroup
    book: PeerGroup
    few_sector_peers: bool          # too few sector peers for any reading to rest on them
    scores: list[MetricScore]
    in_benchmark: bool = False                      # this deal and quarter are already stored
    differs_from_stored: list[Difference] = []      # and where the stored figures are not these


def peer_group(benchmark: pd.DataFrame, sector: str | None = None, exclude_deal_id=None) -> tuple[PeerGroup, pd.DataFrame]:
    """Deals that reported in the recent quarters, and their values: one row per peer, one column per metric.

    ``sector=None`` means every sector.
    """
    if benchmark.empty:
        return PeerGroup(deals=0, first_quarter=None, last_quarter=None), pd.DataFrame(columns=METRICS)
    last = benchmark["quarter"].max()
    first = _quarters_before(last, RECENT_QUARTERS - 1)
    recent = benchmark[benchmark["quarter"] >= first]
    if sector is not None:
        recent = recent[recent["sector"] == sector]
    if exclude_deal_id is not None:
        recent = recent[recent["deal_id"] != exclude_deal_id]
    # last() takes each deal's latest value that is not blank, metric by metric
    values = recent.sort_values("quarter").groupby("deal_id")[METRICS].last()
    return PeerGroup(deals=len(values), first_quarter=first, last_quarter=last), values


def score_deal(row, benchmark: pd.DataFrame, rules: ScoringRules) -> DealScore:
    deal_id = None if pd.isna(row.get("deal_id")) else row["deal_id"]
    sector_peers, sector_values = peer_group(benchmark, row["sector"], deal_id)
    book, book_values = peer_group(benchmark, None, deal_id)
    scores = [_score_metric(metric, measure, row.get(metric), sector_values[metric].dropna(), book_values[metric].dropna(), rules)
              for metric, measure in MEASURES.items()]
    return DealScore(deal_id=deal_id or "new deal", company="" if pd.isna(row.get("company")) else row["company"],
                     sector=row["sector"], sector_peers=sector_peers, book=book,
                     few_sector_peers=sector_peers.deals < rules.min_peers, scores=scores)


def score_deals(new: pd.DataFrame, benchmark: pd.DataFrame, rules: ScoringRules | None = None) -> list[DealScore]:
    """Score every row of ``new`` against the benchmark."""
    rules = rules or ScoringRules()
    return [score_deal(row, benchmark, rules) for _, row in new.iterrows()]


def _score_metric(metric: str, measure: Measure, value, sector: pd.Series, book: pd.Series, rules: ScoringRules) -> MetricScore:
    median, lowest, highest = (measure.format(None if sector.empty else float(x))
                               for x in (sector.median(), sector.min(), sector.max()))
    common = dict(metric=metric, label=measure.label, median=median, lowest=lowest, highest=highest)
    if pd.isna(value):
        return MetricScore(**common, value="-", in_sector=None, in_book=None, reading="", tone="", basis="")
    value = float(value)
    in_sector, in_book = _position(value, sector), _position(value, book)
    reading, tone, basis = "", "", ""
    for name, position in (("sector", in_sector), ("book", in_book)):   # the first group with enough peers decides
        if position.peers >= rules.min_peers:
            reading, tone = _reading(measure, position, rules)
            basis = name if reading else ""
            break
    return MetricScore(**common, value=measure.format(value), in_sector=in_sector, in_book=in_book,
                       reading=reading, tone=tone, basis=basis)


def _position(value: float, peers: pd.Series) -> Position:
    return Position(peers=len(peers), below=int((peers < value).sum()), above=int((peers > value).sum()))


def _reading(measure: Measure, position: Position, rules: ScoringRules) -> tuple:
    opposite = {"good": "bad", "bad": "good", "neutral": "neutral"}
    share = rules.extreme_percent / 100
    if position.below / position.peers >= share:
        return ("High: " + measure.high if measure.high else "High"), measure.high_is
    if position.above / position.peers >= share:
        return ("Low: " + measure.low if measure.low else "Low"), opposite[measure.high_is]
    return "", ""


def _quarters_before(quarter_end: str, n: int) -> str:
    """The quarter-end ``n`` quarters before ``quarter_end``. Dates are ISO text, as in the file."""
    year, month = int(quarter_end[:4]), int(quarter_end[5:7]) - 3 * n
    while month <= 0:
        year, month = year - 1, month + 12
    return f"{year:04d}-{month:02d}-{calendar.monthrange(year, month)[1]:02d}"
