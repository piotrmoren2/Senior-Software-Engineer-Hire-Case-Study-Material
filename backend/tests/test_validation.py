"""Reading deals from a file or a form: what is accepted, what is refused and why, and what only earns a warning."""
import json

import pytest

from bench_service.domain import validation
from bench_service.domain.schema import Deal, ScoringInput


def read(text: str):
    return validation.read_csv(text, Deal)


# --- the three files the exercise came with ---------------------------------------------------------

def test_a_clean_file_is_accepted_whole(clean_text):
    result = read(clean_text)
    assert (result.total, len(result.rows), result.issues) == (2, 2, [])


def test_the_starting_book_passes_the_same_rules_as_an_upload(seed_rows):
    assert len(seed_rows) == 2351


def test_accepted_rows_become_a_table_with_the_files_own_column_names(clean_text):
    frame = validation.to_frame(read(clean_text).rows)
    assert "yield" in frame.columns and "yield_" not in frame.columns     # "yield" is a Python keyword
    assert frame.loc[0, "quarter"] == "2026-09-30"
    assert frame.loc[0, "sector"] == "Business Services"


def test_no_row_of_the_messy_sample_is_accepted(messy_text):
    result = read(messy_text)
    assert result.total == 4
    assert result.rows == []


def test_every_problem_in_the_messy_sample_is_reported_in_file_order(messy_text):
    found = [(issue.line, issue.column, issue.level) for issue in read(messy_text).issues]
    assert found == [(2, "gross_irr", "error"), (2, "ltv", "warning"), (3, "sector", "error"),
                     (4, "deal_id + quarter", "error"), (5, "deal_id + quarter", "error")]


def test_a_percentage_typed_as_text_is_refused_with_the_decimal_to_type_instead(messy_text):
    issue = next(i for i in read(messy_text).errors if i.column == "gross_irr")
    assert issue.value == "6.3%"
    assert "0.063" in issue.message


def test_a_value_outside_the_usual_range_is_a_warning_on_the_same_pass(messy_text):
    """LTV 24.4 is almost certainly 0.244 typed in the wrong unit. It is reported together with the row's error."""
    assert any(i.line == 2 and i.column == "ltv" for i in read(messy_text).warnings)


def test_a_blank_required_value_is_called_required(messy_text):
    issue = next(i for i in read(messy_text).errors if i.column == "sector")
    assert (issue.line, issue.message) == (3, "is required")


def test_two_rows_for_one_deal_and_quarter_with_different_figures_are_both_refused(messy_text):
    """Neither row can be trusted over the other, so neither is kept. The message names the column that differs."""
    clashes = [i for i in read(messy_text).errors if i.column == "deal_id + quarter"]
    assert len(clashes) == 2
    assert all("leverage" in issue.message for issue in clashes)


# --- the shape of a file ----------------------------------------------------------------------------

def test_an_exact_copy_of_a_row_is_dropped_and_the_first_is_kept(clean_text):
    head, first, _ = clean_text.splitlines()
    result = read(f"{head}\n{first}\n{first}\n")
    assert len(result.rows) == 1
    assert len(result.errors) == 1
    assert "exact copy of line 2" in result.errors[0].message


def test_a_missing_required_column_stops_the_whole_file(clean_text):
    result = read(clean_text.replace("deal_id,", "id,", 1))
    assert result.rows == []
    assert any(i.column == "deal_id" and "missing from the file" in i.message for i in result.errors)


def test_a_column_the_tool_does_not_know_is_ignored_with_a_warning(clean_text):
    lines = clean_text.splitlines()
    result = read("\n".join([lines[0] + ",notes", *(line + ",hello" for line in lines[1:])]) + "\n")
    assert len(result.rows) == 2
    assert any(i.column == "notes" for i in result.warnings)


def test_an_unquoted_comma_inside_a_value_is_reported_not_misread(clean_text):
    result = read(clean_text.replace("Rosdane Solutions", "Rosdane, Solutions"))
    assert len(result.rows) == 1
    assert any("more values than the header" in i.message for i in result.errors)


def test_a_quoted_comma_inside_a_value_is_fine(clean_text):
    result = read(clean_text.replace("Rosdane Solutions", '"Rosdane, Solutions"'))
    assert len(result.rows) == 2
    assert result.rows[0].company == "Rosdane, Solutions"


def test_an_empty_file_says_so():
    result = read("")
    assert result.rows == []
    assert result.errors[0].message == "the file is empty"


def test_a_file_with_only_a_header_holds_no_rows_and_no_problems(clean_text):
    result = read(clean_text.splitlines()[0] + "\n")
    assert (result.total, result.rows, result.issues) == (0, [], [])


def test_a_file_saved_by_excel_is_read_whichever_way_it_was_encoded():
    assert validation.decode("deal_id\nCafé".encode("utf-8-sig")) == "deal_id\nCafé"     # UTF-8 with a byte-order mark
    assert validation.decode("deal_id\nCafé".encode("cp1252")) == "deal_id\nCafé"        # the Windows default


# --- one value at a time ----------------------------------------------------------------------------

@pytest.mark.parametrize("old, new, column, said", [
    ("2026-09-30", "2026-09-29", "quarter", "quarter-end"),
    ("2026-09-30", "30/09/2026", "quarter", "YYYY-MM-DD"),
    ("Fund D", "Fund Z", "fund", "Fund A"),                          # the message lists the funds that exist
    (",Full,3,", ",Full,7,", "risk_category", ""),                   # the scale is 1 to 5
    (",6.66,", ",nan,", "leverage", ""),                             # "nan" is not a number someone meant
    ("N001", "N-001", "deal_id", "one letter followed by at least 3 digits"),
])
def test_a_bad_value_is_refused_and_the_message_names_the_rule(clean_text, old, new, column, said):
    errors = read(clean_text.replace(old, new)).errors
    assert any(issue.column == column and said in issue.message for issue in errors)


def test_a_deal_id_is_stored_one_way_however_it_was_typed(clean_text):
    """Ids are matched as text. If "n001" and "N001" were kept apart, one deal could be added twice."""
    assert read(clean_text.replace("N001", " n001 ")).rows[0].deal_id == "N001"


# --- a deal typed into the form ---------------------------------------------------------------------

def test_a_blank_in_the_form_means_not_reported():
    typed = validation.validate_records([{"sector": "Healthcare", "leverage": "6.1", "ltv": "", "margin_bps": "450"}], ScoringInput)
    assert len(typed.rows) == 1
    assert (typed.rows[0].leverage, typed.rows[0].ltv) == (6.1, None)


def test_a_bad_number_in_the_form_is_reported_without_a_line_number():
    typed = validation.validate_records([{"sector": "Healthcare", "leverage": "abc"}], ScoringInput)
    assert typed.rows == []
    assert (typed.errors[0].line, typed.errors[0].message) == (None, "is not a number")


# --- rows that leave the API and come back to be added -----------------------------------------------

def test_rows_are_unchanged_by_the_trip_to_the_page_and_back(clean_text):
    """The score screen gets the valid rows as JSON and sends them back to be added. They are checked again on return."""
    rows = read(clean_text).rows
    sent = json.loads(json.dumps([row.model_dump(mode="json", by_alias=True) for row in rows]))
    again = validation.validate_records(sent, Deal)
    assert again.issues == []
    assert again.rows == rows


def test_a_blank_survives_being_held_in_a_table(clean_text):
    """A table holds a blank as NaN. Read back, it must be a blank again, not a refused number."""
    rows = read(clean_text).rows
    again = validation.validate_records(validation.to_frame(rows).to_dict("records"), Deal)
    assert again.issues == []
    assert len(again.rows) == 2


def test_an_accepted_row_remembers_that_it_carries_a_warning(clean_text):
    first, second = (row.model_dump(mode="json", by_alias=True) for row in read(clean_text).rows)
    checked = validation.validate_records([{**first, "ltv": 24.4}, second], Deal)
    assert [row.has_warning for row in checked.accepted] == [True, False]
