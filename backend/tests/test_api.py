"""The API end to end, as the front end calls it: options, the benchmark views, scoring, adding and undoing."""
import pytest

BOOK_ROWS = 2351
QUARTER = "2026-09-30"


def upload(client, name: str, text: str, **rules):
    return client.post("/api/scores/file", files={"file": (name, text.encode(), "text/csv")}, params=rules)


def add(client, rows, **more):
    return client.post("/api/contributions", json={"rows": rows, **more})


def metric(review: dict, deal_id: str, name: str) -> dict:
    deal = next(d for d in review["results"] if d["deal_id"] == deal_id)
    return next(s for s in deal["scores"] if s["metric"] == name)


@pytest.fixture
def mixed_text(clean_text, messy_text) -> str:
    """Seven rows: the two clean deals, the four messy ones, and N006, which is valid but carries a warning (LTV 44.3)."""
    head, n001, n002 = clean_text.splitlines()
    n006 = n002.replace("N002", "N006").replace(",0.443,", ",44.3,")
    return "\n".join([head, n001, *messy_text.splitlines()[1:], n002, n006]) + "\n"


@pytest.fixture
def addable(client, clean_text) -> list[dict]:
    """The two clean deals as the score screen holds them, ready to send back."""
    return upload(client, "clean.csv", clean_text).json()["addable"]


# --- what the front end needs to build its controls ---------------------------------------------------

def test_options_list_the_metrics_group_by_group(client):
    options = client.get("/api/options").json()
    assert options["metrics"][1] == {"id": "ltv", "label": "LTV", "unit": "pct", "entry_hint": "decimal",
                                     "group": "Leverage and value", "high": "more risk"}

    by_group = {}
    for m in options["metrics"]:
        by_group.setdefault(m["group"], []).append(m["id"])
    assert list(by_group.items()) == [("Leverage and value", ["leverage", "ltv", "ev_ebitda"]),
                                      ("Pricing", ["margin_bps", "all_in_bps", "yield", "oid"]),
                                      ("Performance", ["mark", "gross_irr", "gross_moc"])]


def test_options_say_what_a_high_value_means_for_each_metric(client):
    high = {m["id"]: m["high"] for m in client.get("/api/options").json()["metrics"]}
    assert (high["leverage"], high["margin_bps"], high["ev_ebitda"]) == ("more risk", "more return", "")


def test_options_carry_the_filter_values_the_sectors_and_the_default_thresholds(client):
    options = client.get("/api/options").json()
    assert options["filters"]["risk_category"] == [1, 2, 3, 4, 5]
    assert options["filters"]["fund"][0] == "Fund A"
    assert len(options["sectors"]) == 8
    assert options["scoring"] == {"min_peers": 10, "extreme_percent": 90}


def test_the_root_address_sends_a_browser_to_the_documentation(client):
    assert client.get("/", follow_redirects=False).status_code in (302, 307)


def test_the_documentation_lists_every_endpoint(client):
    """A new or renamed endpoint has to be put here on purpose, so the API does not change shape unnoticed."""
    assert sorted(client.get("/openapi.json").json()["paths"]) == [
        "/api/benchmark", "/api/benchmark/coverage", "/api/benchmark/groups", "/api/benchmark/pair",
        "/api/contributions", "/api/contributions/{contribution_id}/undo",
        "/api/options", "/api/scores/deal", "/api/scores/file"]


# --- the benchmark views ----------------------------------------------------------------------------

def test_quartiles_per_quarter_with_filters_taken_from_the_options(client):
    series = client.get("/api/benchmark", params={"metric": "leverage", "risk_category": 2, "sector": "Healthcare"}).json()
    assert (series["deals"], len(series["quarters"])) == (62, 39)


def test_groups_of_the_recent_book(client):
    groups = client.get("/api/benchmark/groups", params={"metric": "leverage", "by": "sector"}).json()
    assert (groups["by"], groups["min_peers"], groups["recent"]["deals"], groups["book"]["reporting"]) == ("sector", 10, 64, 55)
    assert {g["name"] for g in groups["groups"] if g["enough_peers"]} == {"Healthcare", "Financials & Real Estate"}


def test_groups_with_a_filter_cover_only_the_filtered_deals(client):
    groups = client.get("/api/benchmark/groups", params={"metric": "leverage", "by": "sector", "sector": "Healthcare"}).json()
    assert [g["name"] for g in groups["groups"]] == ["Healthcare"]
    assert groups["recent"]["deals"] == groups["groups"][0]["deals"] == 22


def test_two_metrics_deal_by_deal(client):
    pair = client.get("/api/benchmark/pair", params={"x": "leverage", "y": "margin_bps"}).json()
    assert len(pair["points"]) == 55
    assert set(pair["points"][0]) == {"deal_id", "company", "sector", "x", "y"}
    assert pair["x_median"] == pytest.approx(4.62)


def test_coverage_per_year(client):
    coverage = client.get("/api/benchmark/coverage").json()
    assert (coverage["years"][0], coverage["years"][-1], sum(coverage["rows"])) == (2015, 2026, BOOK_ROWS)
    assert [m["metric"] for m in coverage["metrics"]][:2] == ["leverage", "ltv"]


@pytest.mark.parametrize("path, params", [
    ("/api/benchmark", {"metric": "bogus"}),
    ("/api/benchmark/groups", {"metric": "leverage", "by": "company"}),       # only the filter columns can group
    ("/api/benchmark/pair", {"x": "leverage", "y": "bogus"}),
])
def test_a_metric_or_grouping_that_does_not_exist_is_refused(client, path, params):
    assert client.get(path, params=params).status_code == 422


def test_a_selection_with_no_deals_is_an_empty_answer_not_an_error(client):
    nowhere = {"country": "Nowhere"}
    assert client.get("/api/benchmark", params=nowhere).json()["quarters"] == []
    assert client.get("/api/benchmark/groups", params=nowhere).json()["groups"] == []
    assert client.get("/api/benchmark/pair", params=nowhere).json()["points"] == []
    assert client.get("/api/benchmark/coverage", params=nowhere).json()["years"] == []


# --- scoring: Case 1, a clean file --------------------------------------------------------------------

def test_a_clean_file_is_scored_and_both_deals_can_be_added(client, clean_text):
    review = upload(client, "clean.csv", clean_text).json()
    assert (review["total"], review["rejected"], len(review["addable"]), review["source"]) == (2, 0, 2, "clean.csv")
    assert review["can_add"] and review["issues"] == []
    assert review["rules"] == {"min_peers": 10, "extreme_percent": 90}


def test_a_score_states_who_the_deal_was_compared_with(client, clean_text):
    """Trust needs the cohort: which deals, from which quarters, how many, and whether that is enough."""
    deal = upload(client, "clean.csv", clean_text).json()["results"][0]
    assert deal["sector_peers"] == {"deals": 6, "first_quarter": "2025-09-30", "last_quarter": "2026-06-30"}
    assert deal["book"]["deals"] == 64
    assert deal["few_sector_peers"] is True


def test_a_score_gives_the_value_its_unit_the_range_and_the_position_in_both_groups(client, clean_text):
    leverage = metric(upload(client, "clean.csv", clean_text).json(), "N001", "leverage")
    assert (leverage["value"], leverage["median"], leverage["lowest"], leverage["highest"]) == ("6.66x", "3.31x", "2.82x", "8.93x")
    assert leverage["in_sector"] == {"peers": 5, "below": 4, "above": 1, "percent_below": 80}
    assert leverage["in_book"]["percent_below"] == 82


def test_a_reading_says_whether_high_or_low_is_good_and_what_it_rests_on(client, clean_text):
    margin = metric(upload(client, "clean.csv", clean_text).json(), "N001", "margin_bps")
    assert (margin["reading"], margin["tone"], margin["basis"]) == ("Low: less return", "bad", "book")


def test_thresholds_sent_by_the_screen_change_the_readings(client, clean_text):
    review = upload(client, "clean.csv", clean_text, min_peers=5, extreme_percent=80).json()
    leverage = metric(review, "N001", "leverage")
    assert review["rules"] == {"min_peers": 5, "extreme_percent": 80}
    assert (leverage["reading"], leverage["tone"], leverage["basis"]) == ("High: more risk", "bad", "sector")
    assert review["results"][0]["few_sector_peers"] is False


def test_a_threshold_outside_its_range_is_refused(client, clean_text):
    assert upload(client, "clean.csv", clean_text, extreme_percent=10).status_code == 422


def test_a_typed_in_deal_is_scored_but_cannot_be_added(client):
    review = client.post("/api/scores/deal", json={"sector": "Healthcare", "leverage": "9.5", "margin_bps": 450, "ltv": ""}).json()
    assert (review["can_add"], review["addable"]) == (False, [])
    assert review["results"][0]["deal_id"] == "new deal"
    assert review["results"][0]["sector_peers"]["deals"] == 22
    assert metric(review, "new deal", "leverage")["reading"] == "High: more risk"
    assert metric(review, "new deal", "ltv")["value"] == "-"                        # a blank is "not reported"


def test_a_typed_in_deal_with_bad_values_is_reported_not_a_crash(client):
    response = client.post("/api/scores/deal", json={"sector": "Nope", "leverage": "abc"})
    assert response.status_code == 200
    assert response.json()["rejected"] == 1
    assert {issue["column"] for issue in response.json()["issues"]} == {"sector", "leverage"}


# --- scoring: Case 2, a messy file --------------------------------------------------------------------

def test_a_messy_file_is_reported_line_by_line_and_nothing_can_be_added(client, messy_text):
    review = upload(client, "messy.csv", messy_text).json()
    assert (review["total"], review["rejected"], review["addable"]) == (4, 4, [])
    assert [(i["line"], i["column"], i["level"]) for i in review["issues"]] == [
        (2, "gross_irr", "error"), (2, "ltv", "warning"), (3, "sector", "error"),
        (4, "deal_id + quarter", "error"), (5, "deal_id + quarter", "error")]
    assert review["issues"][0]["value"] == "6.3%" and "0.063" in review["issues"][0]["message"]


def test_only_the_bad_rows_of_a_file_are_left_out(client, mixed_text):
    review = upload(client, "mixed.csv", mixed_text).json()
    assert (review["total"], review["rejected"], len(review["addable"]), review["addable_with_warnings"]) == (7, 4, 3, 1)


def test_a_badly_shaped_deal_id_is_reported_with_the_rule(client, clean_text):
    review = upload(client, "shape.csv", clean_text.replace("N001", "N-001").replace("N002", "12345")).json()
    assert review["rejected"] == 2
    assert all(i["column"] == "deal_id" and "one letter followed by at least 3 digits" in i["message"] for i in review["issues"])


# --- adding to the benchmark --------------------------------------------------------------------------

def test_the_history_starts_empty(client):
    assert client.get("/api/contributions").json() == []


def test_an_add_is_recorded_and_a_row_with_a_warning_stays_out_unless_asked_for(client, store, mixed_text):
    review = upload(client, "mixed.csv", mixed_text).json()

    added = add(client, review["addable"], source=review["source"]).json()["contribution"]
    assert (added["rows_added"], added["source"], added["undone_at"]) == (2, "mixed.csv", None)
    assert added["created_at"].endswith("Z")                                        # times are UTC
    assert len(store.load()) == BOOK_ROWS + 2

    again = upload(client, "mixed.csv", mixed_text).json()                          # the same file, scored again
    assert (again["already_in_benchmark"], len(again["addable"])) == (2, 1)
    assert [deal["in_benchmark"] for deal in again["results"]] == [True, True, False]

    with_warning = add(client, again["addable"], include_warnings=True, source="mixed.csv").json()["contribution"]
    assert with_warning["rows_added"] == 1
    assert len(store.load()) == BOOK_ROWS + 3


def test_sending_the_same_rows_twice_adds_nothing_and_says_why(client, store, addable):
    add(client, addable)
    replay = add(client, addable).json()
    assert replay["contribution"] is None
    assert [(s["deal_id"], s["quarter"], s["reason"], s["differences"]) for s in replay["skipped"]] == [
        ("N001", QUARTER, "identical", []), ("N002", QUARTER, "identical", [])]
    assert len(store.load()) == BOOK_ROWS + 2
    assert len(client.get("/api/contributions").json()) == 1


def test_different_figures_for_a_stored_deal_are_not_added_and_the_columns_are_named(client, addable):
    add(client, addable)
    conflict = add(client, [dict(addable[0], leverage=9.99, covenant=None)]).json()
    assert conflict["contribution"] is None
    assert conflict["skipped"][0]["reason"] == "different"
    assert conflict["skipped"][0]["differences"] == [{"column": "leverage", "stored": 6.66, "submitted": 9.99},
                                                    {"column": "covenant", "stored": "Full", "submitted": None}]


def test_a_stored_deal_with_different_figures_is_flagged_at_scoring_before_anyone_adds(client, addable, clean_text):
    add(client, addable)
    review = upload(client, "changed.csv", clean_text.replace("N001", "n001").replace(",6.66,", ",9.99,")).json()
    first, second = review["results"]
    assert (first["deal_id"], first["in_benchmark"]) == ("N001", True)
    assert first["differs_from_stored"] == [{"column": "leverage", "stored": 6.66, "submitted": 9.99}]
    assert (second["in_benchmark"], second["differs_from_stored"]) == (True, [])
    assert review["addable"] == []


def test_an_id_typed_in_lower_case_with_spaces_is_the_same_deal(client, store, addable):
    add(client, addable)
    again = add(client, [dict(addable[0], deal_id=" n001 ")]).json()
    assert again["contribution"] is None
    assert (again["skipped"][0]["deal_id"], again["skipped"][0]["reason"]) == ("N001", "identical")
    assert len(store.load()) == BOOK_ROWS + 2


def test_rows_are_checked_again_when_they_come_back_so_an_edited_row_cannot_slip_in(client, store, addable):
    """The client is not trusted: only the row that still passes every rule is added."""
    good = addable[0]
    sent = [dict(good, deal_id="N007"), dict(good, deal_id="N008", sector="Nope"), dict(good, deal_id="N-009"), {"junk": 1}]
    assert add(client, sent).json()["contribution"]["rows_added"] == 1
    assert len(store.load()) == BOOK_ROWS + 1


@pytest.mark.parametrize("body", [
    {"rows": "nope"},
    {},
    {"rows": [], "source": "x" * 201},          # a file name longer than the history can hold
    {"rows": ["text"]},                         # a row that is not an object
])
def test_a_malformed_add_is_refused_and_adds_nothing(client, store, body):
    assert client.post("/api/contributions", json=body).status_code == 422
    assert len(store.load()) == BOOK_ROWS


# --- history and undo ---------------------------------------------------------------------------------

def test_the_history_is_newest_first(client, addable):
    first = add(client, addable).json()["contribution"]
    second = add(client, [dict(addable[0], deal_id="N050")]).json()["contribution"]
    assert [c["id"] for c in client.get("/api/contributions").json()] == [second["id"], first["id"]]


def test_undo_takes_the_rows_back_out_and_keeps_the_record(client, store, addable):
    contribution = add(client, addable).json()["contribution"]

    undone = client.post(f"/api/contributions/{contribution['id']}/undo")
    assert undone.status_code == 200 and undone.json()["undone_at"] is not None
    assert len(store.load()) == BOOK_ROWS
    assert [c["undone_at"] is not None for c in client.get("/api/contributions").json()] == [True]

    again = client.post(f"/api/contributions/{contribution['id']}/undo")            # a second click changes nothing
    assert again.json()["undone_at"] == undone.json()["undone_at"]


def test_undoing_a_contribution_that_does_not_exist_is_a_404_with_a_message(client):
    response = client.post("/api/contributions/99999/undo")
    assert (response.status_code, response.json()) == (404, {"detail": "There is no such contribution."})
