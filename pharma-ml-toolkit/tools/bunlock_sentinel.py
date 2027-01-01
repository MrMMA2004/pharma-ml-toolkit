#!/usr/bin/env python3
"""The bun.lock integrity sentinel (r782 — brainstorm item 13).

The r781 window proved the failure class this guards against:
concurrent seats re-run ``bun install`` with their own working
preferences, silently re-resolving a transitive pin in
``frontend/bun.lock`` (the minimatch 11.0.12 <-> 11.0.31 tug-of-war
that left the tree dirty after every alignment). The lockfile IS the
dependency contract of record — npm carries package-lock.json, bun
carries bun.lock, and neither may drift without a deliberate,
reviewed change.

This sentinel records the expected sha-256 + line count of the
lockfile in ``tools/bunlock_baseline.json`` and fails loudly on any
mismatch, with the two honest remedies printed in the failure
message:

  * restore the lockfile (the drift was the silent re-resolution
    class) — ``git checkout -- frontend/bun.lock``;
  * re-record the baseline deliberately (the bump was intended) —
    ``python tools/bunlock_sentinel.py --record`` and REVIEW the
    diff before committing it.

Exit status: 0 when the lockfile matches the baseline, 1 otherwise
(or 0 with ``--record`` after writing the new baseline).
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
LOCKFILE = REPO_ROOT / "frontend" / "bun.lock"
BASELINE = REPO_ROOT / "tools" / "bunlock_baseline.json"
SCHEMA = "pharmaml-bunlock-sentinel/1"


def measure() -> dict[str, object]:
    data = LOCKFILE.read_bytes()
    return {
        "sha256": hashlib.sha256(data).hexdigest(),
        "bytes": len(data),
        "lines": data.count(b"\n"),
    }


def record() -> int:
    snapshot = measure()
    payload = {
        "schema": SCHEMA,
        "lockfile": "frontend/bun.lock",
        **snapshot,
        "note": (
            "The bun lane's dependency contract of record. Update this "
            "baseline ONLY with a reviewed, deliberate lockfile change "
            "(python tools/bunlock_sentinel.py --record)."
        ),
    }
    BASELINE.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    print(f"recorded baseline: sha256 {snapshot['sha256']} ({snapshot['lines']} lines)")
    return 0


def verify() -> int:
    if not BASELINE.is_file():
        print(
            "::error::the bun.lock baseline is missing — run "
            "`python tools/bunlock_sentinel.py --record` once and commit it"
        )
        return 1
    baseline = json.loads(BASELINE.read_text(encoding="utf-8"))
    if baseline.get("schema") != SCHEMA:
        print(f"::error::unknown baseline schema {baseline.get('schema')!r}")
        return 1
    current = measure()
    if current["sha256"] == baseline.get("sha256"):
        print(
            f"bun.lock matches the baseline ({current['lines']} lines, "
            f"{current['bytes']} bytes)"
        )
        return 0
    print(
        "::error::frontend/bun.lock drifted from the recorded baseline\n"
        f"  baseline: sha256 {baseline.get('sha256')} "
        f"({baseline.get('lines')} lines)\n"
        f"  current:  sha256 {current['sha256']} ({current['lines']} lines)\n"
        "The r781 class of silent re-resolution (concurrent `bun install` "
        "sweeps) does exactly this.\n"
        "  RESTORE the lock: git checkout -- frontend/bun.lock\n"
        "  or RE-RECORD deliberately: python tools/bunlock_sentinel.py "
        "--record (review the diff before committing)"
    )
    return 1


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--record", action="store_true",
                      help="re-record the baseline from the current lockfile")
    mode.add_argument("--verify", action="store_true",
                      help="verify the lockfile against the baseline (default)")
    args = parser.parse_args(argv)
    if args.record:
        return record()
    return verify()


if __name__ == "__main__":
    sys.exit(main())
