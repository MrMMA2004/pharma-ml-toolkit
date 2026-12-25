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

    python tools/performance_benchmark.py                 # run + write report
    python tools/performance_benchmark.py --fences        # exit 1 past fence
    python tools/performance_benchmark.py --help          # show options
    python tools/performance_benchmark.py --lanes csv_150k --report out.md
"""

from __future__ import annotations

import argparse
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


def _memory_without_psutil() -> tuple[str, str]:
    """Honest RAM readings from stdlib sources when psutil is absent."""
    total = "n/a (psutil absent)"
    available = "n/a (psutil absent)"
    try:
        page_size = os.sysconf("SC_PAGE_SIZE")
        pages = os.sysconf("SC_PHYS_PAGES")
        if page_size > 0 and pages > 0:
            total = f"{page_size * pages / (1 << 30):.1f} GiB"
    except (AttributeError, OSError, ValueError):
        pass
    try:
        with open("/proc/meminfo", encoding="ascii") as fh:
            for line in fh:
                if line.startswith("MemAvailable:"):
                    fields = line.split()
                    if len(fields) >= 2:
                        available = f"{int(fields[1]) * 1024 / (1 << 30):.1f} GiB"
                    break
    except (OSError, ValueError, IndexError):
        pass
    if available.startswith("n/a"):
        try:
            import resource

            soft = resource.getrlimit(resource.RLIMIT_AS)[0]
            available = (
                f"{soft / (1 << 30):.1f} GiB cap"
                if soft > 0
                else "unlimited (RLIMIT_AS)"
            )
        except (ImportError, AttributeError, OSError, ValueError):
            pass
    return total, available


def _context() -> dict[str, str]:
    uname = platform.uname()
    try:
        import psutil

        ram_total = f"{psutil.virtual_memory().total / (1 << 30):.1f} GiB"
        ram_avail = f"{psutil.virtual_memory().available / (1 << 30):.1f} GiB"
        cpu_name = platform.processor() or uname.machine
    except ImportError:  # psutil is optional; stdlib fallback
        ram_total, ram_avail = _memory_without_psutil()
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


def _display_path(path: Path) -> str:
    try:
        return str(path.resolve().relative_to(REPO))
    except ValueError:
        return str(path)


def _build_parser() -> argparse.ArgumentParser:
    lane_keys = [key for key, _fn, _label in BATTERY]
    parser = argparse.ArgumentParser(
        description=(
            "Run the r424 performance benchmark battery and write the "
            "Markdown baseline report."
        ),
        epilog=(
            "Lanes: " + ", ".join(lane_keys) + ". Default runs every lane and "
            f"writes {_display_path(REPORT)}."
        ),
    )
    parser.add_argument(
        "--lanes",
        nargs="+",
        choices=lane_keys,
        metavar="LANE",
        help="Run only the listed lanes (default: all lanes).",
    )
    parser.add_argument(
        "--report",
        type=Path,
        default=REPORT,
        metavar="PATH",
        help=f"Write the Markdown report to PATH (default: {_display_path(REPORT)}).",
    )
    parser.add_argument(
        "--fences",
        action="store_true",
        help="Exit 1 when any measured lane exceeds its fence.",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = _build_parser()
    args = parser.parse_args(list(sys.argv[1:] if argv is None else argv))
    selected = [
        item
        for item in BATTERY
        if args.lanes is None or item[0] in set(args.lanes)
    ]
    selected_keys = [item[0] for item in selected]
    skipped = [item for item in BATTERY if item[0] not in selected_keys]
    report_path = Path(args.report)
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
        for key, fn, label in selected:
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
    ap(f"Measured {len(results)} of {len(BATTERY)} lanes.")
    ap("")
    ap("| Lane | Workload | Wall-clock | Fence | Verdict |")
    ap("| --- | --- | ---: | ---: | --- |")
    for key, label, elapsed, _detail, ok in results:
        ap(
            f"| {label} | `{key}` | {elapsed:.2f}s | {FENCES[key]:.1f}s | "
            f"{'PASS' if ok else 'OVER FENCE'} |"
        )
    ap("")
    if skipped:
        ap("## Lanes not run")
        ap("")
        ap("These lanes were not measured in this invocation — no result is claimed:")
        ap("")
        for key, _fn, label in skipped:
            ap(f"- `{key}` ({label}) — not measured in this invocation")
        ap("")
    ap("## Detail")
    ap("")
    for _key, _label, _elapsed, detail, _ok in results:
        ap(f"- {detail}")
    ap("")
    all_keys = [key for key, _fn, _label in BATTERY]
    repro = "python tools/performance_benchmark.py"
    if selected_keys != all_keys:
        repro += " --lanes " + " ".join(selected_keys)
    if report_path.resolve() != REPORT.resolve():
        repro += f" --report {report_path}"
    if args.fences:
        repro += " --fences"
    ap(f"Reproduce: `{repro}`")
    ap("")
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text("\n".join(lines), encoding="utf-8")
    print(f"report written: {_display_path(report_path)}")
    if args.fences and any(not result[4] for result in results):
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
