"""Explain the difference between two OpenAPI documents.

The drift gate in ``tests/api/test_contracts.py`` compares the committed
``contracts/openapi.json`` with the schema the live app builds.  A plain
dict comparison fails with a wall of text that hides the cause: a route
change, a schema change and a dependency bump all look the same.  This
module turns the difference into short, grouped lines.

Usage::

    python tools/openapi_diff.py            # compare and exit 1 on drift
    python tools/openapi_diff.py --path x   # compare another contract

The helper is importable so the drift test can use the same wording in its
own failure message, and so a test can prove the gate really fails.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

DEFAULT_CONTRACT = (
    Path(__file__).resolve().parent.parent / "contracts" / "openapi.json"
)


def _flatten(obj: Any, path: str = "") -> dict[str, str]:
    """Map every leaf (and empty container) to its full JSON pointer."""
    if isinstance(obj, dict):
        if not obj:
            return {path: "{}"}
        flat: dict[str, str] = {}
        for key, value in obj.items():
            flat.update(_flatten(value, f"{path}/{key}"))
        return flat
    if isinstance(obj, list):
        if not obj:
            return {path: "[]"}
        flat = {}
        for index, value in enumerate(obj):
            flat.update(_flatten(value, f"{path}[{index}]"))
        return flat
    # JSON has one number type: 50 and 50.0 are the same numeric
    # value. Python's repr distinguishes int from float, which made
    # dependency/runtime changes look like hundreds of real schema
    # changes even though the OpenAPI contract was semantically equal.
    # Keep booleans distinct (bool is an int subclass in Python).
    if isinstance(obj, (int, float)) and not isinstance(obj, bool):
        if isinstance(obj, float) and obj.is_integer():
            return {path: str(int(obj))}
        return {path: repr(obj)}
    return {path: repr(obj)}


def _group(path: str) -> str:
    """Group a pointer by its first meaningful section."""
    if path.startswith("/paths/"):
        return "paths"
    if path.startswith("/components/schemas/"):
        return "schemas"
    if path.startswith("/components/"):
        return "components"
    if path.startswith(("/info", "/openapi")):
        return "header"
    return "other"


def diff_schemas(live: Any, committed: Any, limit: int = 40) -> list[str]:
    """Return short lines that describe how ``live`` differs from ``committed``.

    An empty list means the two documents match.  The lines name the JSON
    pointer, so a reader can go straight to the spot; the count on the first
    line says whether this is one deliberate change or a whole-section drift.
    """
    live_flat = _flatten(live)
    committed_flat = _flatten(committed)
    only_live = sorted(set(live_flat) - set(committed_flat))
    only_committed = sorted(set(committed_flat) - set(live_flat))
    changed = sorted(
        key
        for key in set(live_flat) & set(committed_flat)
        if live_flat[key] != committed_flat[key]
    )
    total = len(only_live) + len(only_committed) + len(changed)
    if not total:
        return []

    groups: dict[str, list[str]] = {}
    for key in only_live:
        groups.setdefault(_group(key), []).append(
            f"  added   {key} = {live_flat[key]}"
        )
    for key in only_committed:
        groups.setdefault(_group(key), []).append(
            f"  removed {key} (was {committed_flat[key]})"
        )
    for key in changed:
        groups.setdefault(_group(key), []).append(
            f"  changed {key}: {committed_flat[key]} -> {live_flat[key]}"
        )

    lines = [f"{total} difference(s) between the live schema and the contract"]
    for name in sorted(groups):
        lines.append(f"{name} ({len(groups[name])}):")
        lines.extend(groups[name][:limit])
        if len(groups[name]) > limit:
            lines.append(f"  ... {len(groups[name]) - limit} more")
    return lines


def compare(live: Any, committed: Any, limit: int = 40) -> tuple[bool, list[str]]:
    """Return ``(matches, lines)`` for a live schema and a committed contract."""
    lines = diff_schemas(live, committed, limit=limit)
    return (not lines), lines


def main(argv: list[str] | None = None) -> int:
    args = list(sys.argv[1:] if argv is None else argv)
    contract_path = DEFAULT_CONTRACT
    if "--path" in args:
        contract_path = Path(args[args.index("--path") + 1])

    from pharmaml.api import create_app  # local import: the CLI only

    app = create_app(token="contract-diff")  # no request is served
    live = json.loads(json.dumps(app.openapi(), sort_keys=True))
    committed = json.loads(contract_path.read_text(encoding="utf-8"))
    matches, lines = compare(live, committed)
    if matches:
        print("contract matches the live schema")
        return 0
    print(f"{contract_path} is stale")
    print("\n".join(lines))
    print("\nre-run tools/export_openapi.py to refresh it")
    return 1


if __name__ == "__main__":  # pragma: no cover - CLI entry
    raise SystemExit(main())
