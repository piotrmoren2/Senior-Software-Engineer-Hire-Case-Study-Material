"""The database migrations and the tables the code declares must say the same thing."""
import sqlalchemy as sa
from alembic import command

from bench_service.domain.schema import Deal


def test_the_migrations_build_the_tables_the_code_declares(engine, alembic_config):
    """The test database was built by the migrations (see conftest). "alembic check" compares it with the
    tables in the code and fails if a migration is missing, for example after a field was added to Deal."""
    command.check(alembic_config)


def test_the_database_itself_refuses_a_second_row_for_a_deal_and_quarter(engine):
    """This is what makes adding safe when several people upload at once: it does not rest on application code."""
    unique = [set(constraint["column_names"]) for constraint in sa.inspect(engine).get_unique_constraints("deals")]
    assert set(Deal.key) in unique
