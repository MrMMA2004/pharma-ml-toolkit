#!/usr/bin/env python3
"""r447 — the DL lane-suite carry to the stage-gated pattern.

After the WorkflowShell migration only ONE stage renders at a time, so
every suite that drives a lane must first open the stage the way a
user does (the dlStageNav helpers). This script carries the ten DL
lane suites:

  - the shared drive helpers (dataset -> network -> train -> ...) gain
    the gotoStage transitions between phases;
  - the lane-local suites (GNN / D-MPNN / CNN / AE / explain) open
    their own annex stage directly;
  - every "Train the network" click that follows a Configure Training
    interaction gains gotoStage("Train") first.

All edits are string-anchored with count asserts (the r409 zero-match
lesson): any drift in the suites aborts the carry loudly.
"""

import re
import sys
from pathlib import Path

TESTS = Path("/home/z/my-project/pharma-ml-toolkit/frontend/src/features/dl/__tests__")

DL_IMPORT = 'import { DLPage } from "@/features/dl/DLPage";\n'
NAV_IMPORT = 'import { gotoStage, renderAtStage } from "./dlStageNav";\n'

GNN = "GNN / MPNN — the graph lane"
MPNN = "D-MPNN — the molecular lane"
CNN = "Sequence CNN — the convolutional lane"
AE = "Tabular autoencoder — the representation lane"


def load(name: str) -> str:
    return (TESTS / f"{name}.test.tsx").read_text()


def save(name: str, src: str) -> None:
    (TESTS / f"{name}.test.tsx").write_text(src)


def add_import(src: str, name: str) -> str:
    assert DL_IMPORT in src, f"{name}: DLPage import anchor missing"
    assert NAV_IMPORT not in src, f"{name}: nav import already present"
    return src.replace(DL_IMPORT, DL_IMPORT + NAV_IMPORT, 1)


def replace_count(src: str, old: str, new: str, n: int, name: str, what: str) -> str:
    found = src.count(old)
    assert found == n, f"{name}: expected {n}x {what}, found {found}"
    return src.replace(old, new)


def insert_before_line_containing(
    src: str,
    needle: str,
    lines: list[str],
    name: str,
    what: str,
    stmt_open: str = None,
    occurrence: int = 1,
) -> str:
    """Insert statement lines before the statement containing needle.

    When the needle sits INSIDE a multi-line statement (a waitFor
    callback body, a user.click( argument list), pass stmt_open = the
    opening fragment of that statement (e.g. 'await waitFor(() => {')
    and the insert lands before the statement's own first line.
    """
    positions = [m.start() for m in re.finditer(re.escape(needle), src)]
    assert len(positions) >= occurrence, (
        f"{name}: {what} needle {needle!r} not found (need #{occurrence}, have {len(positions)})"
    )
    pos = positions[occurrence - 1]
    if stmt_open is not None:
        opener_pos = src.rfind(stmt_open, 0, pos)
        assert opener_pos != -1, f"{name}: {what} stmt_open {stmt_open!r} not before needle"
        assert pos - opener_pos < 400, f"{name}: {what} stmt_open too far from needle"
        pos = opener_pos
    line_start = src.rfind("\n", 0, pos) + 1
    indent = src[line_start:pos]
    insert = "".join(indent + line + "\n" for line in lines)
    return src[:line_start] + insert + src[line_start:]


def carry_dataset_network_train(
    src: str,
    name: str,
    *,
    network_wait_needle: str,
    train_needle: str = None,
    end_at_configure_training: bool = False,
    train_stmt_open: str = None,
) -> str:
    """The shared drive pattern: renderAtStage(Select Dataset) -> click
    row -> gotoStage(Select Architecture) -> click network -> [gotoStage
    (Configure Training) | gotoStage(Train) -> click Train]."""
    # 1. the render
    src = replace_count(
        src, "render(<DLPage />);", 'await renderAtStage("Select Dataset");',
        1, name, "plain render site",
    )
    # 2. gotoStage(Select Architecture) before the network wait's
    #    waitFor statement (the needle rides the callback body)
    src = insert_before_line_containing(
        src, network_wait_needle, ['await gotoStage("Select Architecture");'],
        name, "network wait", stmt_open="await waitFor(() => {",
    )
    # 3. the Train leg
    if end_at_configure_training:
        # append gotoStage("Configure Training") after the network click:
        # find the network click line (the statement right after the
        # waitFor block that mentions the network token)
        click_needle = "await userEvent.click(screen.getAllByText("
        assert click_needle in src, f"{name}: network click anchor missing"
        pos = src.index(click_needle, src.index(network_wait_needle))
        line_end = src.index("\n", pos) + 1
        src = src[:line_end] + '  await gotoStage("Configure Training");\n' + src[line_end:]
    elif train_needle is not None:
        src = insert_before_line_containing(
            src, train_needle, ['await gotoStage("Train");'], name, "train button",
            stmt_open=train_stmt_open,
        )
    return src


def main() -> int:
    carried = 0

    def already_carried(name: str) -> bool:
        return NAV_IMPORT in load(name)

    # ------------------------------------------------------------------
    # 1. GnnLane — all seven renders open the GNN annex stage
    if already_carried("GnnLane"):
        print("GnnLane: already carried — skipping")
    else:
        src = load("GnnLane")
        src = add_import(src, "GnnLane")
        assert src.count("    render(<DLPage />);") == 7, "GnnLane: expected 7 renders"
        src = src.replace(
            "    render(<DLPage />);",
            f'    await renderAtStage("{GNN}");',
        )
        save("GnnLane", src)
        print("GnnLane: 7 renders -> GNN stage")

    # ------------------------------------------------------------------
    # 2. MpnnLane — helper + two inline renders, all the D-MPNN stage
    if already_carried("MpnnLane"):
        print("MpnnLane: already carried — skipping")
    else:
        src = load("MpnnLane")
        src = add_import(src, "MpnnLane")
        assert src.count("render(<DLPage />);") == 3, "MpnnLane: expected 3 renders"
        src = src.replace(
            "render(<DLPage />);",
            f'await renderAtStage("{MPNN}");',
        )
        save("MpnnLane", src)
        print("MpnnLane: 3 renders -> D-MPNN stage")

    # ------------------------------------------------------------------
    # 3. GnnExplainLane — the helper opens the GNN stage
    if already_carried("GnnExplainLane"):
        print("GnnExplainLane: already carried — skipping")
    else:
        src = load("GnnExplainLane")
        src = add_import(src, "GnnExplainLane")
        src = replace_count(
            src, "render(<DLPage />);", f'await renderAtStage("{GNN}");',
            1, "GnnExplainLane", "render site",
        )
        save("GnnExplainLane", src)
        print("GnnExplainLane: render -> GNN stage")

    # ------------------------------------------------------------------
    # 4. DeviceSelectorLane — dataset -> network -> Configure Training;
    #    every Train click gains gotoStage("Train")
    if already_carried("DeviceSelectorLane"):
        print("DeviceSelectorLane: already carried — skipping")
    else:
        src = load("DeviceSelectorLane")
        src = add_import(src, "DeviceSelectorLane")
        src = carry_dataset_network_train(
            src, "DeviceSelectorLane",
            network_wait_needle='expect(screen.getAllByText("deep_mlp").length).toBeGreaterThan(0);',
            end_at_configure_training=True,
        )
        n_train = src.count('screen.getByText("Train the network")')
        assert n_train >= 1, "DeviceSelectorLane: no Train clicks"
        src = re.sub(
            r'(\n(\s+))((?:await )?(?:userEvent|user)\.click\(screen\.getByText\("Train the network"\)\);)',
            lambda m: m.group(1) + 'await gotoStage("Train");' + m.group(1) + m.group(3),
            src,
        )
        save("DeviceSelectorLane", src)
        print(f"DeviceSelectorLane: helper carried + {n_train} Train clicks gated")

    # ------------------------------------------------------------------
    # 5. StageDSuggestedInputs — dataset -> network -> Configure
    #    Training; the Train clicks gain gotoStage("Train")
    if already_carried("StageDSuggestedInputs"):
        print("StageDSuggestedInputs: already carried — skipping")
    else:
        src = load("StageDSuggestedInputs")
        src = add_import(src, "StageDSuggestedInputs")
        src = carry_dataset_network_train(
            src, "StageDSuggestedInputs",
            network_wait_needle='expect(screen.getAllByText("deep_mlp").length).toBeGreaterThan(0);',
            end_at_configure_training=True,
        )
        n_train = len(re.findall(r'click\(screen\.getByText\("Train the network"\)\)', src))
        assert n_train >= 1, "StageDSuggestedInputs: no Train clicks"
        src = re.sub(
            r'(\n(\s+))((?:await )?(?:userEvent|user)\.click\(screen\.getByText\("Train the network"\)\);)',
            lambda m: m.group(1) + 'await gotoStage("Train");' + m.group(1) + m.group(3),
            src,
        )
        save("StageDSuggestedInputs", src)
        print(f"StageDSuggestedInputs: helper carried + {n_train} Train clicks gated")

    # ------------------------------------------------------------------
    # 6. EfficiencyLane — dataset -> network -> Train; the efficiency
    #    tests open Save Checkpoint / Export; the unarmed test opens it
    #    directly
    src = load("EfficiencyLane")
    src = add_import(src, "EfficiencyLane")
    # the unarmed test first (its own render -> the Save Checkpoint stage)
    src = replace_count(
        src, "    render(<DLPage />);", f'    await renderAtStage("Save Checkpoint / Export");',
        1, "EfficiencyLane", "unarmed render site",
    )
    # the helper: dataset -> network -> Train
    src = carry_dataset_network_train(
        src, "EfficiencyLane",
        network_wait_needle='expect(screen.getByText("deep_mlp")).toBeInTheDocument();',
        train_needle='await user.click(screen.getByText("Train the network"));',
    )
    # every efficiency-pass interaction opens the Save Checkpoint stage
    n_arm = src.count("await armTheTrainedModel(user);")
    assert n_arm >= 1, "EfficiencyLane: no armTheTrainedModel calls"
    src = replace_count(
        src,
        "    await armTheTrainedModel(user);\n",
        '    await armTheTrainedModel(user);\n    await gotoStage("Save Checkpoint / Export");\n',
        n_arm, "EfficiencyLane", "arm calls",
    )
    save("EfficiencyLane", src)
    print(f"EfficiencyLane: helper carried + {n_arm} efficiency opens")

    # ------------------------------------------------------------------
    # 7. EvaluateStageCharts — dataset -> network -> Train -> Evaluate
    src = load("EvaluateStageCharts")
    src = add_import(src, "EvaluateStageCharts")
    src = carry_dataset_network_train(
        src, "EvaluateStageCharts",
        network_wait_needle='expect(screen.getByText("deep_mlp")).toBeInTheDocument();',
        train_needle='const trainButton = await screen.findByText("Train the network");',
    )
    src = insert_before_line_containing(
        src,
        'const predictButton = await screen.findByText("Predict on the dataset");',
        ['await gotoStage("Evaluate — Inspect Predictions");'],
        "EvaluateStageCharts", "predict button",
    )
    save("EvaluateStageCharts", src)
    print("EvaluateStageCharts: helper carried -> Evaluate stage")

    # ------------------------------------------------------------------
    # 8. ResultExplainabilityLane — dataset -> network -> Train (the
    #    result-explainability lane rides the Train stage)
    src = load("ResultExplainabilityLane")
    src = add_import(src, "ResultExplainabilityLane")
    src = carry_dataset_network_train(
        src, "ResultExplainabilityLane",
        network_wait_needle='expect(screen.getByText("deep_mlp_classifier")).toBeInTheDocument();',
        train_needle='const trainButton = await screen.findByText("Train the network");',
    )
    save("ResultExplainabilityLane", src)
    print("ResultExplainabilityLane: helper carried -> Train stage")

    # ------------------------------------------------------------------
    # 9. TuneLane — dataset -> network -> Train (the arm checkbox and
    #    the Train button share the Train stage)
    src = load("TuneLane")
    src = add_import(src, "TuneLane")
    src = carry_dataset_network_train(
        src, "TuneLane",
        network_wait_needle='expect(screen.getByText("deep_mlp")).toBeInTheDocument();',
        train_needle='screen.getByLabelText("arm the hyperparameter search"),',
        train_stmt_open="await user.click(",
    )
    save("TuneLane", src)
    print("TuneLane: helper carried -> Train stage")

    # ------------------------------------------------------------------
    # 10. CnnAutoencoderLane — six renders across four stages
    src = load("CnnAutoencoderLane")
    src = add_import(src, "CnnAutoencoderLane")
    # t1: the transformer families ride the Select Architecture stage
    # (the pre-migration GNN-heading wait was only a page-load proxy)
    t1_old = (
        "    render(<DLPage />);\n"
        "    await screen.findByRole(\"heading\", { name: \"GNN / MPNN — the graph lane\" });\n"
    )
    assert t1_old in src, "CnnAutoencoderLane: t1 anchor missing"
    src = src.replace(
        t1_old,
        '    await renderAtStage("Select Architecture");\n',
        1,
    )
    # t6: the AE train test — the registry row click lives in the
    # Select Dataset stage, the AE controls in the AE stage
    t6_old = "    render(<DLPage />);\n    // select the dataset by clicking its registry row"
    assert t6_old in src, "CnnAutoencoderLane: t6 anchor missing"
    src = src.replace(
        t6_old,
        '    await renderAtStage("Select Dataset");\n'
        "    // select the dataset by clicking its registry row",
        1,
    )
    src = insert_before_line_containing(
        src,
        'const trainButton = await screen.findByRole("button", {\n      name: "Train the autoencoder",',
        ['await gotoStage("%s");' % AE],
        "CnnAutoencoderLane", "AE train button",
    )
    # the remaining three plain renders, in order: CNN train, CNN
    # predict, AE gate
    remaining = src.count("    render(<DLPage />);")
    assert remaining == 3, f"CnnAutoencoderLane: expected 3 remaining renders, have {remaining}"
    src = src.replace("    render(<DLPage />);", f'    await renderAtStage("{CNN}");', 2)
    src = src.replace("    render(<DLPage />);", f'    await renderAtStage("{AE}");', 1)
    assert "render(<DLPage />)" not in src, "CnnAutoencoderLane: leftover render"
    save("CnnAutoencoderLane", src)
    print("CnnAutoencoderLane: 6 renders carried across 4 stages")

    print("CARRY COMPLETE")
    return 0


if __name__ == "__main__":
    sys.exit(main())
