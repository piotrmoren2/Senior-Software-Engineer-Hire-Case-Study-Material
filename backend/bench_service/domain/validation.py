"""Turn rows of text into objects of any Pydantic class, and report every problem by line and column.

Generic: nothing here knows what a deal is. The class passed in decides the columns, their types
and allowed values, the usual ranges (``Plausible``) and which columns identify a row (``key``).

A bad row is left out and reported. It never stops the rows around it.
"""
import csv
import io
from collections import defaultdict
from dataclasses import dataclass, field
from typing import Generic, TypeVar

import pandas as pd
from pydantic import BaseModel, ValidationError

T = TypeVar("T", bound=BaseModel)

ERROR = "error"      # the row is left out
WARNING = "warning"  # the row is kept, but someone should look at it


@dataclass(frozen=True)
class Plausible:
    """Put on a field to say which values are usual. Anything outside is a warning, not an error."""

    low: float
    high: float
    hint: str = ""


@dataclass(frozen=True)
class Issue:
    line: int | None      # line in the file (the header is line 1); None when there is no file line to point at
    column: str | None
    value: object
    message: str
    level: str


@dataclass(frozen=True)
class Row(Generic[T]):
    """A row that passed."""

    line: int | None
    item: T
    has_warning: bool


@dataclass
class ParseResult(Generic[T]):
    accepted: list[Row[T]] = field(default_factory=list)
    issues: list[Issue] = field(default_factory=list)
    total: int = 0        # rows read, good or bad

    @property
    def rows(self) -> list[T]:
        return [row.item for row in self.accepted]

    @property
    def errors(self) -> list[Issue]:
        return [i for i in self.issues if i.level == ERROR]

    @property
    def warnings(self) -> list[Issue]:
        return [i for i in self.issues if i.level == WARNING]


def read_csv(text: str, model: type[T]) -> ParseResult[T]:
    """Read CSV text into ``model`` objects. Never raises on bad data: problems come back as issues."""
    reader = csv.DictReader(io.StringIO(text, newline=""))
    header = [h.strip() for h in (reader.fieldnames or []) if h is not None]
    if not header:
        return ParseResult(issues=[Issue(None, None, None, "the file is empty", ERROR)])
    reader.fieldnames = header

    columns = _columns(model)
    issues = [Issue(None, c, None, "is not a column in the schema, so it was ignored", WARNING)
              for c in header if c not in columns]
    missing = [c for c, (_, info) in columns.items() if info.is_required() and c not in header]
    if missing:
        issues += [Issue(None, c, None, "required column is missing from the file", ERROR) for c in missing]
        return ParseResult(issues=issues)

    records, lines, overlong = [], [], 0
    for record in reader:
        if None in record:  # more values than the header has columns: every value after the extra one is shifted
            issues.append(Issue(reader.line_num, None, None,
                                "has more values than the header has columns (a comma inside a value?)", ERROR))
            overlong += 1
            continue
        records.append(record)
        lines.append(reader.line_num)

    result = validate_records(records, model, lines)
    result.total += overlong
    result.issues = _in_file_order(issues + result.issues)
    return result


def validate_records(records: list, model: type[T], lines: list | None = None) -> ParseResult[T]:
    """Check plain dicts against ``model``. ``lines`` gives each record's line number, when there is one."""
    result = ParseResult()
    passed = []
    for position, record in enumerate(records):
        result.total += 1
        line = lines[position] if lines else None
        if not isinstance(record, dict):
            result.issues.append(Issue(line, None, None, "is not a row", ERROR))
            continue
        values = _clean(record)
        try:
            item = model.model_validate(values)
        except ValidationError as e:
            failed = set()
            for err in e.errors():
                column = err["loc"][0] if err["loc"] else None
                failed.add(column)
                result.issues.append(Issue(line, column, values.get(column), _message(err, values.get(column)), ERROR))
            # Still report unusual values in the columns that did parse, so one upload shows everything.
            parsed = {c: _as_number(v) for c, v in values.items() if c not in failed}
            result.issues += _range_warnings(model, line, lambda column, attr, parsed=parsed: parsed.get(column))
            continue
        warnings = _range_warnings(model, line, lambda column, attr, item=item: getattr(item, attr))
        result.issues += warnings
        passed.append(Row(line, item, bool(warnings)))

    result.accepted = _drop_repeated_keys(passed, model, result.issues)
    result.issues = _in_file_order(result.issues)
    return result


def decode(raw: bytes) -> str:
    """Bytes of an uploaded file as text. UTF-8 first; Excel on Windows often saves CSV as cp1252."""
    try:
        return raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        return raw.decode("cp1252", errors="replace")


def to_frame(rows: list) -> pd.DataFrame:
    """Validated objects as a DataFrame, with the same column names as the file."""
    return pd.DataFrame([row.model_dump(mode="json", by_alias=True) for row in rows])


def _columns(model) -> dict:
    """Column name -> (attribute name, field). A column is named by the field's alias when it has one."""
    return {(info.alias or name): (name, info) for name, info in model.model_fields.items()}


def _clean(record: dict) -> dict:
    """Trim text, and drop blanks (and NaN, pandas' blank) so that a blank means 'not given'."""
    values = {}
    for name, value in record.items():
        if isinstance(value, str):
            value = value.strip()
        is_nan = isinstance(value, float) and value != value
        if name is not None and value is not None and value != "" and not is_nan:
            values[name] = value
    return values


def _as_number(value):
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _message(err: dict, raw) -> str:
    kind = err["type"]
    if kind == "missing":
        return "is required"
    if kind in ("float_parsing", "int_parsing"):
        if isinstance(raw, str) and raw.endswith("%") and _as_number(raw[:-1]) is not None:
            return f"is a percentage. This column expects a decimal, so {raw} is written {float(raw[:-1]) / 100:g}"
        return "is not a number"
    if kind == "enum":
        return f"is not one of: {err['ctx']['expected']}"
    if kind.startswith("date"):
        return "is not a date written as YYYY-MM-DD"
    text = err["msg"]
    for prefix in ("Value error, ", "Input "):
        if text.startswith(prefix):
            text = text[len(prefix):]
    return text


def _range_warnings(model, line, value_of) -> list:
    found = []
    for column, (attr, info) in _columns(model).items():
        for meta in info.metadata:
            if isinstance(meta, Plausible):
                value = value_of(column, attr)
                if value is not None and not meta.low <= value <= meta.high:
                    text = f"is outside the usual range of {meta.low:g} to {meta.high:g}. {meta.hint}".strip()
                    found.append(Issue(line, column, value, text, WARNING))
    return found


def _drop_repeated_keys(passed: list, model, issues: list) -> list:
    """Within one batch a key may appear once. Exact copies collapse to the first; conflicting rows all go."""
    key = getattr(model, "key", ())
    if not key:
        return passed
    label = " + ".join(key)
    groups = defaultdict(list)
    for row in passed:
        groups[tuple(getattr(row.item, k) for k in key)].append(row)

    kept = []
    for row in passed:
        group = groups[tuple(getattr(row.item, k) for k in key)]
        first = group[0]
        if len(group) == 1:
            kept.append(row)
            continue
        shown = " / ".join(str(getattr(row.item, k)) for k in key)
        differing = sorted({column for other in group for column, (attr, _) in _columns(model).items()
                            if getattr(other.item, attr) != getattr(first.item, attr)})
        if not differing:
            if row is first:
                kept.append(row)
            else:
                issues.append(Issue(row.line, label, shown, f"is an exact copy of line {first.line}", ERROR))
        else:
            others = ", ".join(str(other.line) for other in group if other is not row)
            issues.append(Issue(row.line, label, shown,
                                f"appears more than once (also line {others}) with different {', '.join(differing)}", ERROR))
    return kept


def _in_file_order(issues: list) -> list:
    """Whole-file issues first, then by line. Stable, so a row's errors stay ahead of its warnings."""
    return sorted(issues, key=lambda i: (i.line is not None, i.line or 0))
