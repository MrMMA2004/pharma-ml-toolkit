#!/usr/bin/env python
"""Drift guard for the Part 35 Phase 4 capability matrix.

The matrix (``docs/QA/PART35_PHASE4_CAPABILITY_MATRIX.md``) is
documentation, and it has drifted in the past: rows named files that
were renamed or removed, routes that no longer exist, and a capability
stayed Partial after its panel shipped.  This tool re-derives every
row's factual claims from live evidence:

* every backticked file path in a table row must exist in the tree
  (``ml/sar.py`` resolves under ``src/pharmaml/``, ``tests/...`` and
  ``frontend/...`` under the project root, and bare filenames resolve
  by basename anywhere in the project);
* every ``VERB /path`` route cited in a table row must be a live path
  in ``contracts/openapi.json`` (a shorthand without ``/api/v1`` is
  prefixed);
* every capability row's Class cell must be one of ``V`` / ``E`` /
  ``P`` / ``M`` (an optional parenthetical note may follow);
* a row classified ``P`` or ``M`` that cites both an existing React
  UI file and an existing API route is flagged for re-checking — that
  is the exact multi-task drift shape (the panel existed while the
  row stayed Partial).

Usage (from pharma-ml-toolkit/):

    python tools/capability_matrix_guard.py            # report + exit code
    python tools/capability_matrix_guard.py --check    # exit 1 on drift
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

PROJECT = Path(__file__).resolve().parent.parent
ROOT = PROJECT.parent
MATRIX = PROJECT / "docs" / "QA" / "PART35_PHASE4_CAPABILITY_MATRIX.md"
CONTRACT = PROJECT / "contracts" / "openapi.json"

PATH_SUFFIXES = (
    ".py",
    ".ts",
    ".tsx",
    ".yml",
    ".yaml",
    ".json",
    ".md",
    ".toml",
)

_ROUTE_RE = re.compile(
    r"\b(GET|POST|PUT|DELETE|PATCH)\s+(/[A-Za-z0-9_./{}*-]+)"
)
_CLASS_RE = re.compile(r"^[VEPM](?:\s*\(|$)")
_SEPARATOR_RE = re.compile(r"^\|[\s\-:|]+\|$")
_UI_FILE_RE = re.compile(r".*(?:Panel|Lane)\.tsx$|.*client\.ts$")


def _table_rows(text: str) -> list[str]:
    """Markdown table body rows (header + separator lines excluded)."""
    rows: list[str] = []
    lines = text.splitlines()
    for index, line in enumerate(lines):
        if not line.startswith("|") or _SEPARATOR_RE.match(line):
            continue
        following = lines[index + 1] if index + 1 < len(lines) else ""
        if _SEPARATOR_RE.match(following):
            continue  # the header row of a table
        rows.append(line)
    return rows


def _cells(row: str) -> list[str]:
    inner = row.strip()
    if inner.startswith("|"):
        inner = inner[1:]
    if inner.endswith("|"):
        inner = inner[:-1]
    return [cell.strip() for cell in inner.split("|")]


def _looks_like_path(token: str) -> bool:
    if "*" in token or token.startswith("http"):
        return False
    if token.endswith("/"):
        return True
    return token.lower().endswith(PATH_SUFFIXES)


def _resolve_path(token: str, project: Path) -> Path | None:
    """Resolve one backticked path token to an existing path, else None."""
    token = token.strip()
    if not token or "*" in token:
        return None
    root = project.parent
    if "/" in token:
        candidates = (
            project / token,
            project / "src" / "pharmaml" / token,
            root / token,
        )
        for candidate in candidates:
            if candidate.exists():
                return candidate
        return None
    # bare filename: resolve by basename anywhere in the project
    for match in project.rglob(token):
        if match.is_file():
            return match
    for match in root.glob(token):
        if match.is_file():
            return match
    return None


def _normalize_route(path: str) -> str:
    path = path.rstrip(".,;:")
    if not path.startswith("/api/v1"):
        path = "/api/v1" + path
    return path


def check_matrix(
    matrix_path: Path | None = None,
    contract_path: Path | None = None,
    repo: Path | None = None,
) -> list[str]:
    """Return the drift findings for one matrix snapshot (empty = clean)."""
    repo = repo or PROJECT
    matrix_path = matrix_path or MATRIX
    contract_path = contract_path or CONTRACT
    findings: list[str] = []
    if not matrix_path.exists():
        return [f"matrix missing: {matrix_path}"]
    text = matrix_path.read_text(encoding="utf-8")
    if contract_path.exists():
        schema = json.loads(contract_path.read_text(encoding="utf-8"))
        openapi_paths = set(schema.get("paths", {}))
    else:
        openapi_paths = set()
        findings.append(f"contract missing: {contract_path}")

    for row in _table_rows(text):
        label = _cells(row)[0][:60]
        cells = _cells(row)
        tokens = re.findall(r"`([^`]+)`", row)

        # 1) cited file paths must exist
        for token in tokens:
            if not _looks_like_path(token):
                continue
            if _resolve_path(token, repo) is None:
                findings.append(
                    f"row {label!r}: cited path `{token}` does not exist"
                )

        # 2) cited VERB /path routes must be live OpenAPI paths
        routes = _ROUTE_RE.findall(row)
        for verb, path in routes:
            normalized = _normalize_route(path)
            if normalized not in openapi_paths:
                findings.append(
                    f"row {label!r}: cited route {verb} {path} is not in "
                    f"contracts/openapi.json"
                )

        # 3) capability tables: the last cell is the Class cell
        if len(cells) >= 3:
            class_cell = cells[-1]
            if class_cell and not _CLASS_RE.match(class_cell):
                findings.append(
                    f"row {label!r}: Class cell {class_cell!r} is not "
                    "V / E / P / M"
                )
            elif class_cell[:1] in {"P", "M"}:
                has_ui = any(
                    token.endswith((".tsx", ".ts"))
                    and _UI_FILE_RE.match(token)
                    and _resolve_path(token, repo) is not None
                    for token in tokens
                )
                has_route = any(
                    _normalize_route(path) in openapi_paths
                    for _verb, path in routes
                )
                if has_ui and has_route:
                    findings.append(
                        f"row {label!r}: classified {class_cell[:1]} but "
                        "cites an existing UI file and route — re-check the "
                        "class"
                    )
    return findings


def main(argv: list[str] | None = None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)
    findings = check_matrix()
    if findings:
        print(f"FAIL: {len(findings)} capability-matrix drift finding(s):")
        for finding in findings:
            print(f"  - {finding}")
        return 1
    print("OK: capability matrix references match live files and routes.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
