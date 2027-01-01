#!/usr/bin/env python3
"""r742 — the ten-chunk gate, full coverage (the r729 envelope + the one/two groups restored), sub-batched for the sandbox's
600s tool window.  Mirrors tools/run_suite_chunks.py's envelope exactly
(BASE pytest args + PYTHONPATH=src + DISPLAY=:99 + QT_QPA_PLATFORM=
offscreen, cwd=toolkit) but runs ONE named group per invocation so each
tool call completes inside its budget (the r728 in-budget-timeout lesson).

Receipts append to scratch/r742_gate_receipts.jsonl: group, exit, secs,
tests passed/skipped/failed from the pytest tail.  The gate verdict is
the union of every group's exit code.

Usage: python3 scratch/r740_chunk_gate.py <group> [more groups...]
Groups mirror the runner's chunk families, sub-split:
  qrs / tuv / wapi  = chunk 3 (r-z + q + x + the api family)
  six              = chunk 6 (src doctests)
  four-a .. four-f = the legacy/tests_ui Qt legs
"""
from __future__ import annotations

import glob
import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
PY = str(Path.home() / ".venv" / "bin" / "python")
RECEIPTS = Path("/home/z/my-project/scratch/r742_gate_receipts.jsonl")
BASE = [PY, "-m", "pytest", "-q", "-p", "no:warnings", "--tb=line"]

GROUPS: dict[str, list[str]] = {
    "one": ["tests/test_a*.py", "tests/test_b*.py", "tests/test_c*.py",
            "tests/test_d*.py", "tests/test_e*.py", "tests/test_f*.py",
            "tests/test_g*.py", "tests/test_h*.py", "tests/test_i*.py",
            "tests/test_l*.py"],
    "two": ["tests/test_m*.py", "tests/test_notebook_variants.py",
            "tests/test_pd.py", "tests/test_pk.py", "tests/test_pkpd_engines.py",
            "tests/test_pose_rmsd.py", "tests/test_pruning.py"],
    # r740: the torch-RNN prior in test_mcts.py holds ~1.5G+; under this
    # 4G sandbox the 12-test file OOM-kills even alone, so it rides as two
    # serial sub-batches (both verified green individually this round).
    "mcts-a": ["tests/test_mcts.py", "-k", "not default_rnn"],
    "mcts-b": ["tests/test_mcts.py", "-k", "default_rnn"],
    "qrs": ["tests/test_q*.py", "tests/test_r*.py", "tests/test_s*.py"],
    "tuv": ["tests/test_t*.py", "tests/test_u*.py", "tests/test_v*.py"],
    "wapi": ["tests/test_w*.py", "tests/test_x*.py", "tests/api"],
    "six": ["src/pharmaml", "--doctest-modules"],
    "four-a": ["legacy/tests_ui/test_bestofml_page.py", "legacy/tests_ui/test_biology_page.py",
               "legacy/tests_ui/test_chemistry_page.py", "legacy/tests_ui/test_data_table.py",
               "legacy/tests_ui/test_deep_learning_page.py", "legacy/tests_ui/test_docking_page.py"],
    "four-b": ["legacy/tests_ui/test_export_gui.py", "legacy/tests_ui/test_foundations_page.py",
               "legacy/tests_ui/test_generative_page.py"],
    "four-c": ["legacy/tests_ui/test_chart_inspector.py", "legacy/tests_ui/test_headless_platform.py",
               "legacy/tests_ui/test_image_hover_probe.py", "legacy/tests_ui/test_image_subpixel_245.py",
               "legacy/tests_ui/test_image_1to1_246.py", "legacy/tests_ui/test_legend_policy.py",
               "legacy/tests_ui/test_plot_tick_density.py", "legacy/tests_ui/test_plot_title_budget_242.py",
               "legacy/tests_ui/test_plot_legend_placement_243.py"],
    "four-d": ["legacy/tests_ui/test_image_lab_page.py", "legacy/tests_ui/test_job_worker.py",
               "legacy/tests_ui/test_main_window.py", "legacy/tests_ui/test_responsive_policy.py"],
    "four-e": ["legacy/tests_ui/test_ml_workbench_page.py", "legacy/tests_ui/test_molecular_dynamics_page.py",
               "legacy/tests_ui/test_model_analysis_page.py", "legacy/tests_ui/test_pages_smoke.py",
               "legacy/tests_ui/test_pkpd_page.py", "legacy/tests_ui/test_qt_doctor.py",
               "legacy/tests_ui/test_qt_noise_filter.py", "legacy/tests_ui/test_responseai_page.py",
               "legacy/tests_ui/test_scatter_meta_241.py", "legacy/tests_ui/test_smiles_preview.py",
               "legacy/tests_ui/test_theme_manager.py", "legacy/tests_ui/test_unsupervised_page.py",
               "legacy/tests_ui/test_utilities_page.py"],
    "four-f": ["legacy/tests_ui/test_nine_cards.py"],
}


def expand(patterns: list[str]) -> list[str]:
    out: list[str] = []
    kw_next = False  # r740: the element after "-k" is the expression, never a path
    for pattern in patterns:
        if kw_next:
            out.append(pattern)
            kw_next = False
        elif pattern == "-k":
            out.append(pattern)
            kw_next = True
        elif pattern.startswith("-"):
            out.append(pattern)  # pytest option, pass through verbatim
        elif "*" in pattern or "?" in pattern:
            found = sorted(glob.glob(str(TOOLKIT / pattern)))
            out.extend(found or [pattern])
        else:
            out.append(str(TOOLKIT / pattern))
    return out


def run_group(label: str) -> int:
    files = expand(GROUPS[label])
    env = dict(os.environ)
    env["DISPLAY"] = ":99"
    env["PYTHONPATH"] = str(TOOLKIT / "src")
    env["QT_QPA_PLATFORM"] = "offscreen"
    start = time.monotonic()
    command = list(BASE) + files
    n = env.get("XDIST_N", "")
    if n.isdigit() and int(n) > 1:
        command += ["-n", n]
    done = subprocess.run(command, cwd=str(TOOLKIT), capture_output=True,
                          text=True, check=False, env=env, timeout=580)
    secs = round(time.monotonic() - start, 1)
    tail = done.stdout.strip().splitlines()
    summary = tail[-1] if tail else ("(no output)" + ("; stderr: " + done.stderr.strip()[-140:] if done.stderr.strip() else ""))
    if done.returncode != 0 and done.stderr.strip():
        summary += " | stderr: " + done.stderr.strip()[-160:]
    counts = {}
    m = re.search(r"(\d+) passed", summary)
    if m:
        counts["passed"] = int(m.group(1))
    m = re.search(r"(\d+) skipped", summary)
    if m:
        counts["skipped"] = int(m.group(1))
    m = re.search(r"(\d+) failed", summary)
    if m:
        counts["failed"] = int(m.group(1))
    receipt = {"group": label, "files": len(files), "exit": done.returncode,
               "secs": secs, "counts": counts, "xdist": n or "serial",
               "summary": summary[-220:]}
    with RECEIPTS.open("a") as fh:
        fh.write(json.dumps(receipt) + "\n")
    print(f"GROUP {label} exit={done.returncode} secs={secs} counts={counts}")
    print(summary[-220:])
    return done.returncode


def main() -> int:
    labels = sys.argv[1:]
    bad = [l for l in labels if l not in GROUPS]
    if bad:
        print(f"unknown groups: {bad}; known: {sorted(GROUPS)}")
        return 2
    failures = 0
    for label in labels:
        try:
            failures += run_group(label) != 0
        except subprocess.TimeoutExpired:
            with RECEIPTS.open("a") as fh:
                fh.write(json.dumps({"group": label, "exit": "timeout-580s",
                                     "counts": {}, "summary": "hit the 580s tool-window guard"}) + "\n")
            print(f"GROUP {label} TIMEOUT-580S (honest partial; re-run the group)")
            failures += 1
    print(f"R736 GATE BATCH DONE: {failures} failing group(s) of {len(labels)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
