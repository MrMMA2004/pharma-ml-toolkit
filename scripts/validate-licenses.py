#!/usr/bin/env python3
"""Validate Skill licenses, provenance lock, and upstream attribution."""
from __future__ import annotations

import sys
from pathlib import Path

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
    extra = sorted(set(entries) - set(active))
    if extra:
        errors.append(f"lock lists skills not active: {extra}")
    # Upstream license and attribution files.
    if not (SUPERPOWERS_DIR / "LICENSE").is_file():
        errors.append("missing skills/superpowers/LICENSE")
    if not (ECC_DIR / "LICENSE").is_file():
        errors.append("missing skills/ecc/LICENSE")
    if not (ROOT / "THIRD_PARTY_NOTICES.md").is_file():
        errors.append("missing THIRD_PARTY_NOTICES.md")
    else:
        text = (ROOT / "THIRD_PARTY_NOTICES.md").read_text(encoding="utf-8")
        for token in ("superpowers", "ECC", "MIT", "22f0b463", "4adeee67"):
            if token.lower() not in text.lower():
                errors.append(f"THIRD_PARTY_NOTICES.md missing '{token}'")
    # Every enabled registry entry has valid license metadata.
    registry = load_yaml_json(ROOT / ".agents/skills/pharmaml-skill-router/references/skill-registry.yaml")
    for entry in registry.get("skills", []):
        if not entry.get("license"):
            errors.append(f"registry {entry.get('name')}: missing license")
        src = str(entry.get("source", ""))
        if "@" in src and len(src.split("@", 1)[1].split(" ")[0]) != 40:
            errors.append(f"registry {entry.get('name')}: upstream source not pinned to a full SHA")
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
