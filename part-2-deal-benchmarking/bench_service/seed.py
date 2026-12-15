"""Load the starting book into the database.

    python -m bench_service.seed            seed an empty benchmark from data/benchmark.csv
    python -m bench_service.seed --reset    wipe the benchmark and its history, then seed

The seed file goes through the same Deal class as any upload, so a bad seed is refused, not loaded.
"""
import sys

from bench_service.domain import validation
from bench_service.domain.schema import Deal
from bench_service.infrastructure.config import SEED_PATH
from bench_service.infrastructure.dependencies import get_store


def main(argv: list) -> int:
    store = get_store()
    result = validation.read_csv(SEED_PATH.read_text(encoding="utf-8-sig"), Deal)
    if result.errors:
        for issue in result.errors[:20]:
            print(f"line {issue.line}, {issue.column}: {issue.value!r} {issue.message}")
        print(f"{SEED_PATH.name} has {len(result.errors)} error(s). Nothing was loaded.")
        return 1
    if "--reset" in argv:
        store.reset()
    loaded = store.seed(result.rows)
    print(f"Seeded {loaded} rows from {SEED_PATH.name}." if loaded else "The benchmark already has rows. Nothing was loaded.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
