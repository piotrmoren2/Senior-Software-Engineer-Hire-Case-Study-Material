"""The calculations: benchmark quartiles over time, and scoring a deal against the book.

Plain functions over DataFrames. Nothing here knows about HTTP or where the data is stored.
"""
import pandas as pd

from bench_service.domain.schema import FILTERS, METRICS, BenchmarkSeries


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


def score_row(row, df: pd.DataFrame) -> list:
    # compare against the same sector, recent quarters
    cohort = df[(df["sector"] == row["sector"]) & (df["quarter"] >= "2025-09-30")]
    res = []
    for m in METRICS:
        val = float(row[m])
        pct = (cohort[m].dropna() <= val).mean() * 100
        res.append({"metric": m, "value": val, "percentile": round(pct), "median": round(cohort[m].median(), 3),
                    "flag": "HIGH" if pct > 90 else ("LOW" if pct < 10 else "")})
    return res


def score_deals(new: pd.DataFrame, df: pd.DataFrame) -> list:
    """Score every row of ``new`` against the benchmark ``df``."""
    return [{"deal_id": row.get("deal_id", "new deal"), "company": row.get("company", ""),
             "sector": row["sector"], "scores": score_row(row, df)}
            for _, row in new.iterrows()]
