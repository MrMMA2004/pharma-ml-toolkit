#!/usr/bin/env python
"""round-388 -- the notebook re-executor at v1.2.259 (the r257
scrubber contract, unchanged: execute every code cell in-place with
nbclient at cwd=examples/ so the shipped relative data paths resolve,
scrub every TEXT payload -- str AND list-of-lines -- of the absolute
home prefix ``/home/z`` so the archive never leaks the build
machine's paths, then write the notebook back compact).

The round-388 addition: after each notebook is re-executed and
scrubbed, its ``*_no_output.ipynb`` twin is re-stripped from the
fresh content (outputs cleared, execution_count cleared -- the twin
is the same committed cells, never a stale execution).
"""

from __future__ import annotations

import copy
import sys
import time
from pathlib import Path

import nbformat
from nbclient import NotebookClient

REPO = Path("/home/z/my-project")
EXAMPLES = REPO / "pharma-ml-toolkit" / "examples"
NOTEBOOKS = [
    "pharmaml_walkthrough.ipynb",
    "complete_cellline_workflow.ipynb",
    "complete_deep_learning_workflow.ipynb",
    "complete_docking_workflow.ipynb",
    "complete_generative_workflow.ipynb",
    "complete_ml_workflow.ipynb",
    "complete_pk_workflow.ipynb",
    "complete_tuning_workflow.ipynb",
]

HOME_PREFIXES = ("/home/z",)


def _scrub_text(value):
    """Recursively scrub str and list-of-lines text payloads."""
    if isinstance(value, str):
        for prefix in HOME_PREFIXES:
            # keep the path readable but machine-free: /home/z/x -> ~/x
            value = value.replace(prefix, "~")
        return value
    if isinstance(value, list):
        return [_scrub_text(v) for v in value]
    if isinstance(value, dict):
        return {k: _scrub_text(v) for k, v in value.items()}
    return value


def _count_survivors(nb) -> int:
    survivors = 0
    for cell in nb.cells:
        for output in cell.get("outputs", []):
            payload = output.get("text")
            if payload is None:
                continue
            text = "".join(payload) if isinstance(payload, list) else payload
            if any(prefix in text for prefix in HOME_PREFIXES):
                survivors += 1
            data = output.get("data", {})
            for key in ("text/plain", "text/html"):
                if key in data:
                    blob = data[key]
                    joined = "".join(blob) if isinstance(blob, list) else blob
                    if any(prefix in joined for prefix in HOME_PREFIXES):
                        survivors += 1
    return survivors


def _strip_twin(nb):
    """The no-output twin: same cells, outputs + execution_count cleared."""
    twin = copy.deepcopy(nb)
    for cell in twin.cells:
        if cell.get("cell_type") == "code":
            cell["outputs"] = []
            cell["execution_count"] = None
    return twin


def main() -> int:
    total_started = time.monotonic()
    failures = 0
    for name in NOTEBOOKS:
        started = time.monotonic()
        path = EXAMPLES / name
        nb = nbformat.read(path, as_version=4)
        client = NotebookClient(
            nb,
            timeout=900,
            kernel_name="python3",
            resources={"metadata": {"path": str(EXAMPLES)}},
        )
        try:
            client.execute()
        except Exception as exc:  # noqa: BLE001 - reported per notebook
            print(f"FAIL {name}: execution error: {exc}")
            failures += 1
            continue
        # scrub every text payload in every output (str AND list-of-lines)
        for cell in nb.cells:
            for output in cell.get("outputs", []):
                if "text" in output:
                    output["text"] = _scrub_text(output["text"])
                data = output.get("data")
                if isinstance(data, dict):
                    for key in ("text/plain", "text/html"):
                        if key in data:
                            data[key] = _scrub_text(data[key])
        survivors = _count_survivors(nb)
        nbformat.write(nb, path)
        # the twin re-strip (7 notebooks have one; the walkthrough rides alone)
        stem = name[: -len(".ipynb")]
        twin_path = EXAMPLES / f"{stem}_no_output.ipynb"
        twins = 0
        if twin_path.is_file():
            nbformat.write(_strip_twin(nb), twin_path)
            twins = 1
        status = "OK" if survivors == 0 else f"LEAK({survivors})"
        print(
            f"{status} {name} ({time.monotonic() - started:.0f}s, "
            f"twin re-stripped: {twins})"
        )
        if survivors:
            failures += 1
    total = time.monotonic() - total_started
    print(
        f"notebooks {len(NOTEBOOKS) - failures}/{len(NOTEBOOKS)} in {total:.0f}s, "
        f"home-path-survivors total = "
        f"{'0' if failures == 0 else 'NONZERO'}"
    )
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
