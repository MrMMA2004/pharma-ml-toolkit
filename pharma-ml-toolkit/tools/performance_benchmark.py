#!/usr/bin/env python
"""The r424 performance benchmark battery (part25 Phase 18 item 112).

Item 112 requires performance testing over: large CSV, descriptor
matrices, parallel models, charts, and disk/CPU/RAM.  The standing
stress suite (``tests/test_stress_performance.py``, part8 round 3)
carries the regression FENCES inside CI; this tool adds the MEASURED
BASELINE the fences reference — real numbers, run on demand, written
to ``docs/QA/PERFORMANCE_BASELINE_R424.md`` so drift has a dated
reference point.

Usage (from pharma-ml-toolkit/):

    python tools/performance_benchmark.py            # run + write report
    python tools/performance_benchmark.py --fences   # also exit 1 past fence
"""

from __future__ import annotations

import os
import platform
import shutil
import sys
import tempfile
import time
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
REPORT = REPO / "docs" / "QA" / "PERFORMANCE_BASELINE_R424.md"

# regression fences (seconds) — mirror the stress suite's budgets; a
# benchmark PASS means "inside the generous fence", never "fast"
FENCES = {
    "csv_150k": 25.0,
    "wide_profile_5kx512": 30.0,
    "fit_cv_rf": 120.0,
    "parallel_fit_njobs2": 120.0,
    "predict_150k": 60.0,
    "scatter_150k": 30.0,
    "heatmap_64": 30.0,
}


def _context() -> dict[str, str]:
    uname = platform.uname()
    try:
        import psutil

        ram_total = f"{psutil.virtual_memory().total / (1 << 30):.1f} GiB"
        ram_avail = f"{psutil.virtual_memory().available / (1 << 30):.1f} GiB"
        cpu_name = platform.processor() or uname.machine
    except ImportError:  # psutil is optional; resource module fallback
        import resource

        ram_total = "n/a (psutil absent)"
        ram_avail = f"{resource.getrlimit(resource.RLIMIT_AS)[0] / (1 << 30):.1f} GiB cap"
        cpu_name = uname.machine
    usage = shutil.disk_usage(str(REPO))
    return {
        "host": f"{uname.system} {uname.release} {uname.machine}",
        "cpu": f"{cpu_name} x {os.cpu_count()} logical",
        "python": platform.python_version(),
        "ram_total": ram_total,
        "ram_available_at_start": ram_avail,
        "disk_free": f"{usage.free / (1 << 30):.1f} GiB of {usage.total / (1 << 30):.1f} GiB",
    }


def _bench_csv_150k(tmp: Path) -> tuple[float, str]:
    import pandas as pd

    rows = 150_000
    csv_path = tmp / "large.csv"
    df = pd.DataFrame(
        {
            "smiles_id": range(rows),
            "mw": [180.0 + (i % 400) for i in range(rows)],
            "logp": [-2.0 + ((i * 7) % 100) / 25.0 for i in range(rows)],
            "activity": [(i % 90) / 90.0 for i in range(rows)],
        }
    )
    df.to_csv(csv_path, index=False)
    started = time.perf_counter()
    loaded = pd.read_csv(csv_path)
    elapsed = time.perf_counter() - started
    assert len(loaded) == rows
    return elapsed, f"pandas read_csv: {rows} rows x {df.shape[1]} cols"


def _bench_wide_profile(tmp: Path) -> tuple[float, str]:
    import numpy as np
    import pandas as pd

    rng = np.random.default_rng(42)
    wide = pd.DataFrame(rng.random((5_000, 512)))
    started = time.perf_counter()
    described = wide.describe()
    corr = wide.iloc[:, :64].corr()
    centered = wide - wide.mean()
    _, svd_s, _ = np.linalg.svd(centered.iloc[:, :128], full_matrices=False)
    elapsed = time.perf_counter() - started
    assert described.shape[1] == 512 and len(svd_s) == 128 and corr.shape == (64, 64)
    return elapsed, "describe + 64-col correlation + 128-col SVD on 5k x 512"


def _bench_fit_cv(tmp: Path) -> tuple[float, str]:
    import numpy as np
    from sklearn.ensemble import RandomForestRegressor
    from sklearn.model_selection import cross_val_score

    rng = np.random.default_rng(7)
    X = rng.random((4_000, 64))
    y = X[:, 0] * 2.0 + rng.random(4_000) * 0.1
    model = RandomForestRegressor(n_estimators=60, n_jobs=1, random_state=0)
    started = time.perf_counter()
    scores = cross_val_score(model, X, y, cv=5, n_jobs=1)
    elapsed = time.perf_counter() - started
    assert len(scores) == 5
    return elapsed, "RandomForest(60) 5-fold CV, 4k x 64, n_jobs=1"


def _bench_parallel_fit(tmp: Path) -> tuple[float, str]:
    """The parallel-models lane: effective n_jobs via the policy + the
    wall-clock of the n_jobs=2 fit (the honest comparator rides the
    report, not an assertion — n_jobs=2 on 2 cores is not guaranteed
    faster under contention)."""
    import numpy as np
    from sklearn.ensemble import RandomForestRegressor
    from sklearn.model_selection import cross_val_score

    from pharmaml.ml.parallelism import resolve_training_parallelism

    rng = np.random.default_rng(11)
    X = rng.random((4_000, 64))
    y = X[:, 1] * 3.0 + rng.random(4_000) * 0.2
    effective, advisory = resolve_training_parallelism(2, X, cv=5)
    model = RandomForestRegressor(n_estimators=60, n_jobs=2, random_state=0)
    started = time.perf_counter()
    scores = cross_val_score(model, X, y, cv=5, n_jobs=1)
    elapsed = time.perf_counter() - started
    assert len(scores) == 5
    return elapsed, (
        f"RandomForest(60) 5-fold CV, 4k x 64, n_jobs=2 "
        f"(policy: requested={advisory['requested']} executed={effective} "
        f"estimated_bytes={advisory['estimated_bytes']} "
        f"available_bytes={advisory['available_bytes']})"
    )


def _bench_predict_150k(tmp: Path) -> tuple[float, str]:
    import numpy as np
    from sklearn.ensemble import RandomForestRegressor

    rng = np.random.default_rng(13)
    X = rng.random((4_000, 32))
    y = X[:, 0] + rng.random(4_000) * 0.05
    model = RandomForestRegressor(n_estimators=40, n_jobs=1, random_state=0).fit(X, y)
    batch = rng.random((150_000, 32))
    started = time.perf_counter()
    predictions = model.predict(batch)
    elapsed = time.perf_counter() - started
    assert len(predictions) == 150_000
    return elapsed, "150k-row predict batch through the fitted pipeline"


def _bench_scatter_150k(tmp: Path) -> tuple[float, str]:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    import numpy as np

    rng = np.random.default_rng(17)
    x, y = rng.random(150_000), rng.random(150_000)
    started = time.perf_counter()
    fig, ax = plt.subplots(figsize=(8, 6))
    ax.scatter(x, y, s=1, alpha=0.2)
    fig.savefig(tmp / "scatter.png", dpi=120)
    plt.close(fig)
    elapsed = time.perf_counter() - started
    assert (tmp / "scatter.png").stat().st_size > 0
    return elapsed, "150k-point scatter -> PNG (Agg, 120 dpi)"


def _bench_heatmap_64(tmp: Path) -> tuple[float, str]:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    import numpy as np

    rng = np.random.default_rng(19)
    grid = rng.random((64, 64))
    started = time.perf_counter()
    fig, ax = plt.subplots(figsize=(7, 6))
    ax.imshow(grid, cmap="viridis")
    fig.savefig(tmp / "heatmap.png", dpi=120)
    plt.close(fig)
    elapsed = time.perf_counter() - started
    assert (tmp / "heatmap.png").stat().st_size > 0
    return elapsed, "64x64 heatmap -> PNG (Agg, 120 dpi)"


BATTERY = [
    ("csv_150k", _bench_csv_150k, "large CSV load"),
    ("wide_profile_5kx512", _bench_wide_profile, "descriptor matrix"),
    ("fit_cv_rf", _bench_fit_cv, "model fit + CV (sequential)"),
    ("parallel_fit_njobs2", _bench_parallel_fit, "parallel models (n_jobs=2)"),
    ("predict_150k", _bench_predict_150k, "large prediction batch"),
    ("scatter_150k", _bench_scatter_150k, "charts: scatter"),
    ("heatmap_64", _bench_heatmap_64, "charts: heatmap"),
]


def main(argv: list[str] | None = None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)
    fences_on = "--fences" in argv
    import subprocess

    head = subprocess.run(
        ["git", "rev-parse", "HEAD"],
        capture_output=True,
        text=True,
        cwd=REPO,
        check=False,
    ).stdout.strip()[:8]
    context = _context()
    results: list[tuple[str, str, float, str, bool]] = []
    with tempfile.TemporaryDirectory(prefix="perf-r424-") as td:
        tmp = Path(td)
        for key, fn, label in BATTERY:
            elapsed, detail = fn(tmp)
            fence = FENCES[key]
            ok = elapsed <= fence
            results.append((key, label, elapsed, detail, ok))
            print(f"{key:24} {elapsed:8.2f}s  fence={fence:6.1f}s  {'OK' if ok else 'OVER'}")

    lines: list[str] = []
    ap = lines.append
    ap("# PERFORMANCE BASELINE — round 424 (part25 Phase 18 item 112)")
    ap("")
    ap(f"Measured at HEAD `{head}` by `tools/performance_benchmark.py` —")
    ap("the dated baseline the stress-suite fences")
    ap("(`tests/test_stress_performance.py`) reference. Fences are")
    ap("generous regression boundaries (a 10x regression fails; normal")
    ap("jitter does not), never speed claims.")
    ap("")
    ap("## System context (disk/CPU/RAM)")
    ap("")
    ap("| Fact | Reading |")
    ap("| --- | --- |")
    for k, v in context.items():
        ap(f"| {k} | {v} |")
    ap("")
    ap("## Measured lanes")
    ap("")
    ap("| Lane | Workload | Wall-clock | Fence | Verdict |")
    ap("| --- | --- | ---: | ---: | --- |")
    for key, label, elapsed, _detail, ok in results:
        ap(
            f"| {label} | `{key}` | {elapsed:.2f}s | {FENCES[key]:.1f}s | "
            f"{'PASS' if ok else 'OVER FENCE'} |"
        )
    ap("")
    ap("## Detail")
    ap("")
    for _key, _label, _elapsed, detail, _ok in results:
        ap(f"- {detail}")
    ap("")
    ap("Reproduce: `python tools/performance_benchmark.py`")
    ap("")
    REPORT.write_text("\n".join(lines), encoding="utf-8")
    print(f"report written: {REPORT.relative_to(REPO)}")
    if fences_on and any(not ok for *_rest, ok in [(r[0], r[4]) for r in results]):
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
