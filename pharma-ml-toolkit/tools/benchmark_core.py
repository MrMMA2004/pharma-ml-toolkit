"""Print timings for a few core operations and gate on regressions.

The timings are compared against ``tools/benchmark_baseline.json``.  A run
that beats the baseline by more than the tolerance exits non-zero, so the
lane fails instead of merely printing numbers.  When no baseline exists
yet, the run writes one and exits zero.

The tolerance is generous on purpose: these are micro-benchmarks whose
absolute timings depend heavily on the machine (CI runner vs. a local
sandbox vs. a loaded laptop).  A tight multiplier made the lane
permanently red on slower hosts, so the gate now only catches a real
regression (several times slower than the recorded baseline) rather than
ordinary environment variance.  The measurement is also stabilised with a
warm-up run and a median over several repeats.

A benchmark manifest records the protocol constants and the environment
(platform, package versions, optional ``PHARMAML_GIT_REVISION``) beside a
new baseline and in every ``benchmark_trend.py`` history row, so a timing
can be tied to how and where it was measured.
"""

from __future__ import annotations

import copy
import json
import os
import platform
import statistics
import sys
import time
from datetime import datetime, timezone
from importlib import metadata
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier

BASELINE = Path(__file__).resolve().parent / "benchmark_baseline.json"
# A run must be more than this much slower than the baseline to fail.
# Kept generous: absolute timings vary several-fold across hosts, and the
# baseline may have been recorded in a different environment (e.g. a
# sandbox).  Only a large regression should turn this lane red.
TOLERANCE = 3.0
REPEATS = 5

#: The measurement protocol a timing belongs to.  The static legacy
#: ``benchmark_baseline.manifest.json`` pins the same protocol for the
#: committed baseline; new baselines and trend rows carry a full manifest.
PROTOCOL = {
    "repeats": REPEATS,
    "tolerance": TOLERANCE,
    "warmup": True,
    "operations": {
        "pandas describe 2000x20": {
            "rows": 2000,
            "columns": 20,
            "seed": 0,
        },
        "rf fit 2000x20": {
            "rows": 2000,
            "columns": 20,
            "seed": 0,
            "n_estimators": 50,
            "random_state": 0,
        },
    },
}

MANIFEST_SCHEMA = "pharmaml-benchmark/1"
_MANIFEST_PACKAGES = ("numpy", "pandas", "scikit-learn", "scipy", "pharmaml")


def _package_version(name: str) -> str:
    try:
        return metadata.version(name)
    except metadata.PackageNotFoundError:
        return ""


def companion_manifest_path(path: Path | None = None) -> Path:
    """The manifest path beside a baseline (``<stem>.manifest.json``)."""
    target = Path(path) if path is not None else BASELINE
    return target.with_name(f"{target.stem}.manifest.json")


def build_manifest() -> dict:
    """Describe the environment and protocol for one benchmark run."""
    return {
        "schema": MANIFEST_SCHEMA,
        "created": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "platform": {
            "python": sys.version.split()[0],
            "implementation": platform.python_implementation(),
            "machine": platform.machine(),
            "system": platform.system(),
            "release": platform.release(),
        },
        "packages": {
            name: _package_version(name) for name in _MANIFEST_PACKAGES
        },
        "git_revision": os.environ.get("PHARMAML_GIT_REVISION") or None,
        "protocol": copy.deepcopy(PROTOCOL),
    }


def _measure_once() -> dict[str, float]:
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


def _measure() -> dict[str, float]:
    # Warm up so import/caching effects do not dominate the first sample.
    _measure_once()
    samples: dict[str, list[float]] = {name: [] for name in _measure_once()}
    for _ in range(REPEATS):
        for name, value in _measure_once().items():
            samples[name].append(value)
    return {name: statistics.median(values) for name, values in samples.items()}


def main() -> int:
    results = _measure()
    for name, value in results.items():
        print(f"{name}: {value:.4f}s")

    if not BASELINE.exists():
        BASELINE.write_text(json.dumps(results, indent=2) + "\n")
        manifest = build_manifest()
        manifest["baseline_file"] = BASELINE.name
        manifest["results"] = results
        companion = companion_manifest_path(BASELINE)
        companion.write_text(
            json.dumps(manifest, indent=2, sort_keys=True) + "\n",
            encoding="utf-8",
        )
        print(f"no baseline found; wrote {BASELINE} and {companion}")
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
