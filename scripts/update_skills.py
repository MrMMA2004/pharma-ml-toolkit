#!/usr/bin/env python3
"""Controlled check/update helper for pinned upstream Skills.

Default mode validates locally (no network, no file changes). --fetch verifies
the currently pinned commit in a temporary clone. --apply replaces the pinned
tree from a reviewed --upstream-dir, refreshes the source manifest, registry,
lock hashes, and provenance, and runs validation before and after. On a failed
post-check it restores the previous files.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from datetime import date
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scripts.skills_lib import LOCK_PATH, load_yaml_json  # noqa: E402

FULL_SHA = re.compile(r"^[0-9a-f]{40}$")
TARGETS = {
    "superpowers": {
        "source_id": "obra/superpowers",
        "repository": "https://github.com/obra/superpowers",
        "local_rel": "skills/superpowers",
        "skills_subdir": "skills",
        "manifest_rel": "skills/superpowers/MANIFEST.json",
    },
    "ecc": {
        "source_id": "affaan-m/ECC",
        "repository": "https://github.com/affaan-m/ECC",
        "local_rel": "skills/ecc",
        "skills_subdir": "skills",
        "manifest_rel": "skills/ecc/MANIFEST.json",
    },
}
VALIDATION_CHECKS = (
    "validate-frontmatter.py",
    "validate-routing.py",
    "validate-licenses.py",
    "audit-skills.py",
    "check-agent-compatibility.py",
)


def run_validation(root: Path = ROOT) -> int:
    for name in VALIDATION_CHECKS:
        result = subprocess.run([sys.executable, str(root / "scripts" / name)], cwd=root)
        if result.returncode != 0:
            return result.returncode
    return 0


def _source_entry(root: Path, source_id: str) -> dict[str, Any]:
    lock = load_yaml_json(root / "manifests" / "skills.lock.json")
    for source in lock.get("sources", []):
        if source.get("id") == source_id:
            return source
    raise SystemExit(f"source not found in lock: {source_id}")


def _sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _git(root: Path, upstream_dir: Path, *args: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        ["git", "-C", str(upstream_dir), *args],
        capture_output=True, text=True, check=False,
    )


def _inspect_upstream(
    upstream_dir: Path, target: dict[str, Any], ref: str,
    version: str | None, commit_date: str | None,
) -> dict[str, Any]:
    if not FULL_SHA.match(ref):
        raise SystemExit("--ref must be a full 40-character lowercase commit SHA")
    if not upstream_dir.is_dir():
        raise SystemExit(f"reviewed upstream directory not found: {upstream_dir}")
    src_skills = upstream_dir / target["skills_subdir"]
    if not src_skills.is_dir():
        raise SystemExit(f"upstream dir has no {target['skills_subdir']}/ directory: {upstream_dir}")
    if not (upstream_dir / "LICENSE").is_file():
        raise SystemExit(f"upstream LICENSE missing in reviewed checkout: {upstream_dir}")
    if (upstream_dir / "LICENSE").is_symlink():
        raise SystemExit("symlink forbidden in reviewed upstream LICENSE")

    # A git checkout must be clean and at the reviewed commit. A plain
    # extracted directory is accepted only with explicit --ref/--commit-date.
    git_dir = upstream_dir / ".git"
    resolved_date = commit_date
    resolved_version = version
    if (git_dir.exists() or git_dir.is_file()) and shutil.which("git"):
        head = _git(ROOT, upstream_dir, "rev-parse", "HEAD").stdout.strip()
        if head != ref:
            raise SystemExit(f"reviewed checkout HEAD {head or 'unknown'} does not match --ref {ref}")
        status = _git(ROOT, upstream_dir, "status", "--porcelain").stdout.strip()
        if status:
            raise SystemExit("reviewed checkout has uncommitted changes; commit or clean it before --apply")
        git_date = _git(ROOT, upstream_dir, "show", "-s", "--format=%cI", "HEAD").stdout.strip()
        if resolved_date is None:
            resolved_date = git_date
        elif resolved_date != git_date:
            raise SystemExit(f"--commit-date {resolved_date} does not match git commit date {git_date}")
        if resolved_version is None:
            tag = _git(ROOT, upstream_dir, "describe", "--tags", "--exact-match", "HEAD").stdout.strip()
            if tag:
                resolved_version = tag
    if not resolved_date:
        raise SystemExit(
            "--commit-date is required when --upstream-dir is not a git checkout "
            "(or omit it for a clean git checkout at --ref)"
        )
    if target["source_id"] == "obra/superpowers" and not resolved_version:
        resolved_version = f"commit-{ref[:12]}"

    skill_dirs: list[Path] = []
    for item in sorted(src_skills.iterdir(), key=lambda p: p.name):
        if item.is_symlink():
            raise SystemExit(f"symlink forbidden in reviewed upstream tree: {item}")
        if not item.is_dir():
            continue
        if not (item / "SKILL.md").is_file():
            raise SystemExit(f"upstream skill missing SKILL.md: {item}")
        if any(p.is_symlink() for p in item.rglob("*")):
            raise SystemExit(f"symlink forbidden in reviewed upstream skill: {item}")
        skill_dirs.append(item)
    if not skill_dirs:
        raise SystemExit(f"no Skill directories found under {src_skills}")
    return {
        "skill_dirs": skill_dirs,
        "ref": ref,
        "version": resolved_version,
        "commit_date": resolved_date,
    }


def _curated_ecc_names(root: Path) -> list[str]:
    lock = load_yaml_json(root / "manifests" / "skills.lock.json")
    names: list[str] = []
    for skill in lock.get("skills", []):
        source = str(skill.get("source", ""))
        path = str(skill.get("path", ""))
        if source.startswith("affaan-m/ECC@") and path.startswith(".agents/skills/"):
            names.append(path.rsplit("/", 1)[-1])
    return sorted(set(names))


def _stage_tree(upstream_dir: Path, target: dict[str, Any], skill_dirs: list[Path]) -> Path:
    staging = Path(tempfile.mkdtemp(prefix="pharmaml-skill-stage-"))
    tree = staging / "tree"
    tree.mkdir()
    for skill_dir in skill_dirs:
        shutil.copytree(skill_dir, tree / skill_dir.name, symlinks=False)
    shutil.copy2(upstream_dir / "LICENSE", tree / "LICENSE")
    if (upstream_dir / "README.md").is_file() and not (upstream_dir / "README.md").is_symlink():
        shutil.copy2(upstream_dir / "README.md", tree / "README.md")
    if any(p.is_symlink() for p in tree.rglob("*")):
        raise SystemExit("symlink detected in staged updated tree")
    return staging


def _build_manifest(
    tree: Path, target: dict[str, Any], info: dict[str, Any], today: str,
    previous_manifest: dict[str, Any] | None,
) -> dict[str, Any]:
    skills: list[dict[str, Any]] = []
    for skill_dir in sorted((p for p in tree.iterdir() if p.is_dir()), key=lambda p: p.name):
        files: list[dict[str, Any]] = []
        for file_path in sorted(
            (p for p in skill_dir.rglob("*") if p.is_file()),
            key=lambda p: p.relative_to(skill_dir).as_posix(),
        ):
            rel = file_path.relative_to(skill_dir).as_posix()
            files.append({
                "path": rel,
                "sha256": _sha256_file(file_path),
                "bytes": file_path.stat().st_size,
            })
        lines = "\n".join(f"{item['path']}:{item['sha256']}" for item in files)
        skills.append({
            "name": skill_dir.name,
            "upstream_path": f"{target['skills_subdir']}/{skill_dir.name}",
            "local_path": f"{target['local_rel']}/{skill_dir.name}",
            "skill_sha256": hashlib.sha256(lines.encode()).hexdigest(),
            "files": files,
        })
    license_path = tree / "LICENSE"
    old_up = (previous_manifest or {}).get("upstream", {})
    old_license = str(old_up.get("license", ""))
    license_text = license_path.read_text(encoding="utf-8", errors="replace")
    if "MIT" in license_text and ("MIT" in old_license or not old_license):
        license_desc = old_license if old_license else f"MIT — preserved verbatim at {target['local_rel']}/LICENSE"
    else:
        license_desc = f"see {target['local_rel']}/LICENSE"
    upstream: dict[str, Any] = {
        "repository": target["repository"],
        "commit": info["ref"],
        "commit_date": info["commit_date"],
    }
    if info["version"]:
        upstream["upstream_version"] = info["version"]
    upstream.update({
        "import_date": today,
        "imported_by": f"controlled reviewed update via scripts/update_skills.py ({target['source_id']})",
        "license": license_desc,
        "license_sha256": _sha256_file(license_path),
    })
    readme_path = tree / "README.md"
    if readme_path.is_file():
        upstream["readme_sha256"] = _sha256_file(readme_path)
    return {
        "upstream": upstream,
        "skill_count": len(skills),
        "file_count": sum(len(s["files"]) for s in skills),
        "skills": skills,
    }


def _refresh_notices(root: Path, target_name: str, info: dict[str, Any], manifest: dict[str, Any]) -> None:
    path = root / "THIRD_PARTY_NOTICES.md"
    if not path.is_file():
        return
    heading = "## Superpowers" if target_name == "superpowers" else "## ECC (Everything Claude Code) Skills"
    text = path.read_text(encoding="utf-8")
    start = text.find(heading)
    if start == -1:
        return
    next_heading = text.find("\n## ", start + len(heading))
    end = len(text) if next_heading == -1 else next_heading
    section = text[start:end]
    if target_name == "superpowers":
        label = f"`{info['ref']}` ({info['version']})"
    else:
        label = f"`{info['ref']}` ({str(info['commit_date'])[:10]})"
    section = re.sub(
        r"- Pinned commit: `[0-9a-f]{40}` \([^)]*\)",
        f"- Pinned commit: {label}",
        section, count=1,
    )
    section = re.sub(
        r"Imported verbatim \(\d+ skills, \d+ files\)",
        f"Imported verbatim ({manifest['skill_count']} skills, {manifest['file_count']} files)",
        section, count=1,
    )
    path.write_text(text[:start] + section + text[end:], encoding="utf-8")


def _refresh_upstream_doc(root: Path, target_name: str, info: dict[str, Any], today: str) -> None:
    path = root / "docs" / "skills" / "UPSTREAM_SOURCES.md"
    if not path.is_file():
        return
    lines = path.read_text(encoding="utf-8").splitlines()
    url = "https://github.com/obra/superpowers" if target_name == "superpowers" else "https://github.com/affaan-m/ECC"
    updated = False
    for idx, line in enumerate(lines):
        if line.startswith(f"| {url} |"):
            cells = line.split("|")
            if len(cells) >= 7:
                if target_name == "superpowers":
                    cells[5] = f" `{info['ref']}` {info['version']} "
                else:
                    cells[5] = f" `{info['ref']}` "
                lines[idx] = "|".join(cells)
                updated = True
                break
    note = f"Last controlled update: {today} for {target_name} (`{info['ref']}`)."
    lines = [line for line in lines if not line.startswith("Last controlled update:")]
    if updated:
        insert_at = next((i + 1 for i, line in enumerate(lines) if line.startswith("Checked on ")), 2)
        lines.insert(insert_at, note)
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def _backup_paths(root: Path, target: dict[str, Any]) -> Path:
    backup = Path(tempfile.mkdtemp(prefix="pharmaml-skill-backup-"))
    shutil.copytree(root / target["local_rel"], backup / target["local_rel"])
    shutil.copytree(root / ".agents" / "skills", backup / ".agents" / "skills")
    shutil.copytree(root / "manifests", backup / "manifests")
    for rel in ("THIRD_PARTY_NOTICES.md", "docs/skills/UPSTREAM_SOURCES.md"):
        source = root / rel
        if source.is_file():
            dest = backup / rel
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(source, dest)
    return backup


def _rollback(root: Path, backup: Path, target: dict[str, Any]) -> None:
    for rel in (target["local_rel"], ".agents/skills", "manifests"):
        current = root / rel
        if current.exists():
            shutil.rmtree(current)
        shutil.copytree(backup / rel, current, symlinks=False)
    upstream_doc = root / "docs" / "skills" / "UPSTREAM_SOURCES.md"
    backup_doc = backup / "docs/skills/UPSTREAM_SOURCES.md"
    if backup_doc.is_file():
        shutil.copy2(backup_doc, upstream_doc)
    elif upstream_doc.is_file():
        upstream_doc.unlink()
    notices = root / "THIRD_PARTY_NOTICES.md"
    backup_notices = backup / "THIRD_PARTY_NOTICES.md"
    if backup_notices.is_file():
        shutil.copy2(backup_notices, notices)
    elif notices.is_file():
        notices.unlink()


def _apply_update(root: Path, target_name: str, upstream_dir: Path, ref: str,
                  version: str | None, commit_date: str | None, today: str) -> int:
    target = TARGETS[target_name]
    local_dir = root / target["local_rel"]
    info = _inspect_upstream(upstream_dir, target, ref, version, commit_date)
    curated = _curated_ecc_names(root) if target_name == "ecc" else []
    available = {p.name for p in info["skill_dirs"]}
    missing_curated = sorted(set(curated) - available)
    if missing_curated:
        raise SystemExit(
            "upstream is missing curated ECC skills still active under .agents/skills: "
            f"{missing_curated}; remove them from curation/registry before applying"
        )

    pre = run_validation(root)
    if pre != 0:
        print("pre-validation failed; fix the repository before updating.")
        return pre

    previous_manifest = None
    manifest_path = root / target["manifest_rel"]
    if manifest_path.is_file():
        previous_manifest = load_yaml_json(manifest_path)
    old_ref = str((previous_manifest or {}).get("upstream", {}).get("commit", ""))

    staging = _stage_tree(upstream_dir, target, info["skill_dirs"])
    staging_backup: Path | None = None
    try:
        staged_manifest = _build_manifest(staging / "tree", target, info, today, previous_manifest)
        staging_backup = _backup_paths(root, target)
        try:
            # Replace the entire pinned tree explicitly (skill dirs, LICENSE,
            # README, MANIFEST). Removed upstream skills disappear here.
            if local_dir.exists():
                shutil.rmtree(local_dir)
            shutil.copytree(staging / "tree", local_dir, symlinks=False)
            manifest_path.write_text(json.dumps(staged_manifest, indent=1) + "\n", encoding="utf-8")
            if target_name == "ecc":
                for name in curated:
                    dst = root / ".agents" / "skills" / name
                    if dst.exists():
                        shutil.rmtree(dst)
                    shutil.copytree(local_dir / name, dst, symlinks=False)
            env = os.environ.copy()
            env["PHARMAML_SKILLS_TODAY"] = today
            build = subprocess.run(
                [sys.executable, str(root / "scripts" / "build_skill_registry.py")],
                cwd=root, env=env,
            )
            if build.returncode != 0:
                raise RuntimeError("registry/lock rebuild failed")
            _refresh_notices(root, target_name, info, staged_manifest)
            _refresh_upstream_doc(root, target_name, info, today)

            print(f"replaced existing pinned tree: {target['local_rel']}")
            print(f"upstream ref: {old_ref or 'unknown'} -> {info['ref']}")
            print(
                f"refreshed {target['manifest_rel']}: {staged_manifest['skill_count']} skills, "
                f"{staged_manifest['file_count']} files"
            )
            if curated:
                print(f"refreshed {len(curated)} curated ECC copies under .agents/skills")
            print("refreshed manifests/skills.lock.json, skill registry, notices, and upstream provenance")

            post = run_validation(root)
            if post != 0:
                raise RuntimeError("post-validation failed")
            print("post-validation: passed")
            return 0
        except Exception as exc:
            _rollback(root, staging_backup, target)
            print(f"apply failed ({exc}); restored previous files from backup.")
            print("post-validation: rolled back (not passed)")
            return 1
    finally:
        shutil.rmtree(staging, ignore_errors=True)
        if staging_backup is not None:
            shutil.rmtree(staging_backup, ignore_errors=True)


def _fetch_pinned(root: Path, target: dict[str, Any], pinned: str) -> int:
    if shutil.which("git") is None:
        print("git not available")
        return 2
    if not FULL_SHA.match(pinned):
        print("pinned_ref is not a full commit SHA; refusing fetch")
        return 2
    source = _source_entry(root, target["source_id"])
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
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("target", choices=sorted(TARGETS))
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--fetch", action="store_true")
    parser.add_argument("--upstream-dir", type=Path, default=None)
    parser.add_argument("--ref", default=None, help="reviewed upstream full 40-char commit SHA (required with --apply)")
    parser.add_argument("--version", default=None, help="reviewed upstream version/tag (optional; git exact tag used when available)")
    parser.add_argument("--commit-date", default=None, help="upstream commit date (required for a non-git checkout)")
    args = parser.parse_args(argv)
    target_name = args.target
    target = TARGETS[target_name]
    source = _source_entry(ROOT, target["source_id"])
    pinned = source.get("pinned_ref", "")
    print(f"target: {target_name}")
    print(f"repository: {source.get('repository')}")
    print(f"pinned_ref: {pinned}")
    print(f"local_path: {target['local_rel']}")
    mode = "apply" if args.apply else "fetch" if args.fetch else "check"
    print(f"mode: {mode}")

    if args.apply:
        if args.upstream_dir is None:
            print("--apply requires --upstream-dir with a reviewed checkout.")
            return 2
        if not args.ref:
            print("--apply requires --ref with the reviewed upstream full commit SHA.")
            return 2
        today = os.environ.get("PHARMAML_SKILLS_TODAY", date.today().isoformat())
        return _apply_update(ROOT, target_name, args.upstream_dir, args.ref,
                             args.version, args.commit_date, today)

    pre = run_validation(ROOT)
    if pre != 0:
        print("pre-validation failed; fix the repository before updating.")
        return pre

    if args.fetch:
        code = _fetch_pinned(ROOT, target, pinned)
        if code != 0:
            return code
    else:
        print("check-only: local validation passed; no network call, no files changed.")
        print(
            "Use --fetch to inspect the pinned upstream commit, or --apply "
            "--upstream-dir <reviewed> --ref <sha> [--version <tag>] "
            "[--commit-date <iso>] to replace the pinned tree and refresh provenance."
        )

    post = run_validation(ROOT)
    print("post-validation:", "passed" if post == 0 else "failed")
    return post


if __name__ == "__main__":
    raise SystemExit(main())
