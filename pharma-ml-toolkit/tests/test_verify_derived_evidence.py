"""Tests for generated API/QA evidence verification helpers."""

from __future__ import annotations

import json

from tools.verify_derived_evidence import canonical_json, normalize_audit


def test_canonical_json_ignores_object_key_order_recursively() -> None:
    left = json.dumps({"z": 1, "nested": {"b": 2, "a": 1}})
    right = json.dumps({"nested": {"a": 1, "b": 2}, "z": 1})
    assert canonical_json(left) == canonical_json(right)


def test_normalize_audit_ignores_only_source_revision_markers() -> None:
    first = (
        "from LIVE evidence produced by `tools/connection_audit.py` at HEAD\n"
        "`0123abcd` — detail\n"
        "Generated at HEAD `0123abcd` — evidence\n"
        "A meaningful content row\n"
    )
    second = first.replace("0123abcd", "fedcba98")
    assert normalize_audit(first) == normalize_audit(second)


def test_normalize_audit_does_not_hide_non_revision_changes() -> None:
    first = "Generated at HEAD `0123abcd`\nimportant: original\n"
    changed = "Generated at HEAD `fedcba98`\nimportant: changed\n"
    assert normalize_audit(first) != normalize_audit(changed)
