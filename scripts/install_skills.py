#!/usr/bin/env python3
"""Idempotent local Skills adapter sync (never touches global agent installs).

Default: copy all active Skills (canonical .agents/skills + pinned
skills/superpowers) as real files into .claude/skills for Claude Code, with a
sync manifest, then verify. No symlinks (Windows safe).

Usage:
  python3 scripts/install_skills.py
  python3 scripts/install_skills.py --check
  python3 scripts/install_skills.py --output-dir /tmp/skills-preview
"""
from __future__ import annotations

import argparse
import json
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scripts.skills_lib import active_skills, sha256_tree  # noqa: E402

SYNC_MANIFEST = ".pharmaml-sync.json"


def sync(output_dir: Path, check: bool = False) -> int:
    skills = active_skills()
    if not skills:
        print("no active skills discovered")
        return 1
    manifest_path = output_dir / SYNC_MANIFEST
    previous: set[str] = set()
    if manifest_path.is_file():
        try:
            previous = set(json.loads(manifest_path.read_text(encoding="utf-8")).get("skills", {}))
        except json.JSONDecodeError:
            previous = set()
    current = {s["name"]: s for s in skills}
    if check:
        missing = []
        drifted = []
        for name, item in current.items():
            target = output_dir / name / "SKILL.md"
            if not target.is_file():
                missing.append(name)
                continue
            if sha256_tree(Path(ROOT / item["path"])) != sha256_tree(output_dir / name):
                drifted.append(name)
        if missing or drifted:
            print(f"claude adapter check FAILED: missing={missing} drifted={drifted}")
            return 1
        print(f"claude adapter check passed: {len(current)} skills in {output_dir}")
        return 0
    output_dir.mkdir(parents=True, exist_ok=True)
    # Remove only directories recorded by our previous sync manifest.
    for stale in sorted(previous - set(current)):
        stale_dir = output_dir / stale
        if stale_dir.is_dir() and not stale_dir.is_symlink():
            shutil.rmtree(stale_dir)
    manifest_skills: dict[str, str] = {}
    for name, item in sorted(current.items()):
        src = ROOT / item["path"]
        dst = output_dir / name
        tmp = output_dir / f".{name}.tmp"
        if tmp.exists():
            shutil.rmtree(tmp)
        shutil.copytree(src, tmp, symlinks=False)
        if dst.exists():
            shutil.rmtree(dst)
        tmp.rename(dst)
        for path in dst.rglob("*"):
            if path.is_symlink():
                print(f"symlink forbidden after sync: {path}")
                return 1
        manifest_skills[name] = sha256_tree(dst)
    manifest = {
        "schema_version": "1.0",
        "canonical_source": ".agents/skills + skills/superpowers",
        "skill_count": len(manifest_skills),
        "skills": manifest_skills,
    }
    manifest_path.write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n",
                             encoding="utf-8")
    print(f"claude adapter synced: {len(manifest_skills)} skills -> {output_dir}")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--output-dir", default=str(ROOT / ".claude" / "skills"))
    parser.add_argument("--no-activate", action="store_true",
                        help="accepted for scripts that only prepare the local adapter")
    args = parser.parse_args(argv)
    _ = args.no_activate
    return sync(Path(args.output_dir), check=args.check)


if __name__ == "__main__":
    raise SystemExit(main())
