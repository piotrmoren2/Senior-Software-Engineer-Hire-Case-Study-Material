"""Calculations over the benchmark: filtering, quartiles over time, and three views of the book
(groups, two metrics side by side, coverage). Scoring a deal is in scoring.py.

Plain functions over DataFrames. Nothing here knows about HTTP or where the data is stored.
"""
import pandas as pd
from pydantic import BaseModel

from bench_service.domain.schema import FILTERS, MEASURES, METRICS, BenchmarkSeries
from bench_service.domain.scoring import PeerGroup, peer_group

# The columns that say who a deal is. Where they changed over time, the latest known value is used.
DESCRIPTIVE = ["company", *FILTERS]


class Spread(BaseModel):
    """How one group of deals spreads on a metric. The figures are None when no deal in the group reports it."""

    name: str
    deals: int                      # deals in the group
    reporting: int                  # of them, how many report the metric
    lowest: float | None = None
    p25: float | None = None
    median: float | None = None
    p75: float | None = None
    highest: float | None = None
    enough_peers: bool = False      # enough deals report the metric for a score to rest on this group


class GroupSpreads(BaseModel):
    """A metric across the groups of one column, over the recent book: the deals a new deal is scored against."""

    by: str
    recent: PeerGroup               # how many deals, and from which quarters
    min_peers: int
    book: Spread                    # every group together
    groups: list[Spread]            # highest median first, then groups nobody reports for, then deals with no group


class PairPoint(BaseModel):
    deal_id: str
    company: str
    sector: str
    x: float
    y: float


class MetricPair(BaseModel):
    """Two metrics deal by deal, over the recent book. Only a deal that reports both is a point."""

    recent: PeerGroup
    points: list[PairPoint]
    x_median: float | None          # of the points, so half of them are on each side
    y_median: float | None


class MetricCoverage(BaseModel):
    metric: str
    label: str
    reported: list[int]             # per year: the rows that report it


class Coverage(BaseModel):
    """How much stands behind the benchmark, year by year. A row is one deal at one quarter-end."""

    years: list[int]
    deals: list[int]                # distinct deals with a row in the year
    rows: list[int]
    metrics: list[MetricCoverage]


def filter_deals(df: pd.DataFrame, filters: dict) -> pd.DataFrame:
    """Keep the rows where every given column equals the given value."""
    for column, value in filters.items():
        df = df[df[column] == value]
    return df


def filter_options(df: pd.DataFrame) -> dict:
    """The values each filter can take, for the dropdowns."""
    return {f: sorted(_plain(v) for v in df[f].dropna().unique().tolist()) for f in FILTERS}


def sectors(df: pd.DataFrame) -> list:
    return sorted(df["sector"].dropna().unique())


def quartiles_by_quarter(deals: pd.DataFrame, metric: str) -> BenchmarkSeries:
    """25th, 50th and 75th percentile of a metric per quarter. Quarters with fewer than 3 values are dropped."""
    g = deals.groupby("quarter")[metric]
    out = pd.DataFrame({"n": g.count(), "p25": g.quantile(0.25), "p50": g.quantile(0.5), "p75": g.quantile(0.75)})
    out = out[out["n"] >= 3]
    return BenchmarkSeries(
        quarters=out.index.tolist(), n=out["n"].tolist(), p25=out["p25"].round(3).tolist(),
        p50=out["p50"].round(3).tolist(), p75=out["p75"].round(3).tolist(),
        deals=int(deals["deal_id"].nunique()))


def recent_book(deals: pd.DataFrame) -> tuple[PeerGroup, pd.DataFrame]:
    """The deals a new deal is scored against, one row per deal: who it is, then its metrics.

    Which deals, and which value of each metric, is scoring.peer_group's answer. So a view built on
    this shows the same book the scorer uses, whatever the scoring rules become.
    """
    group, values = peer_group(deals)
    if values.empty:
        return group, pd.DataFrame(columns=[*DESCRIPTIVE, *METRICS])
    recent = deals[deals["quarter"] >= group.first_quarter].sort_values("quarter")
    return group, recent.groupby("deal_id")[DESCRIPTIVE].last().join(values)


def spread_by_group(deals: pd.DataFrame, metric: str, by: str, min_peers: int) -> GroupSpreads:
    """How a metric spreads within each value of the column ``by``, across the recent book.

    Every value the column takes anywhere in ``deals`` gets a line, so a group with no recent deal
    shows as empty instead of going missing. Recent deals with no value in the column get a line of their own.
    """
    recent, book = recent_book(deals)
    groups = [_spread(str(_plain(name)), book[book[by] == name][metric], min_peers) for name in deals[by].dropna().unique()]
    groups.sort(key=lambda group: (group.median is None, -(group.median or 0), group.name))
    blank = book[book[by].isna()]
    if len(blank):
        groups.append(_spread("Not recorded", blank[metric], min_peers))
    return GroupSpreads(by=by, recent=recent, min_peers=min_peers, book=_spread("Whole book", book[metric], min_peers), groups=groups)


def metric_pair(deals: pd.DataFrame, x: str, y: str) -> MetricPair:
    """Two metrics side by side, for every deal of the recent book that reports both."""
    recent, book = recent_book(deals)
    both = book.dropna(subset=[x, y])
    points = [PairPoint(deal_id=deal_id, company=_text(row["company"]), sector=_text(row["sector"]), x=row[x], y=row[y])
              for deal_id, row in both.iterrows()]
    return MetricPair(recent=recent, points=points, x_median=_median(both[x]), y_median=_median(both[y]))


def coverage(deals: pd.DataFrame) -> Coverage:
    """Per year: how many deals and rows the benchmark holds, and how many of those rows report each metric."""
    if deals.empty:
        return Coverage(years=[], deals=[], rows=[], metrics=[])
    by_year = deals.groupby(deals["quarter"].str[:4].astype(int))
    reported = by_year[METRICS].count()
    return Coverage(
        years=reported.index.tolist(), deals=by_year["deal_id"].nunique().tolist(), rows=by_year.size().tolist(),
        metrics=[MetricCoverage(metric=metric, label=MEASURES[metric].label, reported=reported[metric].tolist()) for metric in METRICS])


def stored_rows(new: pd.DataFrame, df: pd.DataFrame, key: tuple) -> list:
    """For each row of ``new``, the benchmark row that has the same key (as a dict), or None."""
    if new.empty:
        return []
    candidates = df[df[key[0]].isin(new[key[0]])]
    by_key = {tuple(str(row[k]) for k in key): row for row in candidates.to_dict("records")}
    return [by_key.get(row_key) for row_key in new[list(key)].astype(str).itertuples(index=False, name=None)]


def _spread(name: str, values: pd.Series, min_peers: int) -> Spread:
    reported = values.dropna()
    if reported.empty:
        return Spread(name=name, deals=len(values), reporting=0)
    lowest, p25, median, p75, highest = (round(float(v), 4) for v in reported.quantile([0, 0.25, 0.5, 0.75, 1]))
    return Spread(name=name, deals=len(values), reporting=len(reported), lowest=lowest, p25=p25, median=median, p75=p75,
                  highest=highest, enough_peers=len(reported) >= min_peers)


def _median(values: pd.Series) -> float | None:
    return None if values.empty else round(float(values.median()), 4)


def _plain(value):
    """A whole number is given as one (2, not 2.0)."""
    return int(value) if isinstance(value, float) and value.is_integer() else value


def _text(value) -> str:
    return "" if pd.isna(value) else str(value)
