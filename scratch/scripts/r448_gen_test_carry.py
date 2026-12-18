#!/usr/bin/env python3
"""r448 — carry the nine Generative lane suites onto the shell's stage
navigation (the r447 dl-test-carry pattern).

Post-migration only ONE stage renders at a time, so every suite that
drove the old single-page surface must now open its stage(s) through
the shell's number-prefixed nav buttons: renderAtStage(label) replaces
the bare render, and gotoStage(label) inserts the inter-stage walks
(the method cards live in stage 1, the method config cards in stage 3,
every run button in stage 4, the audit in stage 5, the annexes behind
their own lanes).

Idempotent: skips files that already carry renderAtStage.
"""
from pathlib import Path
import re

ROOT = (
    Path(__file__).resolve().parent.parent
    / "pharma-ml-toolkit"
    / "frontend"
    / "src/features/generative/__tests__"
)

S1 = "Select Generation Method"
S3 = "Configure Constraints/Objectives"
S4 = "Generate"
S5 = "Validate"
ANNEX_SF = "SELFIES robustness — validity under corruption"
ANNEX_FG = "Feature-space GAN & diffusion — the generative model lanes"

RENDER = "render(<GenerativePage />);"


class FileCarry:
    def __init__(self, name: str):
        self.path = ROOT / name
        self.lines = self.path.read_text(encoding="utf-8").split("\n")

    # ---- primitives ----------------------------------------------------
    def swap_render(self, idx: int, label: str) -> None:
        """Replace the next bare render in file order. All callers
        invoke the swaps in file order (0, 1, 2, ...), so the first
        remaining bare render is always the intended one."""
        for i, l in enumerate(self.lines):
            if l.strip() == RENDER:
                indent = l[: len(l) - len(l.lstrip())]
                self.lines[i] = f'{indent}await renderAtStage("{label}");'
                return
        raise AssertionError(f"render #{idx} not found in {self.path.name}")

    def _find_click(self, pattern: str, idx: int):
        """The idx-th `await userEvent.click(` statement whose argument
        block (up to the closing `);`) contains pattern. Returns
        (start_line, end_line)."""
        seen = 0
        i = 0
        while i < len(self.lines):
            if self.lines[i].strip().startswith("await userEvent.click("):
                # collect the statement through its closing ');'
                j = i
                while not self.lines[j].rstrip().endswith(");"):
                    j += 1
                    assert j < i + 8, f"unclicked click at {i}"
                block = "\n".join(self.lines[i : j + 1])
                if pattern in block:
                    if seen == idx:
                        return i, j
                    seen += 1
                i = j + 1
            else:
                i += 1
        raise AssertionError(f"click #{idx} for {pattern!r} not found")

    def insert_after_click(self, pattern: str, idx: int, label: str) -> None:
        i, j = self._find_click(pattern, idx)
        indent = self.lines[i][: len(self.lines[i]) - len(self.lines[i].lstrip())]
        self.lines.insert(j + 1, f'{indent}await gotoStage("{label}");')

    def insert_before_click(self, pattern: str, idx: int, label: str) -> None:
        i, j = self._find_click(pattern, idx)
        indent = self.lines[i][: len(self.lines[i]) - len(self.lines[i].lstrip())]
        self.lines.insert(i, f'{indent}await gotoStage("{label}");')

    def insert_before_workingset_wait(self, label: str) -> None:
        """Insert a gotoStage before the waitFor containing 'in the
        working set' (the audit line lives in the Validate stage)."""
        for i, l in enumerate(self.lines):
            if "in the working set" in l:
                # walk back to the await waitFor line
                k = i
                while "await waitFor" not in self.lines[k]:
                    k -= 1
                indent = self.lines[k][
                    : len(self.lines[k]) - len(self.lines[k].lstrip())
                ]
                self.lines.insert(k, f'{indent}await gotoStage("{label}");')
                return
        raise AssertionError("working-set wait not found")

    # ---- the import repair ---------------------------------------------
    def fix_imports(self) -> None:
        src = "\n".join(self.lines)
        # the helper import, after the page import
        page_import = 'import { GenerativePage } from "@/features/generative/GenerativePage";'
        if page_import in src:
            src = src.replace(
                page_import,
                page_import
                + '\nimport { gotoStage, renderAtStage } from "./genStageNav";',
                1,
            )
        else:
            # some suites import via a different shape — anchor on the
            # generative feature path
            m = re.search(
                r'import \{ GenerativePage \} from "[^"]+GenerativePage";', src
            )
            assert m is not None, "page import not found"
            src = (
                src[: m.end()]
                + '\nimport { gotoStage, renderAtStage } from "./genStageNav";'
                + src[m.end():]
            )
        # drop the page import if the body no longer uses it
        body = src[src.index('from "./genStageNav";'):]
        body_after_imports = body
        if not re.search(r"<GenerativePage", body_after_imports):
            src = re.sub(
                r'import \{ GenerativePage \} from "[^"]+GenerativePage";\n',
                "",
                src,
                count=1,
            )
        # drop `render` from the testing-library import if unused
        m = re.search(
            r'import \{([^}]*)\} from "@testing-library/react";', src
        )
        assert m is not None, "rtl import not found"
        names = [n.strip() for n in m.group(1).split(",") if n.strip()]
        kept = [
            n
            for n in names
            if n != "render" or re.search(r"\brender\s*\(", src[m.end():])
        ]
        if "render" in names and "render" not in kept:
            src = re.sub(
                r'import \{([^}]*)\} from "@testing-library/react";',
                "import { " + ", ".join(kept) + ' } from "@testing-library/react";',
                src,
                count=1,
            )
        self.lines = src.split("\n")

    def save(self) -> None:
        self.path.write_text("\n".join(self.lines), encoding="utf-8")
        print(f"carried: {self.path.name}")


def carry_mcts() -> None:
    fc = FileCarry("MctsLane.test.tsx")
    if "renderAtStage" in "\n".join(fc.lines):
        print("MctsLane already carried"); return
    for k in range(3):
        fc.swap_render(k, S1)
    for k in range(3):
        fc.insert_after_click('mctsCard.closest("div")', k, S4)
    fc.fix_imports(); fc.save()


def carry_rl() -> None:
    fc = FileCarry("RlLane.test.tsx")
    if "renderAtStage" in "\n".join(fc.lines):
        print("RlLane already carried"); return
    for k in range(2):
        fc.swap_render(k, S1)
    for k in range(2):
        fc.insert_after_click('rlCard.closest("div")', k, S4)
    fc.fix_imports(); fc.save()


def carry_operator_modes() -> None:
    fc = FileCarry("OperatorModesLane.test.tsx")
    if "renderAtStage" in "\n".join(fc.lines):
        print("OperatorModesLane already carried"); return
    fc.swap_render(0, S1)  # t1: picks the modes
    fc.swap_render(1, S1)  # t2: defaults, straight to the run
    # t1: the selects live in stage 3
    fc.insert_after_click('gaCard.closest("div")', 0, S3)
    # t1: Run evolution lives in stage 4
    fc.insert_before_click("name: /Run evolution/", 0, S4)
    # t2: straight to the run lane
    fc.insert_after_click('gaCard.closest("div")', 1, S4)
    fc.fix_imports(); fc.save()


def carry_selfies() -> None:
    fc = FileCarry("SelfiesLane.test.tsx")
    if "renderAtStage" in "\n".join(fc.lines):
        print("SelfiesLane already carried"); return
    fc.swap_render(0, S1)  # t1: the GA representation switch
    fc.swap_render(1, S3)  # t2: the prior-sample default's own card
    # t1: chips + selects in stage 3, run in stage 4
    fc.insert_after_click('gaCard.closest("div")', 0, S3)
    fc.insert_before_click("name: /Run evolution/", 0, S4)
    # t2: the SELFIES chip rides the stage-3 prior card; the Train
    # prior button lives in stage 4
    fc.insert_before_click("name: /Train prior/", 0, S4)
    fc.fix_imports(); fc.save()


def carry_stage3() -> None:
    fc = FileCarry("Stage3SuggestedTextInputs.test.tsx")
    if "renderAtStage" in "\n".join(fc.lines):
        print("Stage3 already carried"); return
    fc.swap_render(0, S3)  # t1: the prior-sample default's config lane
    fc.swap_render(1, S1)  # t2: the GA objective-spec lane
    # t1: the train request fires from stage 4
    fc.insert_before_click("name: /Train prior/", 0, S4)
    # t2: the objective spec rides stage 3; the run rides stage 4
    fc.insert_after_click('gaCard.closest("div")', 0, S3)
    fc.insert_before_click("name: /Run evolution/", 0, S4)
    fc.fix_imports(); fc.save()


def carry_staged() -> None:
    fc = FileCarry("StageDSuggestedInputs.test.tsx")
    if "renderAtStage" in "\n".join(fc.lines):
        print("StageD already carried"); return
    fc.swap_render(0, S3)  # t1: the prior card's knobs
    fc.swap_render(1, S3)  # t2: prior card -> train -> sample knobs
    fc.swap_render(2, S1)  # t3: the GA knobs
    # t2: the train + sample buttons live in stage 4
    fc.insert_before_click("name: /Train prior/", 0, S4)
    # t3: knobs in stage 3, the optimize run in stage 4
    fc.insert_after_click('gaCard.closest("div")', 0, S3)
    fc.insert_before_click("name: /Run evolution/", 0, S4)
    fc.fix_imports(); fc.save()


def carry_metrics() -> None:
    fc = FileCarry("MetricsLane.test.tsx")
    if "renderAtStage" in "\n".join(fc.lines):
        print("MetricsLane already carried"); return
    fc.swap_render(0, S1)
    fc.insert_after_click('gaCard.closest("div")', 0, S4)
    fc.insert_before_workingset_wait(S5)
    fc.fix_imports(); fc.save()


def carry_result_charts() -> None:
    fc = FileCarry("ResultCharts.test.tsx")
    if "renderAtStage" in "\n".join(fc.lines):
        print("ResultCharts already carried"); return
    # render order: driveToWorkingSet, the prior-loss test, the RL
    # step curve, the MCTS step curve, the two SELFIES-annex tests
    fc.swap_render(0, S1)   # driveToWorkingSet
    fc.swap_render(1, S4)   # prior-sample default: Train prior lives here
    fc.swap_render(2, S1)   # RL card
    fc.swap_render(3, S1)   # MCTS card
    fc.swap_render(4, ANNEX_SF)
    fc.swap_render(5, ANNEX_SF)
    # driveToWorkingSet: run in stage 4, audit line in stage 5
    fc.insert_after_click('gaCard.closest("div")', 0, S4)
    fc.insert_before_workingset_wait(S5)
    # the RL + MCTS card clicks walk to stage 4
    fc.insert_after_click('rlCard.closest("div")', 0, S4)
    fc.insert_after_click('mctsCard.closest("div")', 0, S4)
    fc.fix_imports(); fc.save()


def carry_feature_generative() -> None:
    fc = FileCarry("FeatureGenerativeLane.test.tsx")
    if "renderAtStage" in "\n".join(fc.lines):
        print("FeatureGenerativeLane already carried"); return
    for k in range(5):
        fc.swap_render(k, ANNEX_FG)
    fc.fix_imports(); fc.save()


if __name__ == "__main__":
    carry_mcts()
    carry_rl()
    carry_operator_modes()
    carry_selfies()
    carry_stage3()
    carry_staged()
    carry_metrics()
    carry_result_charts()
    carry_feature_generative()
    print("all nine lane suites carried")
