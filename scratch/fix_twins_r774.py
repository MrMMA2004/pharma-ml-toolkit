#!/usr/bin/env python3
"""r774 twin fix: regenerate the no-output twins from the already-executed
notebooks, with the variant note naming the full twin from the FILE STEM
(the r774 script read nb.metadata["name"], which notebooks never carry --
the empty backticks the variants gate caught)."""
from __future__ import annotations

import nbformat
from pathlib import Path

EXAMPLES = Path("/home/z/my-project/pharma-ml-toolkit/examples")
VARIANTS = (
    "complete_ml_workflow",
    "complete_docking_workflow",
    "complete_pk_workflow",
    "complete_cellline_workflow",
    "complete_generative_workflow",
    "complete_deep_learning_workflow",
    "complete_tuning_workflow",
)


def strip_twin(nb, name: str):
    twin = nbformat.v4.new_notebook()
    twin.metadata = nb.metadata
    for cell in nb.cells:
        if cell.cell_type == "code":
            fresh = nbformat.v4.new_code_cell(cell.source)
            fresh.outputs = []
            fresh.execution_count = None
        elif cell.cell_type == "markdown":
            fresh = nbformat.v4.new_markdown_cell(cell.source)
        else:
            fresh = nbformat.v4.new_raw_cell(cell.source)
        fresh.id = cell.id
        twin.cells.append(fresh)
    note = nbformat.v4.new_markdown_cell(
        "> **No-output variant.** This notebook is the bandwidth-friendly "
        "twin of\n> `" + name + ".ipynb`: identical cells, every output and "
        "inline figure stripped. Open the full twin to read the "
        "pre-computed results; run this one top-to-bottom (`Shift+Enter`) "
        "to produce them yourself — the setup cell lists the optional "
        "dependencies each stage needs.\n"
    )
    note.id = "variant-note"
    twin.cells.insert(1, note)
    return twin


def main() -> int:
    for name in VARIANTS:
        src = EXAMPLES / f"{name}.ipynb"
        nb = nbformat.read(src, as_version=4)
        twin = strip_twin(nb, name)
        twin_path = EXAMPLES / f"{name}_no_output.ipynb"
        nbformat.write(twin, twin_path)
        print(f"twin fixed -> {twin_path.name}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
