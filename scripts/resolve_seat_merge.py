#!/usr/bin/env python3
"""Per-hunk resolution for the visualization-migration seat merge."""

import re

BLOCK = re.compile(r"<<<<<<< HEAD\n(.*?)\n?=======\n(.*?)\n?>>>>>>> [^\n]*\n", re.S)


def resolve(path: str, choices: list[str]) -> None:
    text = open(path, encoding="utf-8").read()
    blocks = list(BLOCK.finditer(text))
    assert len(blocks) == len(choices), (path, len(blocks), len(choices))
    out, cursor = [], 0
    for block, choice in zip(blocks, choices):
        out.append(text[cursor : block.start()])
        if choice == "ours":
            out.append(block.group(1) + "\n")
        elif choice == "theirs":
            out.append(block.group(2) + "\n")
        else:  # explicit replacement text
            out.append(choice)
        cursor = block.end()
    out.append(text[cursor:])
    result = "".join(out)
    assert "<<<<<<<" not in result and ">>>>>>>" not in result, path
    open(path, "w", encoding="utf-8").write(result)
    print(f"resolved {len(choices)} hunks in {path}")


LEGACY_MOUNT = """            <HeatmapMatrixExplorer onResult={setFreeformHeatmapResult} />
            {/* the legacy paste-a-matrix explorer relocated beside the
                registered-dataset lane (the absorbed tranche's intent) */}
            <HeatmapExplorerPanel />
"""

resolve(
    "/home/z/my-project/pharma-ml-toolkit/frontend/src/features/datasets/DatasetsPage.tsx",
    [
        "ours",       # keep the legacy HeatmapExplorerPanel import
        "theirs",     # the freeform result publishes through real state
        "theirs",     # the newer multi-line return shape
        LEGACY_MOUNT, # their setter mount + the relocated legacy panel
        "ours",       # keep the placement comment
    ],
)
resolve(
    "/home/z/my-project/pharma-ml-toolkit/frontend/src/features/datasets/__tests__/DatasetsPage.test.tsx",
    ["theirs"],
)
resolve(
    "/home/z/my-project/pharma-ml-toolkit/tests/test_connection_audit.py",
    ["theirs"],
)
resolve(
    "/home/z/my-project/pharma-ml-toolkit/tests/test_frontend_i18n.py",
    ["theirs"],
)
resolve(
    "/home/z/my-project/pharma-ml-toolkit/docs/QA/R441_ARCHITECTURE_MEASUREMENTS.json",
    ["ours"],
)
resolve(
    "/home/z/my-project/pharma-ml-toolkit/docs/QA/BACKEND_FRONTEND_CONNECTION_AUDIT_R424.md",
    ["ours", "ours", "ours", "ours"],
)
print("all hunks resolved")
