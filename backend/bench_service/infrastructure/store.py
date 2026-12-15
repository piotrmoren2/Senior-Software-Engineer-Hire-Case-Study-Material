"""Read and change the benchmark in the database.

Every addition is recorded as a contribution, and each row remembers which contribution added it.
That is what makes an addition visible afterwards, and lets it be taken back out as a unit without
touching anything else. Each change runs in one transaction: it happens completely or not at all.

A deal and quarter can be stored only once. The database enforces that itself (a unique constraint),
so it holds for any number of users and server processes, whatever this code does.
"""
from dataclasses import dataclass, field

import pandas as pd
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import insert as pg_insert

from bench_service.domain.schema import Contribution, Deal
from bench_service.infrastructure.database import DEAL_COLUMNS, contributions, deals

INSERT_BATCH = 1000   # rows per INSERT statement, to stay well inside the database's parameter limit


@dataclass
class AddOutcome:
    """What an add did. ``skipped`` pairs each row that was not added with the row already stored under its key."""

    contribution: Contribution | None
    skipped: list[tuple[Deal, dict]] = field(default_factory=list)


class BenchmarkStore:
    def __init__(self, engine: sa.Engine):
        self.engine = engine

    def load(self) -> pd.DataFrame:
        """The whole benchmark, one row per deal per quarter, with the column names of data/schema.md."""
        with self.engine.connect() as conn:
            df = pd.read_sql(sa.select(*DEAL_COLUMNS).order_by(deals.c.id), conn)
        df["quarter"] = df["quarter"].astype(str)   # the calculations work on ISO text dates
        return df

    def add(self, rows: list[Deal], source: str | None = None) -> AddOutcome:
        """Add deals as one recorded contribution.

        A row whose key (deal and quarter) is already in the benchmark is not added. It comes back in
        ``skipped`` with the stored row, so the caller can say whether the figures match. When no row
        was new, nothing is recorded and ``contribution`` is None.
        """
        if not rows:
            return AddOutcome(None)
        with self.engine.begin() as conn:
            contribution_id = conn.execute(
                sa.insert(contributions).values(source=source).returning(contributions.c.id)).scalar_one()

            # The database decides which rows are new: it skips any whose key is already taken, including
            # by another upload that is happening at this moment, and reports back the ones it stored.
            inserted = set()
            for start in range(0, len(rows), INSERT_BATCH):
                values = [{**_as_row(deal), "contribution_id": contribution_id} for deal in rows[start:start + INSERT_BATCH]]
                result = conn.execute(pg_insert(deals).values(values)
                                      .on_conflict_do_nothing(index_elements=list(Deal.key))
                                      .returning(*(deals.c[k] for k in Deal.key)))
                inserted.update(tuple(row) for row in result)

            claimed, not_added = set(), []
            for deal in rows:
                key = _key(deal)
                if key in inserted and key not in claimed:
                    claimed.add(key)
                else:
                    not_added.append(deal)
            skipped = self._with_stored(conn, not_added)

            if not inserted:
                conn.execute(sa.delete(contributions).where(contributions.c.id == contribution_id))
                return AddOutcome(None, skipped)
            conn.execute(sa.update(contributions).where(contributions.c.id == contribution_id).values(rows_added=len(inserted)))
            return AddOutcome(self._get(conn, contribution_id), skipped)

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
    def _with_stored(conn, not_added: list[Deal]) -> list[tuple[Deal, dict]]:
        """Pair each row that was not added with the row stored under the same key."""
        if not not_added:
            return []
        key_columns = sa.tuple_(*(deals.c[k] for k in Deal.key))
        found = conn.execute(sa.select(*DEAL_COLUMNS).where(key_columns.in_({_key(deal) for deal in not_added}))).all()
        stored = {tuple(row._mapping[k] for k in Deal.key): dict(row._mapping) for row in found}
        return [(deal, stored[_key(deal)]) for deal in not_added if _key(deal) in stored]

    @staticmethod
    def _get(conn, contribution_id: int) -> Contribution:
        row = conn.execute(sa.select(contributions).where(contributions.c.id == contribution_id)).one()
        return Contribution(**row._mapping)


def _key(deal: Deal) -> tuple:
    return tuple(getattr(deal, k) for k in Deal.key)


def _as_row(deal: Deal) -> dict:
    """A deal as column values: plain text for the choices, a real date for the quarter."""
    return {**deal.model_dump(mode="json", by_alias=True), "quarter": deal.quarter}
