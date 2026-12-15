"""Read and append access to the benchmark CSV.

The file is the single source of truth. Nothing is cached in memory, so every
read sees what is on disk, and a contribution appends rows without rewriting
the ones already there.
"""
import threading
from pathlib import Path

import pandas as pd


class BenchmarkStore:
    def __init__(self, path):
        self.path = Path(path)
        # Guards this process only. Two server processes writing at the same
        # time are not protected from each other.
        self._lock = threading.Lock()

    def load(self) -> pd.DataFrame:
        """Return the benchmark as it is on disk right now."""
        with self._lock:
            return pd.read_csv(self.path)

    def append(self, rows: pd.DataFrame) -> int:
        """Add rows to the end of the file and return how many were added.

        Columns the file has but ``rows`` lacks are left blank. Columns the file
        does not have are refused, because the benchmark schema is fixed.
        """
        with self._lock:
            columns = pd.read_csv(self.path, nrows=0).columns
            unknown = [c for c in rows.columns if c not in columns]
            if unknown:
                raise ValueError(f"Columns not in the benchmark schema: {unknown}")

            # Match the file's own line ending, and make sure the first new row
            # starts on a fresh line.
            with open(self.path, "rb") as f:
                newline = "\r\n" if f.readline().endswith(b"\r\n") else "\n"
                f.seek(-1, 2)
                ends_with_newline = f.read(1) == b"\n"

            with open(self.path, "a", newline="", encoding="utf-8") as f:
                if not ends_with_newline:
                    f.write(newline)
                rows.reindex(columns=columns).to_csv(f, header=False, index=False, lineterminator=newline)
        return len(rows)
