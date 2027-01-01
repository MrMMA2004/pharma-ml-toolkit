#!/usr/bin/env python3
"""Check root agent instruction files, adapters, and skill paths."""
from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scripts.skills_lib import COMPATIBILITY_PATH, load_yaml_json  # noqa: E402

CHECKS: list[tuple[str, str, list[str]]] = [
    ("AGENTS.md", "AGENTS.md", ["pharmaml-skill-router", "docs/skills/README.md", ".agents/skills/"]),
    ("CLAUDE.md", "CLAUDE.md", ["AGENTS.md", ".claude/skills", "install_skills.py", "pharmaml-skill-router"]),
    ("GEMINI.md", "GEMINI.md", ["AGENTS.md", ".agents/skills", "pharmaml-skill-router"]),
    (".cursor/rules/pharmaml-skills.mdc", ".cursor/rules/pharmaml-skills.mdc", ["AGENTS.md", ".agents/skills", "pharmaml-skill-router"]),
    ("adapters/README.md", "adapters/README.md", ["codex", "claude-code", "cursor", "gemini-cli", "generic"]),
    ("adapters/codex/README.md", "adapters/codex/README.md", [".agents/skills", "AGENTS.md"]),
    ("adapters/claude-code/README.md", "adapters/claude-code/README.md", [".claude/skills", "install_skills.py"]),
    ("adapters/cursor/README.md", "adapters/cursor/README.md", [".agents/skills", "AGENTS.md"]),
    ("adapters/gemini-cli/README.md", "adapters/gemini-cli/README.md", [".agents/skills", "GEMINI.md"]),
    ("adapters/generic/README.md", "adapters/generic/README.md", ["route.py", "AGENTS.md"]),
]
AGENT_BINARIES = {
    "codex": ["codex"],
    "claude_code": ["claude"],
    "cursor": ["cursor", "cursor-agent"],
    "gemini_cli": ["gemini"],
}
REQUIRED_AGENTS = ("codex", "claude_code", "cursor", "gemini_cli", "generic")


def validate() -> tuple[list[str], dict[str, str]]:
    errors: list[str] = []
    for label, rel, tokens in CHECKS:
        path = ROOT / rel
        if not path.is_file():
            errors.append(f"missing agent file: {rel}")
            continue
        text = path.read_text(encoding="utf-8")
        for token in tokens:
            if token not in text:
                errors.append(f"{rel}: missing reference '{token}'")
    if not COMPATIBILITY_PATH.is_file():
        errors.append("missing manifests/compatibility.json")
    else:
        compat = load_yaml_json(COMPATIBILITY_PATH)
        agents = compat.get("agents", {})
        for name in REQUIRED_AGENTS:
            if name not in agents:
                errors.append(f"compatibility registry missing agent: {name}")
                continue
            entry = agents[name]
            if entry.get("config_status") != "Implemented":
                errors.append(f"compatibility {name}: config_status must be Implemented")
            if "official_reference" not in entry and name != "generic":
                errors.append(f"compatibility {name}: missing official_reference")
        if compat.get("canonical_source") != ".agents/skills":
            errors.append("compatibility canonical_source must be .agents/skills")
    # Canonical paths referenced by Codex/Cursor/Gemini must have SKILL.md.
    canonical = ROOT / ".agents/skills/pharmaml-skill-router/SKILL.md"
    if not canonical.is_file():
        errors.append("missing canonical router SKILL.md")
    installed: dict[str, str] = {}
    for agent, binaries in AGENT_BINARIES.items():
        found = next((shutil.which(b) for b in binaries if shutil.which(b)), None)
        installed[agent] = found or "not installed"
    return errors, installed


def main() -> int:
    errors, installed = validate()
    if "--json" in sys.argv:
        print(json.dumps({"errors": errors, "agent_binaries": installed}, indent=2))
    else:
        for agent, state in installed.items():
            print(f"{agent}: {state}")
        if errors:
            print(f"agent compatibility FAILED ({len(errors)} error(s)):")
            for error in errors:
                print(f"- {error}")
        else:
            print("agent compatibility check passed: configs implemented; "
                  "runtime status reported above")
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
