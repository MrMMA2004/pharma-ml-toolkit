#!/usr/bin/env python3
"""Phase I (part29) - r724 consolidation executor (the small first batch).

Completes the part28-deferred duplicate consolidation for the scratch/
duplicate groups where reference-updating is feasible, per the part29
Phase I rule: "update references; verify hashes; create old->new mapping
manifest with reason and SHA."

Every deletion below satisfies the part28 three-proof chain extended by
the reference-update rule:
  (a) byte-identical twin retained in the tree (re-verified pre-deletion),
  (b) every LIVE (non-worklog) reference updated BEFORE deletion
      (REPOSITORY_FILE_INVENTORY.md rows), historical prose preserved
      bridged by the manifest,
  (c) the deletion recorded in scratch/data/scratch_migration_manifest_r724.json
      and in docs/audits/SCRATCH_INVENTORY.md.

Quarantine trees and the en/fa .keys pair are NOT touched (preserve-whole
convention; semantically distinct files).
"""
from __future__ import annotations

import hashlib
import json
import os
import subprocess
import sys
from datetime import datetime, timezone

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
INVENTORY = os.path.join(REPO, "pharma-ml-toolkit/docs/ARCHITECTURE/REPOSITORY_FILE_INVENTORY.md")
MANIFEST = os.path.join(REPO, "scratch/data/scratch_migration_manifest_r724.json")

# old path -> (retained twin, reason)
BATCH: dict[str, tuple[str, str]] = {
    "scratch/logs/lint_r406b.txt": (
        "scratch/logs/p14_r327_frontend_tsc_run.txt",
        "byte-identical duplicate log; live refs (REPOSITORY_FILE_INVENTORY.md) updated"),
    "scratch/logs/p14_r333_unit_gate_run2.txt": (
        "scratch/logs/p14_r327_frontend_tsc_run.txt",
        "byte-identical duplicate log; live refs (REPOSITORY_FILE_INVENTORY.md) updated"),
    "scratch/logs/p15_r342_ruff3.txt": (
        "scratch/logs/p14_r328_ruff_run.txt",
        "byte-identical duplicate log; live refs (REPOSITORY_FILE_INVENTORY.md) updated"),
    "scratch/logs/p14_r329_push_attempt.txt": (
        "scratch/logs/p14_r329_token_analysis.txt",
        "byte-identical duplicate log (same bytes saved under two names r329); live refs updated"),
    "scratch/logs/p14_r329_root_bun_install7.txt": (
        "scratch/logs/p14_r329_root_bun_install4.txt",
        "byte-identical duplicate log; live refs (REPOSITORY_FILE_INVENTORY.md) updated"),
    "scratch/logs/p14_r331_frontend_tsc_run.txt": (
        "scratch/logs/p14_r330_frontend_tsc_run.txt",
        "byte-identical duplicate log; live refs (REPOSITORY_FILE_INVENTORY.md) updated"),
    "scratch/logs/p15_r343_root_lint.txt": (
        "scratch/logs/p15_r342_root_lint.txt",
        "byte-identical duplicate log; live refs (REPOSITORY_FILE_INVENTORY.md) updated"),
    "scratch/logs/p15_r343_consistency_pre.txt": (
        "scratch/logs/p15_r343_consistency.txt",
        "byte-identical pre/final duplicate log; live refs updated"),
    "scratch/logs/p27_r455_wz_parity_full.txt": (
        "scratch/logs/p27_r457_gate_w-z_rerun.txt",
        "byte-identical duplicate gate log; zero live references (worklog prose bridged by manifest)"),
    "scratch/logs/p27_r466_gate_w-z_final2.txt": (
        "scratch/logs/p27_r467_gate_w-z_final.txt",
        "byte-identical duplicate gate log; zero live references"),
    "scratch/logs/p27_r492_gate_w-z.first.txt": (
        "scratch/logs/p27_r492_gate_w-z.txt",
        "byte-identical .first duplicate of the final log; worklog prose bridged by manifest"),
    "scratch/scripts/census_walk_r497.py": (
        "scratch/scripts/census_walk_r530.py",
        "byte-identical census walk script copy; zero live references"),
    "scratch/scripts/census_walk_r562.py": (
        "scratch/scripts/census_walk_r530.py",
        "byte-identical census walk script copy; r562 report prose bridged by manifest"),
    "scratch/scripts/pat_recover_r562.py": (
        "scratch/scripts/pat_recover_r492.py",
        "byte-identical PAT-recovery drill copy (the r562 report itself calls it 'a copy of the r492 drill')"),
}


def sha256(path: str) -> str:
    h = hashlib.sha256()
    with open(os.path.join(REPO, path), "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def main() -> int:
    # 1. verify twins byte-identical, build manifest rows.
    rows = []
    for old, (twin, reason) in BATCH.items():
        po, pt = os.path.join(REPO, old), os.path.join(REPO, twin)
        if not os.path.exists(po) or not os.path.exists(pt):
            print(f"SKIP (missing): {old} or {twin}")
            continue
        ho, ht = sha256(old), sha256(twin)
        if ho != ht:
            print(f"ABORT: hash mismatch {old} {ho[:12]} vs {twin} {ht[:12]}")
            return 1
        rows.append({
            "old_path": old,
            "retained_twin": twin,
            "sha256": ho,
            "bytes": os.path.getsize(po),
            "reason": reason,
            "action": "delete-duplicate",
        })
    print(f"verified {len(rows)} byte-identical twin pairs")

    # 2. update LIVE references BEFORE deletion: REPOSITORY_FILE_INVENTORY.md
    #    (a) duplicate-group table rows drop the removed twin;
    #    (b) per-file keep rows removed for deleted paths;
    #    (c) dated addendum documents the consolidation.
    with open(INVENTORY, "r", encoding="utf-8") as fh:
        doc = fh.read()
    changed = 0
    for r in rows:
        old, twin = r["old_path"], r["retained_twin"]
        pair_a = f"{old}; {twin}"
        pair_b = f"{twin}; {old}"
        if pair_a in doc:
            doc = doc.replace(pair_a, twin)
            changed += 1
        elif pair_b in doc:
            doc = doc.replace(pair_b, twin)
            changed += 1
    # per-file keep rows: exact-line removal for deleted paths.
    keep_lines = [ln for ln in doc.splitlines()
                  if not any(ln.startswith(f"| `{r['old_path']}` |") for r in rows)]
    removed_rows = len(doc.splitlines()) - len(keep_lines)
    doc = "\n".join(keep_lines) + "\n"
    addendum = (
        f"\n> Phase I consolidation (r724, 2026-12-19, MASTER_PROMPT part29 §10): "
        f"{len(rows)} byte-identical scratch duplicate twins were removed after updating "
        f"this inventory (duplicate-group rows and per-file keep rows above); every removal "
        f"is recorded with its retained twin, SHA-256 and reason in "
        f"`scratch/data/scratch_migration_manifest_r724.json` and "
        f"`pharma-ml-toolkit/docs/audits/SCRATCH_INVENTORY.md`. Historical prose in "
        f"`worklog.md` and `scratch/reports/worklog_entry_r562_591.md` is preserved "
        f"unchanged and bridged by that manifest.\n")
    marker = "## 1. Summary"
    doc = doc.replace(marker, addendum + "\n" + marker, 1) if marker in doc else doc + addendum
    with open(INVENTORY, "w", encoding="utf-8") as fh:
        fh.write(doc)
    print(f"inventory doc: {changed} duplicate-table rows updated, "
          f"{removed_rows} keep-rows removed, addendum added")

    # 3. write the manifest (old -> new mapping with reason + SHA).
    manifest = {
        "generated": datetime.now(timezone.utc).isoformat(),
        "round": "r724",
        "phase": "I",
        "batch": "consolidation-1 (duplicate twins, part28-deferred class)",
        "entries": rows,
        "preserved_not_consolidated": {
            "quarantine trees": "scratch/quarantine_* preserved whole (collision-audit convention)",
            "en/fa keys": "scratch/batchc_r551/{en,fa}.keys kept as distinct semantic files",
        },
    }
    os.makedirs(os.path.dirname(MANIFEST), exist_ok=True)
    with open(MANIFEST, "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, indent=1)
        fh.write("\n")

    # 4. delete via git rm (tracked removal).
    paths = [r["old_path"] for r in rows]
    subprocess.run(["git", "rm", "-q", "--"] + paths, cwd=REPO, check=True)
    print(f"git rm: {len(paths)} files")

    # 5. post-verification: no dangling live references outside historical prose.
    dangling = []
    for p in paths:
        res = subprocess.run(["git", "grep", "-l", "--fixed-strings", p],
                              cwd=REPO, capture_output=True, text=True)
        for hit in res.stdout.splitlines():
            if hit and not hit.startswith("worklog.md") \
               and "worklog_entry_r562_591" not in hit \
               and "scratch_migration_manifest" not in hit:
                dangling.append((p, hit))
    if dangling:
        print("DANGLING LIVE REFERENCES:", dangling)
        return 1
    print("post-verification: zero dangling live references "
          "(worklog + r562 report prose bridged by manifest, as designed)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
