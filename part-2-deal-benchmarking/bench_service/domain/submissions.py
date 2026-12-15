"""What happens to a batch of deals someone submits: score what is valid, and decide what may join the benchmark."""
import json
from dataclasses import dataclass

import pandas as pd

from bench_service.domain import analytics, scoring, validation
from bench_service.domain.schema import Deal


@dataclass
class Review:
    """Everything the score page shows for one submission."""

    total: int                    # rows submitted
    issues: list                  # every error and warning found
    results: list                 # a scoring.DealScore for each valid row
    can_add: bool                 # False for typed-in deals: they have no deal id or quarter
    addable: list                 # valid rows not yet in the benchmark, as plain dicts
    addable_with_warnings: int    # how many of those carry a warning
    already_in_benchmark: int     # valid rows left out because their key is already there

    @property
    def rejected(self) -> int:
        return self.total - len(self.results)

    @property
    def addable_without_warnings(self) -> int:
        return len(self.addable) - self.addable_with_warnings

    @property
    def payload(self) -> str:
        """The addable rows as JSON, for the page to send back when the user clicks add."""
        return json.dumps(self.addable)


def review(result: validation.ParseResult, benchmark: pd.DataFrame, can_add: bool) -> Review:
    new = validation.to_frame(result.rows)
    results = scoring.score_deals(new, benchmark)
    addable, with_warnings, present = [], 0, 0
    if can_add:
        in_benchmark = analytics.keys_in_benchmark(new, benchmark, Deal.key)
        for row, scored, already_there in zip(result.accepted, results, in_benchmark):
            scored.in_benchmark = already_there
            if already_there:
                present += 1
                continue
            addable.append(row.item.model_dump(mode="json", by_alias=True))
            with_warnings += row.has_warning
    return Review(result.total, result.issues, results, can_add, addable, with_warnings, present)


def rows_to_add(payload: str, include_warnings: bool) -> list[Deal]:
    """Check again the rows the page sends back, because a page can be edited. Raises ValueError if unreadable."""
    records = json.loads(payload)
    if not isinstance(records, list):
        raise ValueError("payload is not a list of rows")
    result = validation.validate_records(records, Deal)
    return [row.item for row in result.accepted if include_warnings or not row.has_warning]
