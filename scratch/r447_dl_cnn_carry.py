#!/usr/bin/env python3
"""r447 — the CnnAutoencoderLane carry (the tenth suite, split out of
r447_dl_test_carry.py after its t2 anchor was added)."""

import re
import sys
from pathlib import Path

TESTS = Path("/home/z/my-project/pharma-ml-toolkit/frontend/src/features/dl/__tests__")
FILE = TESTS / "CnnAutoencoderLane.test.tsx"

DL_IMPORT = 'import { DLPage } from "@/features/dl/DLPage";\n'
NAV_IMPORT = 'import { gotoStage, renderAtStage } from "./dlStageNav";\n'
CNN = "Sequence CNN — the convolutional lane"
AE = "Tabular autoencoder — the representation lane"


def insert_before_line_containing(src, needle, lines, what, stmt_open=None):
    positions = [m.start() for m in re.finditer(re.escape(needle), src)]
    assert positions, f"needle not found: {what}"
    pos = positions[0]
    if stmt_open is not None:
        opener = src.rfind(stmt_open, 0, pos)
        assert opener != -1 and pos - opener < 400, f"stmt_open not before: {what}"
        pos = opener
    line_start = src.rfind("\n", 0, pos) + 1
    indent = src[line_start:pos]
    insert = "".join(indent + line + "\n" for line in lines)
    return src[:line_start] + insert + src[line_start:]


def main() -> int:
    src = FILE.read_text()
    if NAV_IMPORT in src:
        print("CnnAutoencoderLane: already carried — nothing to do")
        return 0
    assert DL_IMPORT in src, "DLPage import anchor missing"
    src = src.replace(DL_IMPORT, DL_IMPORT + NAV_IMPORT, 1)

    # t1: the transformer families ride the Select Architecture stage
    # (the pre-migration GNN-heading wait was only a page-load proxy)
    t1_old = (
        "    render(<DLPage />);\n"
        '    await screen.findByRole("heading", { name: "GNN / MPNN — the graph lane" });\n'
    )
    assert t1_old in src, "t1 anchor missing"
    src = src.replace(t1_old, '    await renderAtStage("Select Architecture");\n', 1)

    # t2: the motif-fixture test opens the CNN stage directly (its own
    # heading assert keeps working — the shell renders the active
    # stage's label as its h2)
    t2_old = '    render(<DLPage />);\n    expect(\n      await screen.findByRole("heading", {'
    assert t2_old in src, "t2 anchor missing"
    src = src.replace(
        t2_old,
        f'    await renderAtStage("{CNN}");\n' + '    expect(\n      await screen.findByRole("heading", {',
        1,
    )

    # t6: the AE train test — the registry row click lives in the
    # Select Dataset stage, the AE controls in the AE stage
    t6_old = "    render(<DLPage />);\n    // select the dataset by clicking its registry row"
    assert t6_old in src, "t6 anchor missing"
    src = src.replace(
        t6_old,
        '    await renderAtStage("Select Dataset");\n'
        "    // select the dataset by clicking its registry row",
        1,
    )
    src = insert_before_line_containing(
        src,
        'const trainButton = await screen.findByRole("button", {\n      name: "Train the autoencoder",',
        [f'await gotoStage("{AE}");'],
        "AE train button",
    )

    # the remaining three plain renders, in order: CNN train, CNN
    # predict, then the AE gate test
    remaining = src.count("    render(<DLPage />);")
    assert remaining == 3, f"expected 3 remaining renders, have {remaining}"
    src = src.replace("    render(<DLPage />);", f'    await renderAtStage("{CNN}");', 2)
    src = src.replace("    render(<DLPage />);", f'    await renderAtStage("{AE}");', 1)
    assert "render(<DLPage />)" not in src, "leftover render"

    FILE.write_text(src)
    print("CnnAutoencoderLane: 6 renders carried across 4 stages")
    return 0


if __name__ == "__main__":
    sys.exit(main())
