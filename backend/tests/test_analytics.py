"""The calculations behind the benchmark screen, each checked against the same figure worked out separately with pandas."""
import pandas as pd
import pytest

from bench_service.domain import analytics, scoring
from bench_service.domain.schema import METRICS

LAST_FOUR = ["2025-09-30", "2025-12-31", "2026-03-31", "2026-06-30"]
DESCRIPTIVE = ["company", "fund", "sector", "country", "security_type", "covenant", "risk_category"]


def recent(frame: pd.DataFrame) -> pd.DataFrame:
    """Worked out separately: one row per deal seen in the last four quarters, at its latest value that is not blank."""
    rows = frame[frame["quarter"].isin(LAST_FOUR)].sort_values("quarter")

    def latest(values: pd.Series):
        known = values.dropna()
        return known.iloc[-1] if len(known) else None

    return pd.DataFrame({column: rows.groupby("deal_id")[column].apply(latest) for column in [*DESCRIPTIVE, *METRICS]})


def test_the_starting_book_ends_with_four_consecutive_quarters(book):
    """The separate working above assumes it. If the seed file changes, this says so first."""
    assert sorted(book["quarter"].unique())[-4:] == LAST_FOUR


# --- filters ----------------------------------------------------------------------------------------

def test_a_filter_keeps_the_rows_where_every_column_matches(book):
    kept = analytics.filter_deals(book, {"sector": "Healthcare", "risk_category": 2})
    assert len(kept) > 0
    assert set(kept["sector"]) == {"Healthcare"} and set(kept["risk_category"]) == {2}
    assert len(analytics.filter_deals(book, {})) == len(book)


def test_the_dropdowns_offer_every_value_in_the_book_with_whole_numbers_shown_as_such(book):
    options = analytics.filter_options(book)
    assert options["fund"] == ["Fund A", "Fund B", "Fund C", "Fund D", "Fund E"]
    assert options["risk_category"] == [1, 2, 3, 4, 5]      # not 1.0, 2.0, ...
    assert len(options["sector"]) == 8


# --- over time --------------------------------------------------------------------------------------

def test_quartiles_per_quarter_leave_out_a_quarter_with_fewer_than_three_values():
    frame = pd.DataFrame({"deal_id": list("abcde"), "leverage": [1.0, 2.0, 3.0, 4.0, 5.0],
                          "quarter": ["2026-03-31"] * 3 + ["2026-06-30"] * 2})
    series = analytics.quartiles_by_quarter(frame, "leverage")
    assert series.quarters == ["2026-03-31"]
    assert (series.n, series.p25, series.p50, series.p75) == ([3], [1.5], [2.0], [2.5])
    assert series.deals == 5


def test_quartiles_of_a_filtered_slice_of_the_starting_book(book):
    series = analytics.quartiles_by_quarter(analytics.filter_deals(book, {"sector": "Healthcare", "risk_category": 2}), "leverage")
    assert (series.deals, len(series.quarters)) == (62, 39)
    assert len(series.n) == len(series.p25) == len(series.p50) == len(series.p75) == 39


# --- by group ---------------------------------------------------------------------------------------

def test_the_recent_book_is_the_scorers_own_peer_group(book):
    group, deals = analytics.recent_book(book)
    scorers_group, scorers_values = scoring.peer_group(book)
    assert group == scorers_group
    assert deals[METRICS].equals(scorers_values)
    assert len(deals) == len(recent(book)) == 64


def test_each_sectors_spread_matches_figures_worked_out_separately(book):
    result = analytics.spread_by_group(book, "leverage", "sector", min_peers=10)
    expected = recent(book)
    by_name = {group.name: group for group in result.groups}

    assert (result.recent.deals, result.recent.first_quarter, result.recent.last_quarter) == (64, LAST_FOUR[0], LAST_FOUR[-1])
    assert (result.book.deals, result.book.reporting) == (64, expected["leverage"].notna().sum())
    assert result.book.median == pytest.approx(expected["leverage"].median(), abs=1e-3)

    for sector, rows in expected.groupby("sector"):
        values, group = rows["leverage"].dropna(), by_name[sector]
        assert (group.deals, group.reporting) == (len(rows), len(values)), sector
        assert group.enough_peers == (len(values) >= 10), sector
        if len(values):
            assert [group.lowest, group.p25, group.median, group.p75, group.highest] == pytest.approx(
                [values.min(), values.quantile(0.25), values.median(), values.quantile(0.75), values.max()], abs=1e-3), sector


def test_groups_are_listed_from_the_highest_median_down(book):
    medians = [group.median for group in analytics.spread_by_group(book, "leverage", "sector", 10).groups if group.median is not None]
    assert medians == sorted(medians, reverse=True)


def test_a_sector_with_no_recent_deal_still_gets_a_line(book):
    """A new deal in that sector would have no sector peers at all. The screen should show that, not hide the sector."""
    groups = analytics.spread_by_group(book, "leverage", "sector", 10).groups
    assert {group.name for group in groups} == set(book["sector"].dropna().unique())
    empty = next(group for group in groups if group.name == "Energy & Resources")
    assert (empty.deals, empty.reporting, empty.median, empty.enough_peers) == (0, 0, None, False)
    assert groups[-1] == empty      # after every group that has a figure


def test_in_the_starting_book_only_two_sectors_have_enough_peers_for_leverage(book):
    """The finding the By group tab exists to show: most sectors fall back to the whole book."""
    groups = analytics.spread_by_group(book, "leverage", "sector", 10).groups
    assert {group.name for group in groups if group.enough_peers} == {"Healthcare", "Financials & Real Estate"}


def test_recent_deals_with_no_value_in_the_grouping_column_get_their_own_last_line(book):
    result = analytics.spread_by_group(book, "margin_bps", "covenant", 10)
    assert (result.groups[-1].name, result.groups[-1].deals) == ("Not recorded", recent(book)["covenant"].isna().sum())
    assert sum(group.deals for group in result.groups) == result.recent.deals      # every recent deal is on exactly one line


def test_a_numeric_group_is_named_as_a_whole_number(book):
    names = [group.name for group in analytics.spread_by_group(book, "leverage", "risk_category", 10).groups]
    assert set(names) <= {"1", "2", "3", "4", "5", "Not recorded"}


def test_a_selection_with_no_deals_gives_an_empty_answer_for_every_view(book):
    nothing = analytics.filter_deals(book, {"country": "Nowhere"})

    groups = analytics.spread_by_group(nothing, "leverage", "sector", 10)
    assert (groups.recent.deals, groups.groups, groups.book.median) == (0, [], None)

    pair = analytics.metric_pair(nothing, "leverage", "margin_bps")
    assert (pair.points, pair.x_median, pair.y_median) == ([], None, None)

    assert analytics.coverage(nothing).years == []


# --- two metrics ------------------------------------------------------------------------------------

def test_a_point_is_a_recent_deal_that_reports_both_metrics(book):
    pair = analytics.metric_pair(book, "leverage", "margin_bps")
    both = recent(book).dropna(subset=["leverage", "margin_bps"])
    assert len(pair.points) == len(both)

    point = pair.points[0]
    row = both.loc[point.deal_id]
    assert (point.company, point.sector, point.x, point.y) == (row["company"], row["sector"], row["leverage"], row["margin_bps"])


def test_the_medians_are_of_the_points_so_half_of_them_lie_on_each_side(book):
    pair = analytics.metric_pair(book, "leverage", "margin_bps")
    both = recent(book).dropna(subset=["leverage", "margin_bps"])
    assert (pair.x_median, pair.y_median) == pytest.approx((both["leverage"].median(), both["margin_bps"].median()), abs=1e-3)


def test_a_metric_set_against_itself_is_a_straight_line(book):
    assert all(point.x == point.y for point in analytics.metric_pair(book, "leverage", "leverage").points)


# --- coverage ---------------------------------------------------------------------------------------

def test_coverage_counts_deals_rows_and_reported_values_per_year(book):
    result = analytics.coverage(book)
    by_year = book.groupby(book["quarter"].str[:4].astype(int))

    assert result.years == sorted(by_year.groups)
    assert result.rows == by_year.size().tolist()
    assert sum(result.rows) == len(book)
    assert result.deals == by_year["deal_id"].nunique().tolist()
    assert [metric.metric for metric in result.metrics] == METRICS        # every metric, in the order they are always listed
    for metric in result.metrics:
        assert metric.reported == by_year[metric.metric].count().tolist(), metric.metric
