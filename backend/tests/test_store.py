"""The benchmark in the database: seeding, adding as a recorded contribution, undoing, and many people at once."""
import threading

import pandas as pd
import pytest

from bench_service.domain import analytics, scoring, validation
from bench_service.infrastructure.store import INSERT_BATCH, BenchmarkStore

BOOK_ROWS = 2351


def run_together(*jobs):
    """Start every job on its own thread and wait for all of them."""
    threads = [threading.Thread(target=job) for job in jobs]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()


# --- the starting book ------------------------------------------------------------------------------

def test_an_empty_benchmark_loads_as_an_empty_table_with_the_right_columns(engine):
    store = BenchmarkStore(engine)
    store.reset()
    loaded = store.load()
    assert len(loaded) == 0
    assert "yield" in loaded.columns


def test_seeding_loads_the_book_once_and_a_second_seed_does_nothing(engine, seed_rows):
    store = BenchmarkStore(engine)
    store.reset()
    assert store.seed(seed_rows) == BOOK_ROWS
    assert store.seed(seed_rows) == 0
    assert len(store.load()) == BOOK_ROWS


def test_the_database_gives_back_exactly_what_the_file_holds(store, book):
    loaded = store.load()
    assert sorted(loaded.columns) == sorted(book.columns)                          # the file's columns and nothing extra
    assert isinstance(loaded["quarter"].iloc[0], str) and loaded["quarter"].iloc[0] == "2015-09-30"
    for column in book.columns:                                                     # every value, in the file's order
        ours, theirs = loaded[column], book[column]
        if pd.api.types.is_numeric_dtype(theirs):
            ours, theirs = ours.astype(float), theirs.astype(float)
        assert ((ours == theirs) | (ours.isna() & theirs.isna())).all(), column


def test_charts_and_scores_are_the_same_from_the_database_as_from_the_file(store, book, clean_rows):
    loaded, new = store.load(), validation.to_frame(clean_rows)
    assert analytics.quartiles_by_quarter(loaded, "leverage") == analytics.quartiles_by_quarter(book, "leverage")
    assert scoring.score_deals(new, loaded) == scoring.score_deals(new, book)


# --- adding -----------------------------------------------------------------------------------------

def test_an_add_is_recorded_with_its_source_and_row_count(store, clean_rows):
    contribution = store.add(clean_rows, source="new_deals_clean.csv").contribution
    assert (contribution.rows_added, contribution.source, contribution.undone) == (2, "new_deals_clean.csv", False)
    assert contribution.created_at.tzinfo is not None
    assert [c.id for c in store.contributions()] == [contribution.id]


def test_added_rows_are_in_the_benchmark_with_their_values(store, clean_rows):
    store.add(clean_rows)
    first, second = store.load().tail(2).to_dict("records")
    assert (first["deal_id"], first["leverage"], first["quarter"]) == ("N001", 6.66, "2026-09-30")
    assert second["deal_id"] == "N002" and pd.isna(second["covenant"])              # a blank stays a blank


def test_adding_the_same_rows_again_adds_nothing_and_records_nothing(store, clean_rows):
    store.add(clean_rows, source="first.csv")
    again = store.add(clean_rows, source="again.csv")
    assert again.contribution is None
    assert len(store.load()) == BOOK_ROWS + 2
    assert len(store.contributions()) == 1


def test_an_empty_add_records_nothing(store):
    assert store.add([]).contribution is None
    assert store.contributions() == []


def test_only_the_new_rows_of_a_mixed_batch_are_added(store, clean_rows, seed_rows):
    store.add(clean_rows)
    other = clean_rows[0].model_copy(update={"deal_id": "N050"})
    mixed = store.add([other, clean_rows[1], seed_rows[0]], source="mixed.csv")     # one new, one just added, one from the book
    assert mixed.contribution.rows_added == 1
    assert len(store.load()) == BOOK_ROWS + 3


def test_a_deal_and_quarter_repeated_inside_one_batch_is_stored_once(store, clean_rows):
    twice = clean_rows[0].model_copy(update={"deal_id": "N051"})
    outcome = store.add([twice, twice.model_copy(update={"leverage": 1.0})])
    assert outcome.contribution.rows_added == 1
    assert len(store.load()) == BOOK_ROWS + 1
    # The first copy is the one stored. The second comes back as not added, beside what was stored.
    assert [(deal.leverage, stored["leverage"]) for deal, stored in outcome.skipped] == [(1.0, twice.leverage)]


def test_a_row_that_was_not_added_comes_back_with_the_row_already_stored(store, clean_rows):
    """That pairing is what lets the screen say "already there with the same figures" or name the columns that differ."""
    assert store.add(clean_rows, source="a.csv").skipped == []

    changed = clean_rows[0].model_copy(update={"leverage": 9.99})
    fresh = clean_rows[0].model_copy(update={"deal_id": "N300"})
    second = store.add([changed, clean_rows[1], fresh], source="b.csv")
    assert second.contribution.rows_added == 1
    skipped = [(deal.deal_id, deal.leverage, stored["leverage"]) for deal, stored in second.skipped]
    assert skipped == [("N001", 9.99, 6.66), ("N002", 3.25, 3.25)]

    third = store.add([changed, clean_rows[1]], source="c.csv")                     # nothing new at all
    assert third.contribution is None
    assert len(third.skipped) == 2
    assert len(store.contributions()) == 2


def test_an_add_larger_than_one_insert_statement(store, clean_rows):
    many = [clean_rows[0].model_copy(update={"deal_id": f"B{i:05d}"}) for i in range(INSERT_BATCH * 2 + 500)]
    bulk = store.add(many, source="bulk.csv")
    assert (bulk.contribution.rows_added, bulk.skipped) == (len(many), [])

    again = store.add(many[:3], source="bulk-again.csv")
    assert again.contribution is None and len(again.skipped) == 3


# --- history and undo -------------------------------------------------------------------------------

def test_history_is_newest_first(store, clean_rows):
    first = store.add(clean_rows).contribution
    second = store.add([clean_rows[0].model_copy(update={"deal_id": "N050"})]).contribution
    assert [c.id for c in store.contributions()] == [second.id, first.id]


def test_undo_takes_out_exactly_that_contributions_rows(store, clean_rows):
    first = store.add(clean_rows).contribution
    store.add([clean_rows[0].model_copy(update={"deal_id": "N050"})])

    undone = store.undo(first.id)

    assert undone.undone and undone.undone_at is not None
    ids = set(store.load()["deal_id"])
    assert not ids & {"N001", "N002"}
    assert "N050" in ids                                                             # the other contribution is untouched
    assert len(store.load()) == BOOK_ROWS + 1


def test_an_undone_contribution_stays_in_the_history(store, clean_rows):
    contribution = store.add(clean_rows).contribution
    store.undo(contribution.id)
    assert [(c.id, c.undone) for c in store.contributions()] == [(contribution.id, True)]


def test_undoing_twice_changes_nothing_the_second_time(store, clean_rows):
    contribution = store.add(clean_rows).contribution
    first_time = store.undo(contribution.id).undone_at
    assert store.undo(contribution.id).undone_at == first_time
    assert len(store.load()) == BOOK_ROWS


def test_undoing_a_contribution_that_does_not_exist_raises(store):
    with pytest.raises(LookupError):
        store.undo(99999)


def test_after_an_undo_the_same_rows_can_be_added_again(store, clean_rows):
    store.undo(store.add(clean_rows).contribution.id)
    assert store.add(clean_rows).contribution.rows_added == 2


def test_undoing_everything_returns_the_starting_book_exactly(store, clean_rows):
    before = store.load()
    first = store.add(clean_rows).contribution
    second = store.add([clean_rows[0].model_copy(update={"deal_id": "N050"})]).contribution
    store.undo(second.id)
    store.undo(first.id)
    assert store.load().equals(before)


# --- several people at once -------------------------------------------------------------------------

def test_twenty_identical_adds_at_once_store_each_row_once(store, clean_rows):
    """The database's unique key decides, so this holds across server processes too, not only threads."""
    outcomes = []
    run_together(*[lambda: outcomes.append(store.add(clean_rows, source="race.csv")) for _ in range(20)])

    recorded = [outcome.contribution for outcome in outcomes if outcome.contribution is not None]
    assert len(store.load()) == BOOK_ROWS + 2
    assert sum(contribution.rows_added for contribution in recorded) == 2
    assert len(store.contributions()) == len(recorded)                               # a losing add leaves no empty record behind


def test_undoing_the_same_contribution_from_many_places_at_once(store, clean_rows):
    contribution = store.add(clean_rows).contribution
    run_together(*[lambda: store.undo(contribution.id) for _ in range(10)])
    assert len(store.load()) == BOOK_ROWS
