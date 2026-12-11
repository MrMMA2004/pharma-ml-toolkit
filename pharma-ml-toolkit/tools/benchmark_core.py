"""Print timings for a few core operations and gate on regressions.

The timings are compared against ``tools/benchmark_baseline.json``.  A run
that beats the baseline by more than the tolerance exits non-zero, so the
lane fails instead of merely printing numbers.  When no baseline exists
yet, the run writes one and exits zero.
"""

from __future__ import annotations

import json
import sys
import time
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier

BASELINE = Path(__file__).resolve().parent / "benchmark_baseline.json"
# A run must be more than this much slower than the baseline to fail.
TOLERANCE = 1.5


def _measure() -> dict[str, float]:
    rng = np.random.default_rng(0)
    X = rng.normal(size=(2000, 20))
    y = (X[:, 0] > 0).astype(int)
    df = pd.DataFrame(X, columns=[f"f{i}" for i in range(20)])

    t = time.perf_counter()
    df.describe()
    describe = time.perf_counter() - t

    t = time.perf_counter()
    RandomForestClassifier(n_estimators=50, random_state=0).fit(X, y)
    rf_fit = time.perf_counter() - t

    return {
        "pandas describe 2000x20": describe,
        "rf fit 2000x20": rf_fit,
    }


def main() -> int:
    results = _measure()
    for name, value in results.items():
        print(f"{name}: {value:.4f}s")

    if not BASELINE.exists():
        BASELINE.write_text(json.dumps(results, indent=2) + "\n")
        print(f"no baseline found; wrote {BASELINE}")
        return 0

    baseline = json.loads(BASELINE.read_text())
    regressions: list[str] = []
    for name, value in results.items():
        old = baseline.get(name)
        if old is None:
            continue
        if value > old * TOLERANCE:
            regressions.append(
                f"{name}: {value:.4f}s vs baseline {old:.4f}s "
                f"({value / old:.2f}x)"
            )

    if regressions:
        print("benchmark regression:", file=sys.stderr)
        for line in regressions:
            print("  " + line, file=sys.stderr)
        return 1
    print("benchmark: OK (within tolerance)")
    return 0


if __name__ == "__main__":  # pragma: no cover - CLI entry
    raise SystemExit(main())