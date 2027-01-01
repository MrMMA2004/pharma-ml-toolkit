#!/usr/bin/env python3
"""Validate Skill licenses, provenance lock, and upstream attribution."""
from __future__ import annotations

import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scripts.skills_lib import (  # noqa: E402
    ECC_DIR,
    LOCK_PATH,
    SUPERPOWERS_DIR,
    active_skills,
    load_yaml_json,
    sha256_file,
)

REQUIRED_LOCK_FIELDS = (
    "name", "category", "path", "source", "license", "version",
    "skill_md_sha256", "local_modifications", "dependencies", "security_review",
)
REQUIRED_SOURCE_FIELDS = (
    "id", "repository", "pinned_ref", "license", "local_path", "retrieved_at",
    "security_review",
)
UPSTREAM_SOURCES = (
    ("obra/superpowers", SUPERPOWERS_DIR, "skills/superpowers/MANIFEST.json"),
    ("affaan-m/ECC", ECC_DIR, "skills/ecc/MANIFEST.json"),
)


def _manifest_digest_errors(label: str, manifest: dict[str, Any], root: Path) -> list[str]:
    errors: list[str] = []
    for skill in manifest.get("skills", []):
        local_path = root / str(skill.get("local_path", ""))
        for file_info in skill.get("files", []):
            target = local_path / str(file_info.get("path", ""))
            if not target.is_file():
                errors.append(f"{label} manifest missing file: {target.relative_to(root).as_posix()}")
                continue
            if target.stat().st_size != file_info.get("bytes"):
                errors.append(f"{label} manifest byte drift: {target.relative_to(root).as_posix()}")
            if sha256_file(target) != file_info.get("sha256"):
                errors.append(f"{label} manifest hash drift: {target.relative_to(root).as_posix()}")
    return errors


def validate() -> list[str]:
    errors: list[str] = []
    if not LOCK_PATH.is_file():
        return ["missing manifests/skills.lock.json"]
    lock = load_yaml_json(LOCK_PATH)
    for field in ("schema_version", "generated_at", "sources", "skills"):
        if field not in lock:
            errors.append(f"skills.lock.json missing {field}")
    if not isinstance(lock.get("sources"), list) or len(lock["sources"]) < 3:
        errors.append("skills.lock.json must record all upstream/custom sources")
    for src in lock.get("sources", []):
        missing = [f for f in REQUIRED_SOURCE_FIELDS if f not in src]
        if missing:
            errors.append(f"lock source {src.get('id', '?')} missing {missing}")
        if src.get("id") in ("obra/superpowers", "affaan-m/ECC"):
            ref = str(src.get("pinned_ref", ""))
            if len(ref) != 40 or any(c not in "0123456789abcdef" for c in ref.lower()):
                errors.append(f"lock source {src.get('id')} is not pinned to a full 40-char SHA")
    sources_by_id = {s.get("id"): s for s in lock.get("sources", [])}
    lock_commits: dict[str, str] = {}

    # Source manifests, lock pins, registry pins, and notices must agree.
    notices_path = ROOT / "THIRD_PARTY_NOTICES.md"
    notices = notices_path.read_text(encoding="utf-8") if notices_path.is_file() else ""
    if not notices_path.is_file():
        errors.append("missing THIRD_PARTY_NOTICES.md")
    for source_id, directory, manifest_rel in UPSTREAM_SOURCES:
        manifest_path = ROOT / manifest_rel
        if not manifest_path.is_file():
            errors.append(f"missing upstream manifest: {manifest_rel}")
            continue
        manifest = load_yaml_json(manifest_path)
        upstream = manifest.get("upstream", {})
        commit = str(upstream.get("commit", ""))
        if len(commit) != 40 or any(c not in "0123456789abcdef" for c in commit.lower()):
            errors.append(f"{manifest_rel}: upstream commit is not a full 40-char SHA")
        lock_commits[source_id] = commit
        source = sources_by_id.get(source_id)
        if source is None:
            errors.append(f"lock missing source {source_id}")
        else:
            if source.get("pinned_ref") != commit:
                errors.append(f"lock source {source_id} pinned_ref does not match {manifest_rel}")
            expected_version = upstream.get("upstream_version") or (
                f"commit-{str(upstream.get('commit_date', ''))[:10]}"
            )
            if source.get("pinned_version") != expected_version:
                errors.append(f"lock source {source_id} pinned_version does not match {manifest_rel}")
            if str(source.get("retrieved_at", "")) != str(upstream.get("import_date", "")):
                errors.append(f"lock source {source_id} retrieved_at does not match {manifest_rel} import_date")
        if manifest.get("skill_count") != len(manifest.get("skills", [])):
            errors.append(f"{manifest_rel}: skill_count inconsistent")
        if manifest.get("file_count") != sum(len(s.get("files", [])) for s in manifest.get("skills", [])):
            errors.append(f"{manifest_rel}: file_count inconsistent")
        errors.extend(_manifest_digest_errors(manifest_rel, manifest, ROOT))
        if not (directory / "LICENSE").is_file():
            errors.append(f"missing upstream LICENSE in {directory.relative_to(ROOT).as_posix()}")
        elif manifest.get("upstream", {}).get("license_sha256") != sha256_file(directory / "LICENSE"):
            errors.append(f"{manifest_rel}: LICENSE hash does not match")
        if notices:
            for token in ("MIT", commit):
                if token not in notices:
                    errors.append(f"THIRD_PARTY_NOTICES.md missing '{token}'")
            counts = f"({manifest.get('skill_count')} skills, {manifest.get('file_count')} files)"
            if counts not in notices:
                errors.append(f"THIRD_PARTY_NOTICES.md missing counts {counts}")
        if source_id == "obra/superpowers" and "superpowers" not in notices.lower():
            errors.append("THIRD_PARTY_NOTICES.md missing 'superpowers'")
        if source_id == "affaan-m/ECC" and "ECC" not in notices:
            errors.append("THIRD_PARTY_NOTICES.md missing 'ECC'")

    entries = {e.get("name"): e for e in lock.get("skills", [])}
    active = {s["name"]: s for s in active_skills()}
    for name, item in active.items():
        entry = entries.get(name)
        if entry is None:
            errors.append(f"lock missing active skill: {name}")
            continue
        missing = [f for f in REQUIRED_LOCK_FIELDS if f not in entry]
        if missing:
            errors.append(f"lock {name} missing fields {missing}")
        if not entry.get("license"):
            errors.append(f"lock {name} missing license")
        skill_md = ROOT / entry.get("path", "") / "SKILL.md"
        if not skill_md.is_file():
            errors.append(f"lock {name}: missing SKILL.md at {entry.get('path')}")
        elif entry.get("skill_md_sha256") != sha256_file(skill_md):
            errors.append(f"lock {name}: SKILL.md hash drift (regenerate manifest after review)")
        review = entry.get("security_review")
        if not isinstance(review, dict) or not review.get("status"):
            errors.append(f"lock {name}: security_review.status required")
        source_text = str(entry.get("source", ""))
        if source_text.startswith("obra/superpowers@"):
            pin = source_text.split("@", 1)[1].split(" ", 1)[0]
            if pin != lock_commits.get("obra/superpowers"):
                errors.append(f"lock skill {name}: source pin does not match Superpowers manifest")
        elif source_text.startswith("affaan-m/ECC@"):
            pin = source_text.split("@", 1)[1]
            if pin != lock_commits.get("affaan-m/ECC"):
                errors.append(f"lock skill {name}: source pin does not match ECC manifest")
    extra = sorted(set(entries) - set(active))
    if extra:
        errors.append(f"lock lists skills not active: {extra}")

    # Every enabled registry entry has valid license metadata and matching pin.
    registry = load_yaml_json(ROOT / ".agents/skills/pharmaml-skill-router/references/skill-registry.yaml")
    for entry in registry.get("skills", []):
        if not entry.get("license"):
            errors.append(f"registry {entry.get('name')}: missing license")
        src = str(entry.get("source", ""))
        if src.startswith("obra/superpowers@"):
            pin = src.split("@", 1)[1].split(" ", 1)[0]
            if len(pin) != 40:
                errors.append(f"registry {entry.get('name')}: upstream source not pinned to a full SHA")
            elif pin != lock_commits.get("obra/superpowers"):
                errors.append(f"registry {entry.get('name')}: source pin does not match Superpowers manifest")
        elif src.startswith("affaan-m/ECC@"):
            pin = src.split("@", 1)[1]
            if len(pin) != 40:
                errors.append(f"registry {entry.get('name')}: upstream source not pinned to a full SHA")
            elif pin != lock_commits.get("affaan-m/ECC"):
                errors.append(f"registry {entry.get('name')}: source pin does not match ECC manifest")
        elif "@" in src and len(src.split("@", 1)[1].split(" ")[0]) != 40:
            errors.append(f"registry {entry.get('name')}: upstream source not pinned to a full SHA")
        lock_entry = entries.get(entry.get("name"))
        if lock_entry and entry.get("version") != lock_entry.get("version"):
            errors.append(f"registry {entry.get('name')}: version does not match lock")
        if lock_entry and entry.get("source") != lock_entry.get("source"):
            errors.append(f"registry {entry.get('name')}: source does not match lock")
    return errors


def main() -> int:
    errors = validate()
    if errors:
        print(f"license validation FAILED ({len(errors)} error(s)):")
        for error in errors:
            print(f"- {error}")
        return 1
    print("license validation passed")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
