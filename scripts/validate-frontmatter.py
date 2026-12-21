#!/usr/bin/env python3
"""Validate SKILL.md frontmatter, references, names, and registry coverage.

Stdlib only. Exit 0 when valid, 1 with a list of errors otherwise.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scripts.skills_lib import (  # noqa: E402
    AGENTS_SKILLS,
    CATEGORY_DIRS,
    MIRROR_REGISTRY_PATH,
    NAME_RE,
    REGISTRY_PATH,
    active_skills,
    load_yaml_json,
    markdown_local_links,
    parse_frontmatter,
)

REQUIRED_REGISTRY_FIELDS = (
    "name", "category", "description", "trigger_keywords",
    "positive_examples", "negative_examples", "task_classes",
    "prerequisites", "optional_dependencies", "related_skills",
    "conflicting_skills", "priority", "risk_level", "verification",
)


def _authored(item: dict[str, Any]) -> bool:
    return item["source"] == "pharma-ml-custom"


def validate_structure() -> list[str]:
    errors: list[str] = []
    if not AGENTS_SKILLS.is_dir():
        return [f"missing canonical directory: {AGENTS_SKILLS}"]
    for child in sorted(AGENTS_SKILLS.iterdir()):
        if child.is_symlink():
            errors.append(f"symlink forbidden in .agents/skills: {child}")
            continue
        if child.is_dir():
            if child.name in CATEGORY_DIRS:
                for sub in sorted(child.iterdir()):
                    if sub.is_symlink():
                        errors.append(f"symlink forbidden: {sub}")
                    if sub.is_dir() and not (sub / "SKILL.md").is_file():
                        errors.append(f"category skill missing SKILL.md: {sub}")
                    elif sub.is_file() and sub.name not in ("README.md",):
                        errors.append(f"unexpected file in category dir: {sub}")
            elif not (child / "SKILL.md").is_file():
                errors.append(f"skill directory missing SKILL.md: {child}")
        elif child.name not in ("README.md",):
            errors.append(f"unexpected file under .agents/skills: {child}")
    for p in AGENTS_SKILLS.rglob("*"):
        if p.is_symlink():
            errors.append(f"symlink forbidden: {p}")
    return errors


def validate_frontmatter() -> list[str]:
    errors: list[str] = []
    seen_names: dict[str, str] = {}
    seen_desc: dict[str, str] = {}
    for item in active_skills():
        path = ROOT / item["skill_md"]
        rel = item["skill_md"]
        fm, body = parse_frontmatter(path)
        if not fm:
            errors.append(f"{rel}: missing YAML frontmatter")
            continue
        name = fm.get("name")
        desc = fm.get("description")
        if not isinstance(name, str) or not name.strip():
            errors.append(f"{rel}: missing name")
            continue
        if not NAME_RE.match(name):
            errors.append(f"{rel}: invalid skill name {name!r}")
        if name != path.parent.name:
            errors.append(f"{rel}: name {name!r} does not match directory {path.parent.name!r}")
        if not isinstance(desc, str) or not desc.strip():
            errors.append(f"{rel}: missing description")
        else:
            if len(desc) > 1024:
                errors.append(f"{rel}: description is {len(desc)} chars (max 1024)")
            if len(desc.strip()) < 20:
                errors.append(f"{rel}: description too short")
            lower = desc.lower()
            if _authored(item) and "use when" not in lower:
                errors.append(f"{rel}: description must start with/contain 'Use when'")
            if _authored(item) and "do not use" not in lower:
                errors.append(f"{rel}: description must state when not to use it")
            key = " ".join(lower.split())
            if key in seen_desc and seen_desc[key] != name:
                errors.append(f"{rel}: description duplicates {seen_desc[key]}")
            seen_desc[key] = name
        if name in seen_names and seen_names[name] != rel:
            errors.append(f"duplicate skill name {name!r}: {seen_names[name]} and {rel}")
        seen_names[name] = rel
        license_value = fm.get("license")
        if _authored(item) and license_value != "MIT":
            errors.append(f"{rel}: custom skill must declare license: MIT")
        metadata = fm.get("metadata")
        if metadata is not None and not isinstance(metadata, dict):
            errors.append(f"{rel}: metadata must be a mapping")
        if _authored(item):
            if not isinstance(metadata, dict) or metadata.get("source") != "pharma-ml-custom":
                errors.append(f"{rel}: metadata.source must be pharma-ml-custom")
            if not isinstance(metadata, dict) or not metadata.get("version"):
                errors.append(f"{rel}: metadata.version missing")
            if "TODO" in body or "FIXME" in body:
                errors.append(f"{rel}: placeholder TODO/FIXME found in authored skill")
        # Local reference links must resolve against the skill directory.
        # Upstream verbatim imports may contain illustrative example links to
        # files outside the curated subset; those are pinned and not edited.
        if _authored(item):
            for target in markdown_local_links(body):
                if target.startswith("/"):
                    errors.append(f"{rel}: absolute local link not allowed: {target}")
                    continue
                resolved = (path.parent / target).resolve()
                if not resolved.exists():
                    errors.append(f"{rel}: missing reference target {target}")
        for py in sorted(path.parent.rglob("*.py")):
            try:
                compile(py.read_text(encoding="utf-8"), str(py), "exec")
            except SyntaxError as exc:
                errors.append(f"{py.relative_to(ROOT)}: Python syntax error: {exc}")
    return errors


def validate_registry() -> list[str]:
    errors: list[str] = []
    if not REGISTRY_PATH.is_file():
        return ["missing router skill registry"]
    try:
        registry = load_yaml_json(REGISTRY_PATH)
    except (json.JSONDecodeError, ValueError) as exc:
        return [f"registry is not valid JSON-compatible YAML: {exc}"]
    if not MIRROR_REGISTRY_PATH.is_file() or MIRROR_REGISTRY_PATH.read_bytes() != REGISTRY_PATH.read_bytes():
        errors.append("manifests/skill-registry.yaml differs from router references copy")
    entries = registry.get("skills", [])
    names: dict[str, dict[str, Any]] = {}
    for entry in entries:
        missing = [k for k in REQUIRED_REGISTRY_FIELDS if k not in entry]
        if missing:
            errors.append(f"registry {entry.get('name', '?')}: missing fields {missing}")
        name = entry.get("name")
        if name in names:
            errors.append(f"registry: duplicate skill {name}")
        names[name] = entry
        if entry.get("path"):
            skill_md = ROOT / entry["path"] / "SKILL.md"
            if not skill_md.is_file():
                errors.append(f"registry {name}: path missing SKILL.md: {entry['path']}")
        if not entry.get("positive_examples") or not entry.get("negative_examples"):
            errors.append(f"registry {name}: positive and negative examples required")
        if not entry.get("task_classes"):
            errors.append(f"registry {name}: task_classes required")
    active = {s["name"] for s in active_skills()}
    missing_skills = sorted(active - set(names))
    extra_skills = sorted(set(names) - active)
    if missing_skills:
        errors.append(f"registry missing active skills: {missing_skills}")
    if extra_skills:
        errors.append(f"registry lists unknown skills: {extra_skills}")
    # Excessive trigger overlap heuristic among enabled skills.
    enabled = [e for e in entries if e.get("enabled", True)]
    for i, left in enumerate(enabled):
        left_terms = {t.lower().strip() for t in left.get("trigger_keywords", []) if t.strip()}
        if len(left_terms) < 3:
            continue
        for right in enabled[i + 1:]:
            right_terms = {t.lower().strip() for t in right.get("trigger_keywords", []) if t.strip()}
            if len(right_terms) < 3:
                continue
            overlap = len(left_terms & right_terms)
            union = len(left_terms | right_terms)
            if union and overlap / union > 0.6:
                errors.append(
                    f"excessive trigger overlap {left['name']} vs {right['name']} "
                    f"({overlap}/{union} shared keywords)"
                )
    required_classes = {
        "repository-exploration", "new-feature", "bug-fix", "refactoring",
        "architecture-change", "security-review", "testing", "ml-development",
        "cheminformatics", "frontend-development", "backend-development",
        "database-changes", "desktop-integration", "performance-optimization",
        "documentation", "ci-cd", "release-preparation", "full-project-audit",
    }
    missing_classes = sorted(required_classes - set(registry.get("task_classes", {})))
    if missing_classes:
        errors.append(f"registry missing task classes: {missing_classes}")
    for cls, spec in registry.get("task_classes", {}).items():
        for name in spec.get("mandatory", []):
            if name not in names:
                errors.append(f"task class {cls}: mandatory unknown skill {name}")
        for entry in spec.get("conditional", []) + spec.get("optional", []):
            if entry.get("skill") not in names:
                errors.append(f"task class {cls}: unknown conditional skill {entry.get('skill')}")
    return errors


def validate_all() -> list[str]:
    return validate_structure() + validate_frontmatter() + validate_registry()


def main() -> int:
    errors = validate_all()
    if errors:
        print(f"frontmatter validation FAILED ({len(errors)} error(s)):")
        for error in errors:
            print(f"- {error}")
        return 1
    print(f"frontmatter validation passed: {len(active_skills())} active skills, "
          f"{len(load_yaml_json(REGISTRY_PATH)['skills'])} registry entries")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
