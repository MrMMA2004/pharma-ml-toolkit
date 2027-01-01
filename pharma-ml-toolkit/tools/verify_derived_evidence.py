"""Verify committed OpenAPI, frontend types and QA evidence are current.

The connection audit embeds the source revision in two provenance labels.
Those short SHA markers are expected to differ between a PR head and its
synthetic merge commit; all remaining audit content is compared exactly.
"""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path
from typing import Final

ROOT: Final[Path] = Path(__file__).resolve().parents[1]
GENERATED_PATHS: Final[tuple[str, ...]] = (
    "contracts/openapi.json",
    "frontend/src/types/api.d.ts",
    "docs/QA/R441_ARCHITECTURE_MEASUREMENTS.json",
    "docs/QA/BACKEND_FRONTEND_CONNECTION_AUDIT_R424.md",
)


def _replace_revision_after(content: str, marker: str) -> str:
    """Replace an eight-character hexadecimal revision after a fixed marker."""
    marker_at = content.find(marker)
    if marker_at < 0:
        return content
    start = marker_at + len(marker)
    candidate = content[start : start + 8]
    if (
        len(candidate) != 8
        or content[start + 8 : start + 9] != "`"
        or any(char not in "0123456789abcdef" for char in candidate)
    ):
        return content
    return content[:start] + "<HEAD>" + content[start + 8 :]



def canonical_json(content: str) -> str:
    """Return stable JSON with recursively sorted object keys."""
    return json.dumps(json.loads(content), sort_keys=True, separators=(",", ":"))


def normalize_audit(content: str) -> str:
    """Normalize only the two generated source-HEAD labels."""
    first_marker = "`tools/connection_audit.py` at HEAD" + chr(10) + "`"
    content = _replace_revision_after(content, first_marker)
    return _replace_revision_after(content, "Generated at HEAD `")


def committed_content(relative_path: str) -> str:
    """Read a file from the checked-out commit, not the modified worktree."""
    repository_root = Path(
        subprocess.run(
            ["git", "rev-parse", "--show-toplevel"],
            cwd=ROOT,
            check=True,
            capture_output=True,
            text=True,
            encoding="utf-8",
        ).stdout.strip()
    )
    project_prefix = ROOT.relative_to(repository_root)
    git_path = (
        (project_prefix / relative_path).as_posix()
        if project_prefix != Path(".")
        else relative_path
    )
    completed = subprocess.run(
        ["git", "show", f"HEAD:{git_path}"],
        cwd=repository_root,
        check=True,
        capture_output=True,
        text=True,
        encoding="utf-8",
    )
    return completed.stdout


def verify_generated_evidence() -> list[str]:
    """Return paths whose generated worktree output differs from HEAD."""
    stale: list[str] = []
    for relative_path in GENERATED_PATHS:
        committed = committed_content(relative_path)
        generated = (ROOT / relative_path).read_text(encoding="utf-8")
        if relative_path.endswith("R441_ARCHITECTURE_MEASUREMENTS.json"):
            matches = canonical_json(committed) == canonical_json(generated)
        elif relative_path.endswith("BACKEND_FRONTEND_CONNECTION_AUDIT_R424.md"):
            matches = normalize_audit(committed) == normalize_audit(generated)
        else:
            matches = committed == generated
        if matches:
            print(f"verified generated evidence: {relative_path}")
        else:
            stale.append(relative_path)
    return stale


def main() -> int:
    stale = verify_generated_evidence()
    if stale:
        print(
            "Generated API/QA evidence is stale. Regenerate and commit these files "
            "from a normal branch commit before merging:",
            file=sys.stderr,
        )
        for path in stale:
            print(f"  - {path}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
