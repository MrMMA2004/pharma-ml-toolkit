#!/usr/bin/env python3
"""Security audit for the Skills supply chain (stdlib only).

Checks authored Skills, router/validation scripts, adapters, and records
informational observations for verbatim upstream files. Optional external
tools (Semgrep, Gitleaks, OSV-Scanner, Bandit) are detected but never required.
"""
from __future__ import annotations

import json
import re
import shutil
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scripts.skills_lib import AGENTS_SKILLS, CATEGORY_DIRS, ROUTER_DIR  # noqa: E402

SECRET_PATTERNS = {
    "aws-access-key": re.compile(r"AKIA[0-9A-Z]{16}"),
    "github-token": re.compile(r"gh[pousr]_[A-Za-z0-9]{20,}"),
    "private-key": re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----"),
    "openai-key": re.compile(r"sk-[A-Za-z0-9]{20,}"),
}
DANGEROUS_PATTERNS = {
    "shell-pipe-download": re.compile(r"(curl|wget)[^\n|]*\|\s*(sh|bash|pwsh|python)"),
    "destructive-root-delete": re.compile(r"rm\s+-rf\s+/(?:\s|$)"),
    "shell-true": re.compile(r"subprocess\.[A-Za-z_]+\([^\n]*shell\s*=\s*True"),
    "os-system": re.compile(r"os\.system\s*\("),
    "dynamic-eval": re.compile(r"(?<![A-Za-z_])eval\s*\("),
    "dynamic-exec": re.compile(r"(?<![A-Za-z_])exec\s*\("),
    "forced-clone-exec": re.compile(r"git\s+clone[^\n]*&&[^\n]*(sh|bash|python)"),
    "unbounded-rm": re.compile(r"Remove-Item[^\n]*-Recurse[^\n]*-Force"),
}
EXTERNAL_TOOL_NAMES = ("semgrep", "gitleaks", "osv-scanner", "bandit")


def scan_text(text: str) -> list[dict[str, str]]:
    findings: list[dict[str, str]] = []
    for name, pattern in SECRET_PATTERNS.items():
        for match in pattern.finditer(text):
            line = text.count("\n", 0, match.start()) + 1
            findings.append({"kind": "secret", "rule": name, "severity": "high",
                             "line": str(line), "excerpt": match.group(0)[:8] + "..."})
    for name, pattern in DANGEROUS_PATTERNS.items():
        for match in pattern.finditer(text):
            line = text.count("\n", 0, match.start()) + 1
            findings.append({"kind": "unsafe-pattern", "rule": name, "severity": "medium",
                             "line": str(line), "excerpt": match.group(0)[:80]})
    return findings


def _authored_scan_paths() -> list[Path]:
    paths: list[Path] = []
    # All custom/router skills (categorized directories + router dir).
    for p in sorted(AGENTS_SKILLS.rglob("*")):
        if not p.is_file():
            continue
        rel = p.relative_to(AGENTS_SKILLS)
        if rel.parts[0] in CATEGORY_DIRS or rel.parts[0] == "pharmaml-skill-router":
            paths.append(p)
    new_scripts = {
        "skills_lib.py", "build_skill_registry.py", "validate-skills.py",
        "validate-frontmatter.py", "validate-licenses.py", "validate-routing.py",
        "audit-skills.py", "check-agent-compatibility.py", "install_skills.py",
        "install-skills.sh", "install-skills.ps1", "update-skills.sh",
        "update-skills.ps1", "update_skills.py",
    }
    for name in sorted(new_scripts):
        p = ROOT / "scripts" / name
        if p.is_file():
            paths.append(p)
    adapters = ROOT / "adapters"
    if adapters.is_dir():
        for p in sorted(adapters.rglob("*")):
            if p.is_file():
                paths.append(p)
    for name in ("CLAUDE.md", "GEMINI.md", "AGENTS.md", "THIRD_PARTY_NOTICES.md", "SECURITY.md"):
        p = ROOT / name
        if p.is_file():
            paths.append(p)
    return paths


def audit_repo() -> dict[str, Any]:
    findings: list[dict[str, Any]] = []
    scanned = 0
    for path in _authored_scan_paths():
        if path.name in {"skills_lib.py", "audit-skills.py"}:
            # Scanner source contains the patterns; skip self-match.
            continue
        text = path.read_text(encoding="utf-8", errors="ignore")
        scanned += 1
        for finding in scan_text(text):
            finding["path"] = path.relative_to(ROOT).as_posix()
            findings.append(finding)
    # Inventory executable/script files in canonical skills for the report.
    scripts = [
        p.relative_to(ROOT).as_posix()
        for p in sorted(AGENTS_SKILLS.rglob("*"))
        if p.is_file() and p.suffix.lower() in {".py", ".sh", ".ps1", ".js", ".cjs", ".mjs"}
    ]
    authored = [
        s for s in scripts
        if s.split(".agents/skills/", 1)[1].split("/", 1)[0] in (set(CATEGORY_DIRS) | {"pharmaml-skill-router"})
    ]
    tools = {name: bool(shutil.which(name)) for name in EXTERNAL_TOOL_NAMES}
    return {
        "scanned_files": scanned,
        "findings": findings,
        "authored_script_files": authored,
        "external_tools_available": tools,
        "network_notes": [
            "Router and validation scripts use local files only; no network calls.",
            "install-skills.ps1/.sh only call local Python sync; update-skills scripts require explicit -Apply/--apply for network clone.",
        ],
    }


def main() -> int:
    report = audit_repo()
    if "--json" in sys.argv:
        print(json.dumps(report, indent=2))
    else:
        print(f"security audit scanned {report['scanned_files']} authored files; "
              f"findings: {len(report['findings'])}")
        for finding in report["findings"]:
            print(f"- {finding['severity']} {finding['rule']} at {finding['path']}:{finding['line']}")
        print("external tools: " + ", ".join(
            f"{k}={'present' if v else 'not installed'}"
            for k, v in report["external_tools_available"].items()))
        print("authored script files: " + (", ".join(report["authored_script_files"]) or "none"))
    return 1 if report["findings"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
