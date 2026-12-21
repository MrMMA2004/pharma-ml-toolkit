#!/usr/bin/env python3
"""Shared stdlib-only helpers for the PharmaML Skills Ecosystem.

No third-party packages are required. Registry files use JSON syntax, which is
valid YAML 1.2, so the same bytes parse with json.loads here and PyYAML in
other tools.
"""
from __future__ import annotations

import hashlib
import json
import re
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
AGENTS_DIR = ROOT / ".agents"
AGENTS_SKILLS = AGENTS_DIR / "skills"
ROUTER_DIR = AGENTS_SKILLS / "pharmaml-skill-router"
SUPERPOWERS_DIR = ROOT / "skills" / "superpowers"
ECC_DIR = ROOT / "skills" / "ecc"
PROJECT_SKILLS_DIR = ROOT / "skills"
MANIFESTS = ROOT / "manifests"
REGISTRY_PATH = ROUTER_DIR / "references" / "skill-registry.yaml"
MIRROR_REGISTRY_PATH = MANIFESTS / "skill-registry.yaml"
LOCK_PATH = MANIFESTS / "skills.lock.json"
COMPATIBILITY_PATH = MANIFESTS / "compatibility.json"
UPSTREAM_SOURCES_PATH = MANIFESTS / "upstream-sources.json"
DOCS_DIR = ROOT / "docs" / "skills"

CATEGORY_DIRS = ("core", "python", "scientific", "pharmaceutical", "frontend",
                 "backend", "desktop", "devops", "specialized", "optional")
NAME_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
SKIP_DIR_NAMES = {"references", "scripts", "assets", "tests", "__pycache__"}


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def sha256_tree(path: Path) -> str:
    digest = hashlib.sha256()
    for item in sorted(p for p in path.rglob("*") if p.is_file()):
        rel = item.relative_to(path).as_posix()
        digest.update(rel.encode("utf-8"))
        digest.update(b"\0")
        digest.update(item.read_bytes())
        digest.update(b"\0")
    return digest.hexdigest()


def parse_scalar(raw: str) -> Any:
    value = raw.strip()
    if not value:
        return ""
    if value.startswith('"') and value.endswith('"'):
        try:
            return json.loads(value)
        except json.JSONDecodeError:
            return value[1:-1]
    if value.startswith("'") and value.endswith("'"):
        return value[1:-1].replace("''", "'")
    lowered = value.lower()
    if lowered in ("true", "false"):
        return lowered == "true"
    if lowered in ("null", "~"):
        return None
    if re.fullmatch(r"-?\d+", value):
        return int(value)
    return value


def parse_frontmatter(path: Path) -> tuple[dict[str, Any], str]:
    """Parse a SKILL.md file into (frontmatter, body).

    Supports the YAML subset used by skills: top-level scalar keys, nested
    mappings, and literal/folded block scalars. Returns ({}, text) when the
    file has no frontmatter.
    """
    text = path.read_text(encoding="utf-8")
    lines = text.splitlines()
    if not lines or lines[0].strip() != "---":
        return {}, text
    end = None
    for idx in range(1, len(lines)):
        if lines[idx].strip() == "---":
            end = idx
            break
    if end is None:
        return {}, text
    header = lines[1:end]
    data: dict[str, Any] = {}
    current_key: str | None = None
    nested: dict[str, Any] | None = None
    i = 0
    while i < len(header):
        line = header[i]
        if not line.strip() or line.lstrip().startswith("#"):
            i += 1
            continue
        indent = len(line) - len(line.lstrip(" "))
        stripped = line.strip()
        if indent == 0 and ":" in stripped:
            key, rest = stripped.split(":", 1)
            key = key.strip()
            rest = rest.strip()
            current_key = key
            if rest in ("|", ">", "|-", ">-"):
                folded = rest.startswith(">")
                block: list[str] = []
                i += 1
                while i < len(header):
                    nxt = header[i]
                    if not nxt.strip():
                        block.append("")
                        i += 1
                        continue
                    nxt_indent = len(nxt) - len(nxt.lstrip(" "))
                    if nxt_indent <= indent:
                        break
                    block.append(nxt.strip())
                    i += 1
                data[key] = (" " if folded else "\n").join(block).strip()
                nested = None
                current_key = None
                continue
            if rest == "":
                data[key] = {}
                nested = data[key]
            else:
                data[key] = parse_scalar(rest)
                nested = None
        elif indent > 0 and nested is not None and ":" in stripped:
            key, rest = stripped.split(":", 1)
            nested[key.strip()] = parse_scalar(rest)
        i += 1
    _ = current_key
    body = "\n".join(lines[end + 1:])
    return data, body


def load_yaml_json(path: Path) -> dict[str, Any]:
    with path.open(encoding="utf-8") as handle:
        data = json.load(handle)
    if not isinstance(data, dict):
        raise ValueError(f"{path}: top-level value must be a mapping")
    return data


def dump_json(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2, ensure_ascii=True) + "\n",
                    encoding="utf-8")


def discover_agents_skills() -> list[dict[str, Any]]:
    """Discover every SKILL.md below .agents/skills (flat or one category deep)."""
    found: list[dict[str, Any]] = []
    if not AGENTS_SKILLS.is_dir():
        return found
    for skill_md in sorted(AGENTS_SKILLS.rglob("SKILL.md")):
        rel = skill_md.relative_to(AGENTS_SKILLS)
        parts = rel.parts
        if len(parts) == 2:
            name = parts[0]
            category = "specialized" if name == "pharmaml-skill-router" else "curated"
        elif len(parts) == 3 and parts[0] in CATEGORY_DIRS:
            name, category = parts[1], parts[0]
        else:
            continue
        source = "curated-ecc" if category == "curated" else "pharma-ml-custom"
        found.append({
            "name": name,
            "category": category,
            "path": skill_md.parent.relative_to(ROOT).as_posix(),
            "skill_md": skill_md.relative_to(ROOT).as_posix(),
            "source": source,
        })
    return found


def discover_superpowers_skills() -> list[dict[str, Any]]:
    found: list[dict[str, Any]] = []
    if not SUPERPOWERS_DIR.is_dir():
        return found
    for skill_md in sorted(SUPERPOWERS_DIR.glob("*/SKILL.md")):
        found.append({
            "name": skill_md.parent.name,
            "category": "core",
            "path": skill_md.parent.relative_to(ROOT).as_posix(),
            "skill_md": skill_md.relative_to(ROOT).as_posix(),
            "source": "upstream-superpowers",
        })
    return found


def active_skills() -> list[dict[str, Any]]:
    """Canonical active skill inventory (curated ECC + custom + superpowers)."""
    return discover_agents_skills() + discover_superpowers_skills()


def markdown_local_links(body: str) -> list[str]:
    links: list[str] = []
    for match in re.finditer(r"\[[^\]]*\]\(([^)]+)\)", body):
        target = match.group(1).strip().strip("<>").split("#", 1)[0]
        if not target or target.startswith(("http://", "https://", "mailto:")):
            continue
        if target.startswith("data:"):
            continue
        links.append(target)
    return links


def word_match(term: str, text: str) -> bool:
    escaped = re.escape(term.lower())
    return re.search(rf"(?<![a-z0-9]){escaped}(?![a-z0-9])", text.lower()) is not None
