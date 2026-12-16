"""Scoring: which deals count as a deal's peers, where it sits among them, and when that earns a reading."""
import pandas as pd
import pytest

from bench_service.domain import scoring, validation
from bench_service.domain.schema import METRICS
from bench_service.domain.scoring import ScoringRules

LATEST = "2026-06-30"


def benchmark(*rows) -> pd.DataFrame:
    """A small benchmark from (deal_id, quarter, sector, {metric: value}) rows. A metric left out is blank."""
    records = [{"deal_id": deal_id, "company": deal_id, "quarter": quarter, "sector": sector, **values}
               for deal_id, quarter, sector, values in rows]
    return pd.DataFrame(records, columns=["deal_id", "company", "quarter", "sector", *METRICS])


def peers(sector: str, metric: str, values, prefix: str = "P") -> list:
    """One peer per value, all reporting in the latest quarter."""
    return [(f"{prefix}{i:03d}", LATEST, sector, {metric: value}) for i, value in enumerate(values)]


def score(book: pd.DataFrame, sector: str, rules: ScoringRules | None = None, **values):
    """Score one new deal and return its scores by metric."""
    new = benchmark(("NEW1", "2026-09-30", sector, values))
    result = scoring.score_deals(new, book, rules)[0]
    return result, {s.metric: s for s in result.scores}


# --- who counts as a peer ---------------------------------------------------------------------------

@pytest.mark.parametrize("quarter, back, expected", [
    ("2026-06-30", 0, "2026-06-30"),
    ("2026-06-30", 3, "2025-09-30"),
    ("2026-03-31", 1, "2025-12-31"),       # across a year end, and to a month with a different last day
    ("2026-12-31", 4, "2025-12-31"),
])
def test_counting_quarters_back(quarter, back, expected):
    assert scoring._quarters_before(quarter, back) == expected


def test_peers_are_the_deals_that_reported_in_the_last_four_quarters():
    book = benchmark(("A001", "2026-06-30", "Healthcare", {"leverage": 4}),
                     ("B001", "2025-09-30", "Healthcare", {"leverage": 5}),     # four quarters back: still in
                     ("C001", "2025-06-30", "Healthcare", {"leverage": 6}))     # five quarters back: out
    group, values = scoring.peer_group(book)
    assert (group.deals, group.first_quarter, group.last_quarter) == (2, "2025-09-30", "2026-06-30")
    assert sorted(values.index) == ["A001", "B001"]


def test_the_four_quarters_are_calendar_quarters_not_the_last_four_that_have_data():
    """If the book skipped a year, a deal from before the gap is old, however few quarters lie between."""
    book = benchmark(("A001", "2026-06-30", "Healthcare", {"leverage": 4}),
                     ("B001", "2024-12-31", "Healthcare", {"leverage": 5}),
                     ("C001", "2024-09-30", "Healthcare", {"leverage": 6}))
    group, _ = scoring.peer_group(book)
    assert group.deals == 1


def test_a_peer_counts_once_at_its_latest_figure_that_is_not_blank():
    book = benchmark(("A001", "2025-12-31", "Healthcare", {"leverage": 4.0}),
                     ("A001", "2026-06-30", "Healthcare", {}),                  # reported, but left leverage blank
                     ("B001", "2025-12-31", "Healthcare", {"leverage": 3.0}),
                     ("B001", "2026-06-30", "Healthcare", {"leverage": 5.0}))
    group, values = scoring.peer_group(book)
    assert group.deals == 2
    assert values["leverage"].to_dict() == {"A001": 4.0, "B001": 5.0}


def test_sector_peers_are_only_that_sector_and_a_deal_is_never_its_own_peer():
    book = benchmark(("A001", LATEST, "Healthcare", {"leverage": 4}), ("B001", LATEST, "Healthcare", {"leverage": 5}),
                     ("C001", LATEST, "Industrials", {"leverage": 6}))
    assert scoring.peer_group(book, "Healthcare")[0].deals == 2
    assert scoring.peer_group(book, "Healthcare", exclude_deal_id="A001")[0].deals == 1


def test_an_empty_benchmark_has_no_peers():
    group, values = scoring.peer_group(benchmark())
    assert (group.deals, group.first_quarter, len(values)) == (0, None, 0)


# --- when a position earns a reading ----------------------------------------------------------------

def test_a_deal_above_nine_in_ten_sector_peers_reads_high():
    result, by = score(benchmark(*peers("Healthcare", "leverage", range(1, 11))), "Healthcare", leverage=9.5)
    leverage, position = by["leverage"], by["leverage"].in_sector
    assert (position.peers, position.below, position.above, position.percent_below) == (10, 9, 1, 90)
    assert (leverage.reading, leverage.tone, leverage.basis) == ("High: more risk", "bad", "sector")
    assert not result.few_sector_peers


def test_a_deal_in_the_middle_gets_no_reading():
    _, by = score(benchmark(*peers("Healthcare", "leverage", range(1, 11))), "Healthcare", leverage=5.5)
    assert (by["leverage"].reading, by["leverage"].tone, by["leverage"].basis) == ("", "", "")


def test_with_too_few_sector_peers_the_reading_rests_on_the_whole_book_and_says_so():
    book = benchmark(*peers("Healthcare", "leverage", [1, 2, 3]), *peers("Industrials", "leverage", range(1, 11), prefix="Q"))
    result, by = score(book, "Healthcare", leverage=20)
    assert result.few_sector_peers
    assert (by["leverage"].in_sector.peers, by["leverage"].in_book.peers) == (3, 13)
    assert (by["leverage"].reading, by["leverage"].basis) == ("High: more risk", "book")


def test_with_too_few_peers_anywhere_there_is_no_reading_however_extreme_the_deal():
    _, by = score(benchmark(*peers("Healthcare", "leverage", [1, 2, 3])), "Healthcare", leverage=20)
    assert by["leverage"].reading == ""


def test_low_on_a_return_metric_reads_as_bad_and_high_as_good():
    book = benchmark(*peers("Healthcare", "margin_bps", range(400, 500, 10)))
    _, low = score(book, "Healthcare", margin_bps=100)
    _, high = score(book, "Healthcare", margin_bps=900)
    assert (low["margin_bps"].reading, low["margin_bps"].tone) == ("Low: less return", "bad")
    assert (high["margin_bps"].reading, high["margin_bps"].tone) == ("High: more return", "good")


def test_a_metric_that_is_neither_risk_nor_return_reads_high_without_a_judgement():
    _, by = score(benchmark(*peers("Healthcare", "ev_ebitda", range(5, 15))), "Healthcare", ev_ebitda=40)
    assert (by["ev_ebitda"].reading, by["ev_ebitda"].tone) == ("High", "neutral")


def test_a_metric_the_deal_does_not_report_is_shown_as_a_dash_with_no_position():
    _, by = score(benchmark(*peers("Healthcare", "leverage", range(1, 11))), "Healthcare", leverage=5)
    assert (by["ltv"].value, by["ltv"].in_sector, by["ltv"].in_book, by["ltv"].reading) == ("-", None, None, "")


def test_the_analysts_thresholds_decide_what_counts_as_enough_and_as_extreme():
    book = benchmark(*peers("Healthcare", "leverage", [1, 2, 3, 4, 5]))
    _, strict = score(book, "Healthcare", leverage=4.5)                                      # 5 peers: too few by default
    _, loose = score(book, "Healthcare", ScoringRules(min_peers=5, extreme_percent=80), leverage=4.5)
    assert strict["leverage"].reading == ""
    assert (loose["leverage"].reading, loose["leverage"].basis) == ("High: more risk", "sector")


# --- the sample file against the starting book: answers worked out by hand -----------------------------

def test_the_first_sample_deal_scored_against_the_starting_book(book, clean_rows):
    result = scoring.score_deals(validation.to_frame(clean_rows), book)[0]
    by = {s.metric: s for s in result.scores}

    assert (result.deal_id, result.sector) == ("N001", "Business Services")
    sector_peers = result.sector_peers
    assert (sector_peers.deals, sector_peers.first_quarter, sector_peers.last_quarter) == (6, "2025-09-30", "2026-06-30")
    assert (result.book.deals, result.few_sector_peers) == (64, True)

    leverage = by["leverage"]
    assert (leverage.value, leverage.median, leverage.lowest, leverage.highest) == ("6.66x", "3.31x", "2.82x", "8.93x")
    assert (leverage.in_sector.peers, leverage.in_sector.below, leverage.in_sector.above) == (5, 4, 1)   # 5 of the 6 report leverage
    assert leverage.in_book.percent_below == 82

    # A tight margin is less return. Six sector peers are too few, so the reading rests on the whole book.
    assert (by["margin_bps"].reading, by["margin_bps"].tone, by["margin_bps"].basis) == ("Low: less return", "bad", "book")
