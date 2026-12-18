#!/usr/bin/env python3
"""Find the +1 census file: walk pharma-ml-toolkit with census rules and
compare against (acc67cea tracked set + known part28 additions)."""
import subprocess
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
EXCLUDED_DIRS = {".pytest_cache", "__pycache__", "node_modules", "catboost_info",
                  ".venv", "venv", "env", ".git", ".ruff_cache", ".mypy_cache",
                  ".tox", ".idea", ".vscode", ".cache", ".hypothesis"}
EXCLUDED_REL_DIRS = {"artifacts", "examples/artifacts", "frontend/dist", "build/theme-shots"}

disk = set()
def walk(d: Path, rel: str):
    for e in d.iterdir():
        r = f"{rel}/{e.name}" if rel else e.name
        if e.is_symlink():
            continue
        if e.is_dir():
            if e.name in EXCLUDED_DIRS or e.name.endswith(".egg-info") or r in EXCLUDED_REL_DIRS:
                continue
            walk(e, r)
        elif e.is_file():
            disk.add(r)

walk(TOOLKIT, "")

r = subprocess.run(["git", "-C", "/home/z/my-project", "ls-tree", "-r", "--name-only",
                    "acc67cea", "--", "pharma-ml-toolkit/"], capture_output=True, text=True)
tracked = {p[len("pharma-ml-toolkit/"):] for p in r.stdout.splitlines()}

known_add = {
    "docs/QA/DEFECT_AND_GAP_REGISTER.md", "docs/QA/INDEPENDENT_REPOSITORY_AUDIT.md",
    "docs/QA/PROJECT_SKILLS_CATALOG.md", "docs/QA/SCRATCH_CLEANUP_AUDIT.md",
    "docs/design/DESIGN_SYSTEM_PART2_AUDIT.md", "tests/test_ci_trigger_contract.py",
}
extra = sorted(disk - tracked - known_add)
print(f"disk files: {len(disk)}; tracked: {len(tracked)}; known adds: {len(known_add)}")
print(f"EXTRA ({len(extra)}):")
for e in extra[:20]:
    p = TOOLKIT / e
    print(f"  {e}  ({p.stat().st_size} B)")
missing = sorted(tracked - disk - {t for t in tracked if t.startswith("scratch/")})
print(f"TRACKED-BUT-MISSING-ON-DISK ({len(missing)}):")
for m in missing[:20]:
    print("  ", m)
