"""The root CI trigger contract (part28 Phase 1 — F-356-02's guard).

F-356-02 recorded that ``.github/workflows/ci.yml`` read
``push.branches: ain]`` (the ``[`` of ``[main]`` lost) and the register
held the item OPEN for many rounds. The part28 independent audit
re-verified the LIVE bytes with ``od -c`` and proved the file has always
read ``branches: [main]`` on both triggers: the reported corruption was
a *viewing-pipeline artifact* (the agent terminal rendering eats the
``[m`` byte pair, so ``[main]`` displays as ``ain]``), never file
content. The register is trued to resolved with that evidence.

This guard pins the contract so the class cannot regress silently: the
``on:`` block must carry ``push.branches == [main]``,
``pull_request.branches == [main]``, and a ``workflow_dispatch`` trigger;
and the raw bytes must never contain the artifact signature. The trigger
breadth stays exactly owner-approved ([main] + manual) — a
billing-adjacent surface per the register's standing note.

r709 close note — STDLIB ONLY, deliberately: the first version of this
guard parsed the workflow with PyYAML, which is absent from the nightly
core lane's installer set (``installer-requirements.txt`` minus the Qt
pins — the Nightly #21 catch: all four shards died at the Collect step,
exit 2, the missing-module import). The guard now reads the raw bytes
directly — which is also the byte-level discipline the F-356-02 lesson
itself prescribes: never assert a file's content through a display or
a re-serialization layer when the bytes can be inspected directly.
"""
from __future__ import annotations

from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
CI = REPO / ".github" / "workflows" / "ci.yml"


def _on_block_lines() -> dict[str, list[str]]:
    """Map each key of the ``on:`` block to its indented body lines.

    A minimal line-scoped reader for the workflow's flat trigger block
    (top-level ``on:`` with 2-space-indented child keys) — stdlib only.
    """
    assert CI.is_file(), f"missing workflow: {CI}"
    lines = CI.read_text(encoding="utf-8").splitlines()
    start: int | None = None
    for i, line in enumerate(lines):
        if line.rstrip() == "on:":
            start = i
            break
    assert start is not None, "no top-level `on:` block in ci.yml"
    blocks: dict[str, list[str]] = {}
    current: str | None = None
    for line in lines[start + 1:]:
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        indented = line.startswith((" ", "\t"))
        if not indented:
            break  # the on: block ended at the next top-level key
        stripped = line.strip()
        if stripped.endswith(":") and not line.startswith("    "):
            current = stripped[:-1]
            blocks.setdefault(current, [])
        elif current is not None:
            blocks[current].append(stripped)
    return blocks


def test_push_trigger_scopes_to_main() -> None:
    blocks = _on_block_lines()
    body = blocks.get("push")
    assert body is not None, "no `push:` trigger in the on: block"
    branches = [ln for ln in body if ln.startswith("branches:")]
    assert branches == ["branches: [main]"], (
        f"push trigger scope drifted from [main]: {branches!r} "
        "(trigger breadth is a billing-adjacent owner surface)"
    )


def test_pull_request_trigger_scopes_to_main() -> None:
    blocks = _on_block_lines()
    body = blocks.get("pull_request")
    assert body is not None, "no `pull_request:` trigger in the on: block"
    branches = [ln for ln in body if ln.startswith("branches:")]
    assert branches == ["branches: [main]"], (
        f"pull_request trigger scope drifted from [main]: {branches!r}"
    )


def test_manual_dispatch_trigger_present() -> None:
    blocks = _on_block_lines()
    assert "workflow_dispatch" in blocks, "the manual workflow_dispatch trigger is gone"


def test_the_artifact_signature_never_reaches_the_file_bytes() -> None:
    raw = CI.read_bytes()
    assert b"branches: ain]" not in raw, (
        "the F-356-02 artifact signature is present in the raw bytes — "
        "a real corruption this time, not the display artifact"
    )
