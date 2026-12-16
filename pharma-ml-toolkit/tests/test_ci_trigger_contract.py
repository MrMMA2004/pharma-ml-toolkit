"""The root CI trigger contract (part28 Phase 1 — F-356-02's guard).

F-356-02 recorded that ``.github/workflows/ci.yml`` read
``push.branches: ain]`` (the ``[`` of ``[main]`` lost) and the register
held the item OPEN for many rounds. The part28 independent audit
re-verified the LIVE bytes with ``od -c`` and proved the file has always
read ``branches: [main]`` on both triggers: the reported corruption was
a *viewing-pipeline artifact* (the agent terminal rendering eats the
``[m`` byte pair, so ``[main]`` displays as ``ain]``), never file
content. The register is trued to resolved with this evidence.

This guard pins the contract so the class cannot regress silently: the
parsed ``on:`` block must carry ``push.branches == ["main"]``,
``pull_request.branches == ["main"]``, and a ``workflow_dispatch``
trigger; and the raw bytes must never contain the artifact signature.
The trigger breadth stays exactly owner-approved ([main] + manual) — a
billing-adjacent surface per the register's standing note.
"""
from __future__ import annotations

import yaml
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
CI = REPO / ".github" / "workflows" / "ci.yml"


def _trigger_block() -> dict:
    assert CI.is_file(), f"missing workflow: {CI}"
    parsed = yaml.safe_load(CI.read_text(encoding="utf-8"))
    assert isinstance(parsed, dict), "ci.yml did not parse to a mapping"
    # YAML 1.1 parses the bare key `on:` as boolean True; accept either.
    return parsed.get("on") or parsed.get(True) or parsed.get("True")


def test_push_trigger_scopes_to_main() -> None:
    block = _trigger_block()
    assert isinstance(block, dict), "the `on:` block did not parse to a mapping"
    push = block.get("push")
    assert isinstance(push, dict), "no `push:` trigger in the on: block"
    branches = push.get("branches")
    assert branches == ["main"], (
        f"push trigger scope drifted from [main]: {branches!r} "
        "(trigger breadth is a billing-adjacent owner surface)"
    )


def test_pull_request_trigger_scopes_to_main() -> None:
    block = _trigger_block()
    assert isinstance(block, dict), "the `on:` block did not parse to a mapping"
    pr = block.get("pull_request")
    assert isinstance(pr, dict), "no `pull_request:` trigger in the on: block"
    branches = pr.get("branches")
    assert branches == ["main"], (
        f"pull_request trigger scope drifted from [main]: {branches!r}"
    )


def test_manual_dispatch_trigger_present() -> None:
    block = _trigger_block()
    assert isinstance(block, dict), "the `on:` block did not parse to a mapping"
    assert "workflow_dispatch" in block, "the manual workflow_dispatch trigger is gone"


def test_the_artifact_signature_never_reaches_the_file_bytes() -> None:
    raw = CI.read_bytes()
    assert b"branches: ain]" not in raw, (
        "the F-356-02 artifact signature is present in the raw bytes — "
        "a real corruption this time, not the display artifact"
    )
