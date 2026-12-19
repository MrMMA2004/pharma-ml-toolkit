#!/usr/bin/env python3
"""pharmaml_skill_validator — part29 Phase J validator (r724).

Validates every `skills/pharmaml-*/SKILL.md` pack for:
  (a) YAML frontmatter with `name` + concise `description`;
  (b) the required sections (triggers, non-triggers, source
      inspection, step-by-step workflow, safety constraints, tests,
      deliverables, links, limitations, escalation rules);
  (c) local references (repository-relative paths mentioned in each
      pack) actually existing in the tree;
  (d) URL links (http/https) being well-formed absolute references.

Also validates `skills/PHARMAML_SKILLS_INDEX.md` lists every pack with
category/trigger/path.

Exit code 0 = all packs valid; non-zero = the first failure list.
Run: `python3 skills/pharmaml_skill_validator.py`
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
PACKS_DIR = REPO / "skills"
PACK_PREFIX = "pharmaml-"

REQUIRED_SECTIONS = [
    "## Triggers",
    "## Non-triggers",
    "## Source inspection",
    "## Step-by-step workflow",
    "## Safety constraints",
    "## Tests",
    "## Deliverables",
    "## Links",
    "## Limitations",
    "## Escalation rules",
]
PATH_RE = re.compile(
    r"(?:pharma-ml-toolkit/|scratch/|skills/|scripts/|tests/|docs/)"
    r"[A-Za-z0-9_./-]+\.(?:md|py|ts|tsx|txt|json|toml|yml|yaml|sh)"
)
URL_RE = re.compile(r"https?://[^\s)>\]]+")


def parse_frontmatter(text: str) -> dict[str, str]:
    if not text.startswith("---\n"):
        return {}
    end = text.find("\n---", 3)
    if end == -1:
        return {}
    fm: dict[str, str] = {}
    for line in text[4:end].splitlines():
        if ":" in line:
            key, _, val = line.partition(":")
            fm[key.strip()] = val.strip()
    return fm


def validate_pack(path: Path) -> list[str]:
    errors: list[str] = []
    text = path.read_text(encoding="utf-8")
    name = path.parent.name

    fm = parse_frontmatter(text)
    if not fm:
        errors.append(f"{name}: missing YAML frontmatter")
    else:
        if fm.get("name") != name:
            errors.append(f"{name}: frontmatter name {fm.get('name')!r} != pack dir name")
        desc = fm.get("description", "")
        if not desc:
            errors.append(f"{name}: frontmatter description missing")
        elif len(desc) > 400:
            errors.append(f"{name}: frontmatter description not concise ({len(desc)} chars)")

    for section in REQUIRED_SECTIONS:
        if section not in text:
            errors.append(f"{name}: missing required section {section!r}")

    # local references must exist in the tree — toolkit-relative docs
    # paths resolve under pharma-ml-toolkit/ per the repo's doc convention
    for ref in PATH_RE.findall(text):
        if not (REPO / ref).exists() and not (REPO / "pharma-ml-toolkit" / ref).exists():
            errors.append(f"{name}: dangling local reference {ref}")

    # URL links must be well-formed (scheme + host + path-ish)
    for url in URL_RE.findall(text):
        if not re.match(r"https?://[A-Za-z0-9.\-]+(/[^\s]*)?$", url.rstrip(".,")):
            errors.append(f"{name}: malformed URL {url}")

    if len(text) < 2000:
        errors.append(f"{name}: suspiciously thin SKILL.md ({len(text)} chars)")
    return errors


def validate_index(packs: list[str]) -> list[str]:
    errors: list[str] = []
    index_path = PACKS_DIR / "PHARMAML_SKILLS_INDEX.md"
    if not index_path.is_file():
        return [f"missing index: {index_path}"]
    index = index_path.read_text(encoding="utf-8")
    for pack in packs:
        if pack not in index:
            errors.append(f"index missing pack {pack}")
        if f"skills/{pack}/SKILL.md" not in index:
            errors.append(f"index missing path for {pack}")
    return errors


def main() -> int:
    packs = sorted(
        p.name for p in PACKS_DIR.iterdir()
        if p.is_dir() and p.name.startswith(PACK_PREFIX)
    )
    if not packs:
        print("no pharmaml-* packs found")
        return 1
    errors: list[str] = []
    for pack in packs:
        skill = PACKS_DIR / pack / "SKILL.md"
        if not skill.is_file():
            errors.append(f"{pack}: missing SKILL.md")
            continue
        errors.extend(validate_pack(skill))
    errors.extend(validate_index(packs))
    if errors:
        print("VALIDATION FAILED:")
        for e in errors:
            print(f"  - {e}")
        return 1
    print(f"pharmaml skills valid: {len(packs)} packs "
          f"({', '.join(packs)}) — frontmatter, sections, local refs, URLs, index all green")
    return 0


if __name__ == "__main__":
    sys.exit(main())
