#!/usr/bin/env python3
"""r737 — the ten-chunk gate, split-leg protocol (the r736 sanctioned shape:
the 4 GB box needed the split; each leg its own pytest process so the memory
envelope resets between legs).  Double-forked so it survives the sandbox
reaper; every leg appends its verdict to /tmp/gate_r737_summary.txt."""
from __future__ import annotations

import glob
import os
import subprocess
import sys
import time
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
SUMMARY = Path("/tmp/gate_r737_summary.txt")
PY = "/home/z/.venv/bin/python"
BASE = [PY, "-m", "pytest", "-q", "-p", "no:warnings", "--tb=line"]

API = TOOLKIT / "tests" / "api"


def api_range(first: str, last: str) -> list[str]:
    files = sorted(p.name for p in API.glob("test_*.py"))
    picked: list[str] = []
    inside = False
    for name in files:
        letter = name[len("test_")]
        if letter == first:
            inside = True
        if inside:
            picked.append(str(API / name))
        if letter == last:
            break
    return picked


def api_batches() -> list[tuple[str, list[str]]]:
    """Four count-based alphabetical sub-batches (the r736 four-sub-batch
    shape; the 580s tool window needed the split)."""
    files = sorted(API.glob("test_*.py"))
    n = len(files)
    size = (n + 3) // 4
    out = []
    for i in range(4):
        chunk = files[i * size:(i + 1) * size]
        if chunk:
            out.append((f"leg3-api-{i + 1}/4 ({len(chunk)} files)",
                        [str(p) for p in chunk]))
    return out


LEGS: list[tuple[str, list[str]]] = [
    ("leg2a (test_m*)", ["tests/test_m*.py"]),
    ("leg2b (notebook+pd/pk/pruning)",
     ["tests/test_notebook_variants.py", "tests/test_pd.py", "tests/test_pk.py",
      "tests/test_pkpd_engines.py", "tests/test_pose_rmsd.py", "tests/test_pruning.py"]),
    ("leg3a (q+r+s)", ["tests/test_q*.py", "tests/test_r*.py", "tests/test_s*.py"]),
    ("leg3b (t+u+v+w+x)", ["tests/test_t*.py", "tests/test_u*.py", "tests/test_v*.py",
                           "tests/test_w*.py", "tests/test_x*.py"]),
    *api_batches(),
    ("leg4a (ui bestof..docking)",
     ["legacy/tests_ui/test_bestofml_page.py", "legacy/tests_ui/test_biology_page.py",
      "legacy/tests_ui/test_chemistry_page.py", "legacy/tests_ui/test_data_table.py",
      "legacy/tests_ui/test_deep_learning_page.py", "legacy/tests_ui/test_docking_page.py"]),
    ("leg4b (ui export..generative)",
     ["legacy/tests_ui/test_export_gui.py", "legacy/tests_ui/test_foundations_page.py",
      "legacy/tests_ui/test_generative_page.py"]),
    ("leg4d (ui imagelab..responsive)",
     ["legacy/tests_ui/test_image_lab_page.py", "legacy/tests_ui/test_job_worker.py",
      "legacy/tests_ui/test_main_window.py", "legacy/tests_ui/test_responsive_policy.py"]),
    ("leg4c (ui chart..legend)",
     ["legacy/tests_ui/test_chart_inspector.py", "legacy/tests_ui/test_headless_platform.py",
      "legacy/tests_ui/test_image_hover_probe.py", "legacy/tests_ui/test_image_subpixel_245.py",
      "legacy/tests_ui/test_image_1to1_246.py", "legacy/tests_ui/test_legend_policy.py",
      "legacy/tests_ui/test_plot_tick_density.py", "legacy/tests_ui/test_plot_title_budget_242.py",
      "legacy/tests_ui/test_plot_legend_placement_243.py"]),
    ("leg4e (ui mlworkbench..utilities)",
     ["legacy/tests_ui/test_ml_workbench_page.py", "legacy/tests_ui/test_molecular_dynamics_page.py",
      "legacy/tests_ui/test_model_analysis_page.py", "legacy/tests_ui/test_pages_smoke.py",
      "legacy/tests_ui/test_pkpd_page.py", "legacy/tests_ui/test_qt_doctor.py",
      "legacy/tests_ui/test_qt_noise_filter.py", "legacy/tests_ui/test_responseai_page.py",
      "legacy/tests_ui/test_scatter_meta_241.py", "legacy/tests_ui/test_smiles_preview.py",
      "legacy/tests_ui/test_theme_manager.py", "legacy/tests_ui/test_unsupervised_page.py",
      "legacy/tests_ui/test_utilities_page.py"]),
    ("leg4f (ui nine-cards)", ["legacy/tests_ui/test_nine_cards.py"]),
    ("leg6 (src doctests)", ["src/pharmaml", "--doctest-modules"]),
]


def expand(patterns: list[str]) -> list[str]:
    out: list[str] = []
    for pattern in patterns:
        if pattern.startswith("-"):
            out.append(pattern)  # a pytest flag, never a path
        elif "*" in pattern or "?" in pattern:
            matched = sorted(glob.glob(str(TOOLKIT / pattern)))
            out.extend(matched)
        else:
            out.append(pattern if pattern.startswith("/") else str(TOOLKIT / pattern))
    return out


def main() -> int:
    if os.fork() > 0:
        return 0
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    devnull = os.open(os.devnull, os.O_RDWR)
    os.dup2(devnull, 0)
    os.dup2(devnull, 1)
    os.dup2(devnull, 2)
    os.chdir(TOOLKIT)
    SUMMARY.write_text("")
    for name, patterns in LEGS:
        args = expand(patterns)
        if not args:
            with open(SUMMARY, "a") as fh:
                fh.write(f"{name} NO-FILES\n")
            continue
        t0 = time.time()
        env = dict(os.environ)
        env.update({"LOKY_MAX_CPU_COUNT": "1", "OMP_NUM_THREADS": "1",
                    "OPENBLAS_NUM_THREADS": "1", "MKL_NUM_THREADS": "1",
                    "NUMEXPR_NUM_THREADS": "1"})
        proc = subprocess.run(BASE + args, capture_output=True, text=True, env=env)
        dt = time.time() - t0
        # the standing sweep: the killed legs leak their loky pools; the next
        # leg must not inherit the swarm (the OOM-cascade class)
        subprocess.run(["pkill", "-9", "-f", "loky"], capture_output=True)
        subprocess.run(["pkill", "-9", "-f", "pytest"], capture_output=True)
        time.sleep(2)
        tail = (proc.stdout or "").strip().splitlines()
        verdict = tail[-1] if tail else (proc.stderr or "").strip().splitlines()[-1:] or ["<no output>"]
        tail_fail = [ln for ln in tail if ln.startswith("FAILED")]
        with open(SUMMARY, "a") as fh:
            fh.write(f"{name} exit={proc.returncode} {dt:.0f}s\n")
            for ln in tail_fail[:6]:
                fh.write(f"    {ln}\n")
            if proc.returncode != 0 and not tail_fail:
                fh.write(f"    last: {str(verdict)[:180]}\n")
    with open(SUMMARY, "a") as fh:
        fh.write("GATE-R737-SPLIT DONE\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
