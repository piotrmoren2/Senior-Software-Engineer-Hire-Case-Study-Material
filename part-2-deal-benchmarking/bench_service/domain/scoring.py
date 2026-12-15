"""Scoring: where a deal sits among its peers, said in a way an analyst can check.

Every score states what it was compared with: which deals, from which quarters, how many.

- Sector peers are deals in the same sector that reported in the last RECENT_QUARTERS quarters of the
  benchmark. The whole recent book (all sectors, same quarters) is shown beside them as a second reference.
- Each peer counts once, at its most recent reported value for each metric.
- A deal is never its own peer.
- A reading ("more risk", "less return", ...) appears only when the deal is above or below at least
  EXTREME of a group in which at least MIN_PEERS report that metric. Sector peers are used when there
  are enough of them; otherwise the whole recent book is, and the reading says so.
"""
import calendar
from dataclasses import dataclass, field

import pandas as pd

from bench_service.domain.schema import MEASURES, METRICS, Measure

RECENT_QUARTERS = 4
MIN_PEERS = 10
EXTREME = 0.9

SECTOR, BOOK = "sector peers", "all recent deals"


@dataclass
class PeerGroup:
    deals: int
    first_quarter: str | None
    last_quarter: str | None
    values: pd.DataFrame = field(repr=False, default=None)   # one row per peer, one column per metric


@dataclass
class Position:
    """Where a value sits in a group: how many peers report the metric, and how many are lower or higher."""

    peers: int
    below: int
    above: int

    @property
    def percent_below(self) -> int:
        return round(100 * self.below / self.peers) if self.peers else 0


@dataclass
class MetricScore:
    metric: str
    label: str
    value: str                # formatted with its unit, "-" when not reported
    median: str               # of the sector peers
    lowest: str
    highest: str
    in_sector: Position | None   # None when the deal has no value for this metric
    in_book: Position | None
    reading: str              # "" when the deal is not at either end, or there are too few peers to say
    tone: str                 # "good", "bad", "neutral" or ""
    basis: str                # which group the reading rests on: SECTOR, BOOK or ""

    @property
    def rests_on_book(self) -> bool:
        return self.basis == BOOK


@dataclass
class DealScore:
    deal_id: str
    company: str
    sector: str
    sector_peers: PeerGroup
    book: PeerGroup
    scores: list
    in_benchmark: bool = False

    @property
    def few_sector_peers(self) -> bool:
        """Too few sector peers for any reading to rest on them."""
        return self.sector_peers.deals < MIN_PEERS


def peer_group(benchmark: pd.DataFrame, sector: str | None = None, exclude_deal_id=None) -> PeerGroup:
    """Deals that reported in the recent quarters, one row each. ``sector=None`` means every sector."""
    if benchmark.empty:
        return PeerGroup(0, None, None, pd.DataFrame(columns=METRICS))
    last = benchmark["quarter"].max()
    first = _quarters_before(last, RECENT_QUARTERS - 1)
    recent = benchmark[benchmark["quarter"] >= first]
    if sector is not None:
        recent = recent[recent["sector"] == sector]
    if exclude_deal_id is not None:
        recent = recent[recent["deal_id"] != exclude_deal_id]
    # last() takes each deal's latest value that is not blank, metric by metric
    values = recent.sort_values("quarter").groupby("deal_id")[METRICS].last()
    return PeerGroup(len(values), first, last, values)


def score_deal(row, benchmark: pd.DataFrame) -> DealScore:
    deal_id = None if pd.isna(row.get("deal_id")) else row["deal_id"]
    sector_peers = peer_group(benchmark, row["sector"], deal_id)
    book = peer_group(benchmark, None, deal_id)
    scores = [_score_metric(metric, measure, row.get(metric), sector_peers.values[metric].dropna(), book.values[metric].dropna())
              for metric, measure in MEASURES.items()]
    company = "" if pd.isna(row.get("company")) else row["company"]
    return DealScore(deal_id or "new deal", company, row["sector"], sector_peers, book, scores)


def score_deals(new: pd.DataFrame, benchmark: pd.DataFrame) -> list:
    """Score every row of ``new`` against the benchmark."""
    return [score_deal(row, benchmark) for _, row in new.iterrows()]


def _score_metric(metric: str, measure: Measure, value, sector: pd.Series, book: pd.Series) -> MetricScore:
    median, lowest, highest = (measure.format(None if sector.empty else float(x))
                               for x in (sector.median(), sector.min(), sector.max()))
    if pd.isna(value):
        return MetricScore(metric, measure.label, "-", median, lowest, highest, None, None, "", "", "")
    value = float(value)
    in_sector, in_book = _position(value, sector), _position(value, book)
    for basis, position in ((SECTOR, in_sector), (BOOK, in_book)):   # the first group with enough peers decides
        if position.peers >= MIN_PEERS:
            reading, tone = _reading(measure, position)
            return MetricScore(metric, measure.label, measure.format(value), median, lowest, highest,
                               in_sector, in_book, reading, tone, basis if reading else "")
    return MetricScore(metric, measure.label, measure.format(value), median, lowest, highest, in_sector, in_book, "", "", "")


def _position(value: float, peers: pd.Series) -> Position:
    return Position(len(peers), int((peers < value).sum()), int((peers > value).sum()))


def _reading(measure: Measure, position: Position) -> tuple:
    opposite = {"good": "bad", "bad": "good", "neutral": "neutral"}
    if position.below / position.peers >= EXTREME:
        return ("High: " + measure.high if measure.high else "High"), measure.high_is
    if position.above / position.peers >= EXTREME:
        return ("Low: " + measure.low if measure.low else "Low"), opposite[measure.high_is]
    return "", ""


def _quarters_before(quarter_end: str, n: int) -> str:
    """The quarter-end ``n`` quarters before ``quarter_end``. Dates are ISO text, as in the file."""
    year, month = int(quarter_end[:4]), int(quarter_end[5:7]) - 3 * n
    while month <= 0:
        year, month = year - 1, month + 12
    return f"{year:04d}-{month:02d}-{calendar.monthrange(year, month)[1]:02d}"
