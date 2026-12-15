"""The database tables.

The deals table is built from the Deal class, so a column is defined once: add a field to Deal,
then let Alembic write the migration (see migrations/).
"""
import types
from datetime import date
from enum import Enum
from typing import Union, get_args, get_origin

import sqlalchemy as sa

from bench_service.domain.schema import Deal

# Named constraints, so migrations can refer to them.
metadata = sa.MetaData(naming_convention={
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
})

SQL_TYPES = {str: sa.Text, float: sa.Float, int: sa.Integer, date: sa.Date}


def columns_from(model) -> list:
    """One column per field of a Pydantic class. ``X | None`` becomes a nullable column."""
    columns = []
    for name, info in model.model_fields.items():
        annotation, nullable = info.annotation, False
        if get_origin(annotation) in (Union, types.UnionType):
            nullable = type(None) in get_args(annotation)
            annotation = next(a for a in get_args(annotation) if a is not type(None))
        sql_type = sa.Text if issubclass(annotation, Enum) else SQL_TYPES[annotation]
        columns.append(sa.Column(info.alias or name, sql_type, nullable=nullable))
    return columns


# One recorded addition to the benchmark.
contributions = sa.Table(
    "contributions", metadata,
    sa.Column("id", sa.Integer, primary_key=True),
    sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    sa.Column("source", sa.Text),                                         # the uploaded file's name
    sa.Column("rows_added", sa.Integer, nullable=False, server_default="0"),
    sa.Column("undone_at", sa.DateTime(timezone=True)),
)

# The benchmark: one row per deal per quarter.
deals = sa.Table(
    "deals", metadata,
    sa.Column("id", sa.Integer, primary_key=True),
    *columns_from(Deal),
    # Which contribution added the row. Empty for the starting book, which cannot be undone.
    sa.Column("contribution_id", sa.ForeignKey("contributions.id"), index=True),
    sa.UniqueConstraint(*Deal.key),
)

DEAL_COLUMNS = [deals.c[info.alias or name] for name, info in Deal.model_fields.items()]


def make_engine(url: str) -> sa.Engine:
    return sa.create_engine(url, pool_pre_ping=True)
