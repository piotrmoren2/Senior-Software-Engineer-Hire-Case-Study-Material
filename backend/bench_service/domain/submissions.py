"""What happens to a batch of deals someone submits: score what is valid, and decide what may join the benchmark."""
import math
from datetime import date

import pandas as pd
from pydantic import BaseModel

from bench_service.domain import analytics, scoring, validation
from bench_service.domain.schema import Deal, Difference, SkippedRow
from bench_service.domain.scoring import DealScore, ScoringRules
from bench_service.domain.validation import Issue


class Review(BaseModel):
    """Everything the score screen shows for one submission."""

    total: int                    # rows submitted
    rejected: int                 # rows left out because of an error
    issues: list[Issue]           # every error and warning found
    results: list[DealScore]      # a score for each valid row
    can_add: bool                 # False for a typed-in deal: it has no deal id or quarter
    addable: list[dict]           # valid rows not yet in the benchmark, to send back when adding
    addable_with_warnings: int    # how many of those carry a warning
    already_in_benchmark: int     # valid rows left out because their key is already there
    rules: ScoringRules           # the thresholds the readings were made with
    source: str | None = None     # the uploaded file's name


def review(result: validation.ParseResult, benchmark: pd.DataFrame, can_add: bool,
           rules: ScoringRules | None = None, source: str | None = None) -> Review:
    rules = rules or ScoringRules()
    new = validation.to_frame(result.rows)
    results = scoring.score_deals(new, benchmark, rules)
    addable, with_warnings, present = [], 0, 0
    if can_add:
        # strict: the three lists are one entry per accepted row. If they ever fell out of step, fail loudly, not quietly.
        for row, scored, stored in zip(result.accepted, results, analytics.stored_rows(new, benchmark, Deal.key), strict=True):
            if stored is not None:
                scored.in_benchmark = True
                scored.differs_from_stored = differences(row.item, stored)
                present += 1
                continue
            addable.append(row.item.model_dump(mode="json", by_alias=True))
            with_warnings += row.has_warning
    return Review(total=result.total, rejected=result.total - len(results), issues=result.issues, results=results,
                  can_add=can_add, addable=addable, addable_with_warnings=with_warnings,
                  already_in_benchmark=present, rules=rules, source=source)


def rows_to_add(records: list, include_warnings: bool) -> list[Deal]:
    """Check again the rows a client sends back before they are written. The client is not trusted."""
    result = validation.validate_records(records, Deal)
    return [row.item for row in result.accepted if include_warnings or not row.has_warning]


def explain_skipped(skipped: list[tuple[Deal, dict]]) -> list[SkippedRow]:
    """Say why each row was not added: the benchmark already holds it with the same figures, or with different ones."""
    explained = []
    for deal, stored in skipped:
        found = differences(deal, stored)
        explained.append(SkippedRow(deal_id=deal.deal_id, quarter=deal.quarter.isoformat(),
                                    reason="different" if found else "identical", differences=found))
    return explained


def differences(deal: Deal, stored: dict) -> list[Difference]:
    """The columns where a submitted deal and the row stored under the same key disagree."""
    submitted = deal.model_dump(mode="json", by_alias=True)
    found = []
    for column, mine in submitted.items():
        theirs = _plain(stored.get(column))
        if not _same(mine, theirs):
            found.append(Difference(column=column, stored=theirs, submitted=mine))
    return found


def _plain(value):
    """A stored value in the same plain form a submitted one has: no NaN, no date objects, no numpy types."""
    if value is None or (isinstance(value, float) and math.isnan(value)):
        return None
    if isinstance(value, date):
        return value.isoformat()
    if hasattr(value, "item"):      # a numpy number
        return value.item()
    return value


def _same(a, b) -> bool:
    if a is None or b is None:
        return a is None and b is None
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return math.isclose(a, b, rel_tol=1e-9, abs_tol=1e-12)
    return a == b
