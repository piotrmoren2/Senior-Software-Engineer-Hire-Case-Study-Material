"""Read and change the benchmark in the database.

Every addition is recorded as a contribution, and each row remembers which contribution added it.
That is what makes an addition visible afterwards, and lets it be taken back out as a unit without
touching anything else. Each change runs in one transaction: it happens completely or not at all.
"""
import pandas as pd
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import insert as pg_insert

from bench_service.domain.schema import Contribution, Deal
from bench_service.infrastructure.database import DEAL_COLUMNS, contributions, deals


class BenchmarkStore:
    def __init__(self, engine: sa.Engine):
        self.engine = engine

    def load(self) -> pd.DataFrame:
        """The whole benchmark, one row per deal per quarter, with the column names of data/schema.md."""
        with self.engine.connect() as conn:
            df = pd.read_sql(sa.select(*DEAL_COLUMNS).order_by(deals.c.id), conn)
        df["quarter"] = df["quarter"].astype(str)   # the calculations work on ISO text dates
        return df

    def add(self, rows: list[Deal], source: str | None = None) -> Contribution | None:
        """Add deals as one recorded contribution.

        A row whose key (deal and quarter) is already in the benchmark is skipped, so the same key
        can never be stored twice. Returns None, and records nothing, when no row was new.
        """
        if not rows:
            return None
        with self.engine.begin() as conn:
            contribution_id = conn.execute(
                sa.insert(contributions).values(source=source).returning(contributions.c.id)).scalar_one()
            conn.execute(pg_insert(deals).on_conflict_do_nothing(index_elements=list(Deal.key)),
                         [{**_as_row(deal), "contribution_id": contribution_id} for deal in rows])
            added = conn.execute(
                sa.select(sa.func.count()).where(deals.c.contribution_id == contribution_id)).scalar_one()
            if added == 0:
                conn.execute(sa.delete(contributions).where(contributions.c.id == contribution_id))
                return None
            conn.execute(sa.update(contributions).where(contributions.c.id == contribution_id).values(rows_added=added))
            return self._get(conn, contribution_id)

    def contributions(self) -> list[Contribution]:
        """Every recorded addition, newest first."""
        with self.engine.connect() as conn:
            found = conn.execute(sa.select(contributions).order_by(contributions.c.id.desc())).all()
        return [Contribution(**row._mapping) for row in found]

    def undo(self, contribution_id: int) -> Contribution:
        """Take one contribution's rows back out and mark it undone. Undoing it again changes nothing.

        Raises LookupError when there is no such contribution.
        """
        with self.engine.begin() as conn:
            found = conn.execute(
                sa.select(contributions).where(contributions.c.id == contribution_id).with_for_update()).one_or_none()
            if found is None:
                raise LookupError(f"No contribution {contribution_id}")
            if found.undone_at is None:
                conn.execute(sa.delete(deals).where(deals.c.contribution_id == contribution_id))
                conn.execute(sa.update(contributions).where(contributions.c.id == contribution_id)
                             .values(undone_at=sa.func.now()))
            return self._get(conn, contribution_id)

    def seed(self, rows: list[Deal]) -> int:
        """Load the starting book into an empty benchmark. Does nothing if the benchmark already has rows."""
        with self.engine.begin() as conn:
            conn.execute(sa.text("LOCK TABLE deals IN EXCLUSIVE MODE"))   # two starters cannot both seed
            if conn.execute(sa.select(sa.func.count()).select_from(deals)).scalar_one():
                return 0
            conn.execute(sa.insert(deals), [_as_row(deal) for deal in rows])
            return len(rows)

    def reset(self) -> None:
        """Empty the benchmark and its history. For development and tests."""
        with self.engine.begin() as conn:
            conn.execute(sa.text("TRUNCATE deals, contributions RESTART IDENTITY"))

    @staticmethod
    def _get(conn, contribution_id: int) -> Contribution:
        row = conn.execute(sa.select(contributions).where(contributions.c.id == contribution_id)).one()
        return Contribution(**row._mapping)


def _as_row(deal: Deal) -> dict:
    """A deal as column values: plain text for the choices, a real date for the quarter."""
    return {**deal.model_dump(mode="json", by_alias=True), "quarter": deal.quarter}
