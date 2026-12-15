"""Alembic environment. Migrations compare the database with the tables in bench_service.infrastructure.database."""
from alembic import context
from sqlalchemy import create_engine

from bench_service.infrastructure.config import DATABASE_URL
from bench_service.infrastructure.database import metadata

target_metadata = metadata


def run_offline() -> None:
    """Write the SQL out without connecting (alembic upgrade head --sql)."""
    context.configure(url=DATABASE_URL, target_metadata=target_metadata, literal_binds=True,
                      dialect_opts={"paramstyle": "named"})
    with context.begin_transaction():
        context.run_migrations()


def run_online() -> None:
    with create_engine(DATABASE_URL).connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata)
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_offline()
else:
    run_online()
