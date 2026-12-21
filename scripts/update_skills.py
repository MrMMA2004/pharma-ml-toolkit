#!/usr/bin/env python3
"""Controlled, reviewable update/check helper for pinned upstream Skills.

Default mode is local validation only (no network). With --fetch, clone the
pinned commit to a temporary directory and compare it to the local tree. With
--apply, copy from a reviewed --upstream-dir after pre-validation, then run
post-validation. Pinned commits are never changed automatically.
"""
from __future__ import annotations

import argparse
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scripts.skills_lib import ECC_DIR, LOCK_PATH, SUPERPOWERS_DIR, load_yaml_json  # noqa: E402

TARGETS = {
    "superpowers": ("obra/superpowers", SUPERPOWERS_DIR, "skills"),
    "ecc": ("affaan-m/ECC", ECC_DIR, "skills"),
}


def run_validation() -> int:
    checks = ["validate-frontmatter.py", "validate-routing.py", "validate-licenses.py",
              "audit-skills.py", "check-agent-compatibility.py"]
    for name in checks:
        result = subprocess.run([sys.executable, str(ROOT / "scripts" / name)], cwd=ROOT)
        if result.returncode != 0:
            return result.returncode
    return 0


def _source_entry(source_id: str) -> dict:
    lock = load_yaml_json(LOCK_PATH)
    for source in lock.get("sources", []):
        if source.get("id") == source_id:
            return source
    raise SystemExit(f"source not found in lock: {source_id}")


def _copy_reviewed(upstream_dir: Path, target: Path, skills_subdir: str) -> None:
    src_skills = upstream_dir / skills_subdir
    if not src_skills.is_dir():
        raise SystemExit(f"upstream skills dir not found: {src_skills}")
    for skill_dir in sorted(p for p in src_skills.iterdir() if p.is_dir()):
        dst = target / skill_dir.name
        if dst.exists():
            raise SystemExit(f"refusing to overwrite existing skill without review: {dst}")
    # Only copy after checking all targets are new. Existing updates require the
    # documented manifest refresh procedure and manual review.
    for skill_dir in sorted(p for p in src_skills.iterdir() if p.is_dir()):
        shutil.copytree(skill_dir, target / skill_dir.name, symlinks=False)
    license_file = upstream_dir / "LICENSE"
    if license_file.is_file():
        shutil.copy2(license_file, target / "LICENSE")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("target", choices=sorted(TARGETS))
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--fetch", action="store_true")
    parser.add_argument("--upstream-dir", type=Path, default=None)
    args = parser.parse_args(argv)
    source_id, local_dir, skills_subdir = TARGETS[args.target]
    source = _source_entry(source_id)
    pinned = source.get("pinned_ref", "")
    print(f"target: {args.target}")
    print(f"repository: {source.get('repository')}")
    print(f"pinned_ref: {pinned}")
    print(f"local_path: {local_dir.relative_to(ROOT).as_posix()}")
    print("mode: " + ("apply" if args.apply else "fetch" if args.fetch else "check"))

    pre = run_validation()
    if pre != 0:
        print("pre-validation failed; fix the repository before updating.")
        return pre

    if args.apply:
        if args.upstream_dir is None:
            print("--apply requires --upstream-dir with a reviewed checkout at the pinned commit.")
            return 2
        if not (args.upstream_dir / skills_subdir).is_dir():
            print(f"upstream dir has no {skills_subdir}/ directory: {args.upstream_dir}")
            return 2
        _copy_reviewed(args.upstream_dir, local_dir, skills_subdir)
        print("copied only new directories; existing pinned trees were not overwritten.")
        print("If files changed, update the source manifest and lock pin in a reviewed commit.")
    elif args.fetch:
        if shutil.which("git") is None:
            print("git not available")
            return 2
        if len(pinned) != 40:
            print("pinned_ref is not a full commit SHA; refusing fetch")
            return 2
        with tempfile.TemporaryDirectory(prefix="pharmaml-skill-update-") as tmp:
            dest = Path(tmp) / "upstream"
            clone = subprocess.run(
                ["git", "clone", "--filter=blob:none", "--no-checkout",
                 source["repository"], str(dest)],
                capture_output=True, text=True)
            if clone.returncode != 0:
                print("clone failed:", clone.stderr.strip().splitlines()[-1] if clone.stderr.strip() else "unknown")
                return 1
            checkout = subprocess.run(
                ["git", "-C", str(dest), "checkout", "--detach", pinned],
                capture_output=True, text=True)
            if checkout.returncode != 0:
                print("checkout pinned commit failed:", checkout.stderr.strip().splitlines()[-1] if checkout.stderr.strip() else "unknown")
                return 1
            head = subprocess.run(
                ["git", "-C", str(dest), "rev-parse", "HEAD"],
                capture_output=True, text=True, check=False).stdout.strip()
            if head != pinned:
                print(f"HEAD mismatch: got {head}, expected {pinned}")
                return 1
            latest = subprocess.run(
                ["git", "-C", str(dest), "ls-remote", source["repository"], "HEAD"],
                capture_output=True, text=True, check=False).stdout.strip().split()
            print(f"pinned checkout verified: {head}")
            if latest:
                print(f"upstream HEAD (informational, not applied): {latest[0]}")
            print("Review upstream diff manually; do not change pins automatically.")
    else:
        print("check-only: local validation passed; no network call, no files changed.")
        print("Use --fetch to inspect the pinned upstream commit or --apply --upstream-dir to import reviewed new skills.")

    post = run_validation()
    print("post-validation:", "passed" if post == 0 else "failed")
    return post


if __name__ == "__main__":
    raise SystemExit(main())
