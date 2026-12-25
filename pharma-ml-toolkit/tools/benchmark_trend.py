"""Record each benchmark run and flag regressions against recent history.

``benchmark_core.py`` compares a single run against a committed baseline.
This helper keeps a rolling history (JSONL) of every run so a slow drift that
stays under the single-run tolerance still shows up as a trend.  It reuses
``benchmark_core._measure`` so the numbers match the gate exactly.

Usage::

    python tools/benchmark_trend.py            # record + report
    python tools/benchmark_trend.py --check    # exit 1 on a trend regression
"""
from __future__ import annotations

import argparse
import json
import statistics
import sys
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
HISTORY = HERE / "benchmark_history.jsonl"
WINDOW = 10
TOLERANCE = 2.0


def _load_history() -> list[dict]:
    if not HISTORY.exists():
        return []
    rows: list[dict] = []
    for line in HISTORY.read_text().splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            rows.append(json.loads(line))
        except json.JSONDecodeError:
            continue
    return rows


def main(check: bool = False) -> int:
    sys.path.insert(0, str(HERE))
    import benchmark_core

    results = benchmark_core._measure()
    for name, value in results.items():
        print(f"{name}: {value:.4f}s")

    rows = _load_history()
    window = rows[-WINDOW:]

    regressions: list[str] = []
    for name, value in results.items():
        past = [r["results"].get(name) for r in window if r.get("results", {}).get(name) is not None]
        if len(past) < 3:
            continue
        med = statistics.median(past)
        if med > 0 and value > med * TOLERANCE:
            regressions.append(
                f"{name}: {value:.4f}s vs rolling median {med:.4f}s ({value / med:.2f}x)"
            )

    record = {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "results": results,
        "manifest": benchmark_core.build_manifest(),
    }
    with HISTORY.open("a") as fh:
        fh.write(json.dumps(record) + "\n")

    if regressions:
        print("benchmark trend regression:", file=sys.stderr)
        for line in regressions:
            print("  " + line, file=sys.stderr)
        if check:
            return 1
    else:
        print("benchmark trend: OK")
    return 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    raise SystemExit(main(check=args.check))