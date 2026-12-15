"""Calculations over the benchmark: filtering, and quartiles over time. Scoring a deal is in scoring.py.

Plain functions over DataFrames. Nothing here knows about HTTP or where the data is stored.
"""
import pandas as pd

from bench_service.domain.schema import FILTERS, BenchmarkSeries


def filter_deals(df: pd.DataFrame, filters: dict) -> pd.DataFrame:
    """Keep the rows where every given column equals the given value."""
    for column, value in filters.items():
        df = df[df[column] == value]
    return df


def filter_options(df: pd.DataFrame) -> dict:
    """The values each filter can take, for the dropdowns."""
    return {f: sorted(df[f].dropna().unique().tolist()) for f in FILTERS}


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


def keys_in_benchmark(new: pd.DataFrame, df: pd.DataFrame, key: tuple) -> list:
    """For each row of ``new``, whether the benchmark already has a row with the same key."""
    if new.empty:
        return []
    taken = set(df[list(key)].astype(str).itertuples(index=False, name=None))
    return [row_key in taken for row_key in new[list(key)].astype(str).itertuples(index=False, name=None)]
