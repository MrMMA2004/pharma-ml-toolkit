"""part27 Phase 5 (r442) — the WorkflowDefinition contract guards.

The shared workflow framework's machine-readable half lives in the
frontend carrier ``frontend/src/features/workflows/definitions.ts``;
this suite keeps it honest from the Python side, the same way
``test_frontend_foundation.py`` pins the §10.1 navigation order:

* the ten definition ids ARE the §10.1 workspace order, with
  bacteriology-amr immediately before visualization;
* ``displayName``/``summary`` mirror the navigation carrier
  (``frontend/src/app/workspaces.ts``) verbatim — no forked copy;
* ``supportedAlgorithms`` claims are confined to the LIVE backend
  vocabularies — the algorithm taxonomy's categories
  (``pharmaml.ml.algorithm_catalog``) and the docking route's engine
  trio — so a renamed category or engine turns this suite red before
  the frontend can drift;
* the capability flags stay honest: ``runHistory`` is true only for
  the ML family, exactly the families the ``/api/v1/runs`` registry
  records (ml.train / ml.rsm / ml.multiresponse);
* every workflow carries a 4–6 line introduction ending in the
  honest limitation, ≥3 stages with kebab-case ids, and no generic
  stage label (the Phase-5 heading rule: headings name the actual
  scientific task).
"""

from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FRONTEND = ROOT / "frontend"
DEFS = FRONTEND / "src" / "features" / "workflows" / "definitions.ts"
WORKSPACES = FRONTEND / "src" / "app" / "workspaces.ts"

# part11 §10.1 as amended by part26 R03 — the exact order.
EXPECTED_ORDER = [
    "introduction",
    "datasets",
    "machine-learning",
    "deep-learning",
    "generative-ai",
    "molecular-docking",
    "pkpd",
    "molecular-dynamics",
    "bacteriology-amr",
    "visualization",
]

GENERIC_LABELS = {
    "process",
    "results",
    "output",
    "step",
    "data",
    "run",
    "view",
    # r443's heading review retired these bare action-void labels from
    # the registry ("Execute", "Prepare", "Engine", "Configure", and
    # the self-colliding "Visualization"); the words themselves are
    # now banned on BOTH language sides so no future stage regresses.
    "execute",
    "engine",
    "prepare",
    "configure",
    "visualization",
}


def _defs_source() -> str:
    return DEFS.read_text(encoding="utf-8")


def _definition_blocks(src: str) -> list[str]:
    """The per-workflow object literals inside WORKFLOW_DEFINITIONS."""
    start = src.index("export const WORKFLOW_DEFINITIONS")
    body = src[start:]
    return [m for m in re.split(r"\n  \},", body) if 'id: "' in m]


def _extract_ids(src: str) -> list[str]:
    start = src.index("export const WORKFLOW_DEFINITIONS")
    # only the top-level per-definition ids (the WorkspaceId field)
    return re.findall(r'\n    id: "([a-z-]+)",', src[start:])


def _extract_stage_calls(block: str) -> list[tuple[str, str]]:
    return re.findall(r'stage\(\s*\n?\s*"([a-z0-9-]+)",\s*\n?\s*"([^"]+)"', block)


def _extract_supported_algorithms(block: str) -> list[str]:
    m = re.search(r"supportedAlgorithms: \[(.*?)\]", block, re.DOTALL)
    if m is None:
        return []
    return re.findall(r'"([^"]+)"', m.group(1))


def _extract_capabilities(block: str) -> dict[str, bool]:
    m = re.search(
        r"capabilities: \{ cancellation: (true|false),"
        r" runHistory: (true|false), persistence: (true|false) \}",
        block,
    )
    if m is None:
        pytest_fail = "capabilities block not found"
        raise AssertionError(pytest_fail)
    cancel, history, persist = m.groups()
    return {
        "cancellation": cancel == "true",
        "runHistory": history == "true",
        "persistence": persist == "true",
    }


def _extract_introduction(block: str) -> list[str]:
    m = re.search(r"introduction: \[(.*?)\],\n    stages:", block, re.DOTALL)
    if m is None:
        raise AssertionError("introduction block not found")
    return re.findall(r'"([^"]+)"', m.group(1))


def _workspaces_pairs() -> list[tuple[str, str, str]]:
    src = WORKSPACES.read_text(encoding="utf-8")
    rows = re.findall(
        r'\{\s*id: "([a-z-]+)",\s*label: "([^"]+)",\s*summary:\s*\n?\s*"([^"]+)",',
        src,
    )
    return [(i, l, s) for i, l, s in rows]


class TestWorkflowDefinitionCarrier:
    def test_the_carrier_file_exists(self) -> None:
        assert DEFS.is_file(), f"missing {DEFS}"

    def test_ten_definitions_in_the_ten_workspace_order(self) -> None:
        ids = _extract_ids(_defs_source())
        assert ids == EXPECTED_ORDER
        assert len(ids) == 10

    def test_bacteriology_amr_immediately_before_visualization(self) -> None:
        ids = _extract_ids(_defs_source())
        assert ids.index("bacteriology-amr") + 1 == ids.index("visualization")

    def test_display_names_and_summaries_mirror_the_navigation_carrier(self) -> None:
        src = _defs_source()
        nav = {i: (label, summary) for i, label, summary in _workspaces_pairs()}
        assert set(nav) == set(EXPECTED_ORDER)
        for block in _definition_blocks(src):
            idm = re.search(r'id: "([a-z-]+)"', block)
            assert idm is not None
            wid = idm.group(1)
            name = re.search(r'displayName: "([^"]+)"', block)
            summary = re.search(r'summary:\s*\n?\s*"([^"]+)"', block)
            assert name is not None and summary is not None, wid
            label, nav_summary = nav[wid]
            assert name.group(1) == label, f"{wid} displayName drifted"
            assert summary.group(1) == nav_summary, f"{wid} summary drifted"

    def test_algorithm_claims_confine_to_the_live_backend_vocabularies(self) -> None:
        from pharmaml.api.routes.docking import _ENGINES
        from pharmaml.ml.algorithm_catalog import CATEGORIES

        allowed = set(CATEGORIES) | set(_ENGINES)
        src = _defs_source()
        claims: list[tuple[str, str]] = []
        for block in _definition_blocks(src):
            idm = re.search(r'id: "([a-z-]+)"', block)
            assert idm is not None
            for claim in _extract_supported_algorithms(block):
                claims.append((idm.group(1), claim))
        assert claims, "no algorithm claims found — the extraction broke"
        for wid, claim in claims:
            assert claim in allowed, f"{wid} claims {claim!r} — not a live vocabulary term"

    def test_docking_claims_the_engine_trio_exactly(self) -> None:
        from pharmaml.api.routes.docking import _ENGINES

        src = _defs_source()
        for block in _definition_blocks(src):
            if 'id: "molecular-docking"' in block:
                assert sorted(_extract_supported_algorithms(block)) == sorted(_ENGINES)
                engine_m = re.search(r"engineSelection: \[(.*?)\]", block, re.DOTALL)
                assert engine_m is not None
                assert sorted(re.findall(r'"([^"]+)"', engine_m.group(1))) == sorted(_ENGINES)
                return
        raise AssertionError("molecular-docking block not found")

    def test_run_history_is_the_ml_family_only(self) -> None:
        src = _defs_source()
        for block in _definition_blocks(src):
            idm = re.search(r'id: "([a-z-]+)"', block)
            assert idm is not None
            caps = _extract_capabilities(block)
            if idm.group(1) == "machine-learning":
                assert caps["runHistory"] is True
            else:
                assert caps["runHistory"] is False, f"{idm.group(1)} claimed runHistory"

    def test_every_workflow_carries_a_four_to_six_line_introduction_with_limitation(
        self,
    ) -> None:
        src = _defs_source()
        for block in _definition_blocks(src):
            idm = re.search(r'id: "([a-z-]+)"', block)
            assert idm is not None
            intro = _extract_introduction(block)
            assert 4 <= len(intro) <= 6, f"{idm.group(1)} introduction is {len(intro)} lines"
            assert "limitation" in intro[-1].lower(), f"{idm.group(1)} lacks the limitation line"

    def test_stages_are_kebab_case_unique_and_scientifically_labelled(self) -> None:
        src = _defs_source()
        total = 0
        for block in _definition_blocks(src):
            idm = re.search(r'id: "([a-z-]+)"', block)
            assert idm is not None
            display = re.search(r'displayName: "([^"]+)"', block)
            stages = _extract_stage_calls(block)
            assert len(stages) >= 3, f"{idm.group(1)} has {len(stages)} stages"
            ids = [sid for sid, _ in stages]
            assert len(ids) == len(set(ids)), f"{idm.group(1)} duplicate stage ids"
            for sid, label in stages:
                assert re.fullmatch(r"[a-z][a-z0-9-]*", sid), f"bad id {sid}"
                assert label.strip().lower() not in GENERIC_LABELS, (
                    f"{idm.group(1)}/{sid} generic label {label!r}"
                )
                assert len(label.strip()) > 2, f"{idm.group(1)}/{sid} label too short"
                # the r443 self-collision rule: no stage label may equal
                # its own workflow's display name (the visualization
                # workflow once carried a stage labelled "Visualization")
                if display is not None:
                    assert label.strip().lower() != display.group(1).strip().lower(), (
                        f"{idm.group(1)}/{sid} label {label!r} collides with the workflow name"
                    )
            total += len(stages)
        assert total >= 70, f"only {total} stages across the ten workflows"

    def test_the_pkpd_stage_ids_match_the_shipped_registry(self) -> None:
        src = _defs_source()
        for block in _definition_blocks(src):
            if 'id: "pkpd"' in block:
                ids = [sid for sid, _ in _extract_stage_calls(block)]
                assert ids == [
                    "import",
                    "inspect",
                    "select-model",
                    "configure",
                    "fit",
                    "diagnostics",
                    "visualize",
                    "export",
                ]
                return
        raise AssertionError("pkpd block not found")

    def test_the_bacteriology_stage_ids_match_the_shipped_registry(self) -> None:
        # r444 — the second shell migration. The registry was trued to
        # the shipped BacteriologyPage at r444 (the r442 draft had split
        # the AST lane into ast-mic + breakpoint-interpretation and
        # missed the part25 Phase-16 audit board); this Python twin of
        # the vitest parity pin keeps the source contract honest even
        # when the frontend suite is not the one running.
        src = _defs_source()
        for block in _definition_blocks(src):
            if 'id: "bacteriology-amr"' in block:
                stages = _extract_stage_calls(block)
                ids = [sid for sid, _ in stages]
                assert ids == [
                    "organisms",
                    "isolates",
                    "antibiotics",
                    "ast",
                    "resistance",
                    "genomics",
                    "epidemiology",
                    "ml",
                    "reports",
                    "audit",
                ]
                labels = [label for _, label in stages]
                assert labels == [
                    "Organisms",
                    "Isolates",
                    "Antibiotics",
                    "AST & Breakpoints",
                    "Resistance",
                    "Genomics",
                    "Epidemiology",
                    "AMR ML",
                    "Reports",
                    "Workspace Audit",
                ]
                return
        raise AssertionError("bacteriology-amr block not found")

    def test_the_ml_stage_ids_match_the_shipped_registry(self) -> None:
        # r446 — the third shell migration. The registry was trued to
        # the shipped MLPage at r446 (the r442 draft had 12 stages that
        # forked from the page at every seam: Target/Features split,
        # no Compare, the whole specialist + annex surface missing);
        # this Python twin of the vitest parity pin keeps the source
        # contract honest even when the frontend suite is not running.
        src = _defs_source()
        for block in _definition_blocks(src):
            if 'id: "machine-learning"' in block:
                stages = _extract_stage_calls(block)
                ids = [sid for sid, _ in stages]
                assert ids == [
                    "select-dataset",
                    "target-features",
                    "preprocess",
                    "configure-split-cv",
                    "select-algorithm",
                    "configure-hyperparameters",
                    "train",
                    "evaluate-predictions",
                    "compare",
                    "applicability-domain",
                    "admet-profile",
                    "drug-target-interaction",
                    "drug-repurposing",
                    "drug-response",
                    "pharmacogenomics",
                    "multiobjective-optimization",
                    "workflow-builder",
                    "semi-supervised-learning",
                    "explainability",
                    "multiresponse-regression",
                    "experimental-design",
                    "export",
                    "unsupervised-learning",
                    "reinforcement-learning",
                    "distributions",
                    "cleaning-sampling",
                    "algorithm-catalog",
                    "feature-selection",
                    "ad-method-catalog",
                ]
                labels = [label for _, label in stages]
                assert labels == [
                    "Select Dataset",
                    "Target & Features",
                    "Preprocess",
                    "Configure Split / CV",
                    "Select Algorithm",
                    "Configure Hyperparameters",
                    "Train",
                    "Evaluate — Inspect Predictions",
                    "Compare",
                    "Applicability Domain",
                    "ADMET Profile",
                    "Drug–Target Interaction",
                    "Drug Repurposing",
                    "Cancer Cell-Line Drug Response",
                    "Pharmacogenomics",
                    "Multi-objective Optimization",
                    "Workflow Builder",
                    "Semi-supervised Learning",
                    "Explainability & Uncertainty",
                    "Multi-Response Regression",
                    "Experimental Design & Response Surface",
                    "Export",
                    "Unsupervised Learning",
                    "Reinforcement Learning",
                    "Statistical Distributions",
                    "Data Cleaning & Sampling",
                    "Algorithm Catalog",
                    "Feature Selection",
                    "AD Method Catalog",
                ]
                # the r446 truing also adds the EXPERIMENTAL
                # reinforcement-learning lane's taxonomy claim
                algorithms = _extract_supported_algorithms(block)
                assert "reinforcement_learning" in algorithms
                return
        raise AssertionError("machine-learning block not found")

    def test_the_dl_stage_ids_match_the_shipped_registry(self) -> None:
        # r447 — the fourth shell migration. The registry was trued to
        # the shipped DLPage at r447 (the r442 draft had 8 stages that
        # forked from the page at every seam: Architecture/Configure as
        # single stages where the page ships Select Architecture plus
        # Configure Model AND Configure Training, no Monitor, no
        # Visualize, the whole annex surface missing); this Python twin
        # of the vitest parity pin keeps the source contract honest
        # even when the frontend suite is not running.
        src = _defs_source()
        for block in _definition_blocks(src):
            if 'id: "deep-learning"' in block:
                stages = _extract_stage_calls(block)
                ids = [sid for sid, _ in stages]
                assert ids == [
                    "select-dataset",
                    "validate",
                    "preprocess",
                    "select-architecture",
                    "configure-model",
                    "configure-training",
                    "train",
                    "monitor",
                    "evaluate-predictions",
                    "visualize",
                    "save-checkpoint",
                    "graph-neural-network",
                    "directed-mpnn",
                    "sequence-cnn",
                    "tabular-autoencoder",
                ]
                labels = [label for _, label in stages]
                assert labels == [
                    "Select Dataset",
                    "Validate",
                    "Preprocess",
                    "Select Architecture",
                    "Configure Model",
                    "Configure Training",
                    "Train",
                    "Monitor",
                    "Evaluate — Inspect Predictions",
                    "Visualize",
                    "Save Checkpoint / Export",
                    "GNN / MPNN — the graph lane",
                    "D-MPNN — the molecular lane",
                    "Sequence CNN — the convolutional lane",
                    "Tabular autoencoder — the representation lane",
                ]
                # the neural_architecture claim survives the truing
                algorithms = _extract_supported_algorithms(block)
                assert "neural_architecture" in algorithms
                return
        raise AssertionError("deep-learning block not found")

    def test_the_generative_stage_ids_match_the_shipped_registry(self) -> None:
        # r448 — the fifth shell migration. The registry was trued to
        # the shipped GenerativePage at r448 (the r442 draft's ten
        # stages forked from the page on labels — Select Method vs the
        # page's Select Generation Method, Starting Molecules vs
        # Define Starting Molecules, Constraints/Objectives vs
        # Configure Constraints/Objectives, Properties vs Calculate
        # Properties — and the annex surface lived unregistered); this
        # Python twin of the vitest parity pin keeps the source
        # contract honest even when the frontend suite is not running.
        src = _defs_source()
        for block in _definition_blocks(src):
            if 'id: "generative-ai"' in block:
                stages = _extract_stage_calls(block)
                ids = [sid for sid, _ in stages]
                assert ids == [
                    "select-method",
                    "starting-molecules",
                    "constraints-objectives",
                    "generate",
                    "validate",
                    "properties",
                    "filter",
                    "rank",
                    "visualize",
                    "export",
                    "selfies-robustness",
                    "feature-generative",
                ]
                labels = [label for _, label in stages]
                assert labels == [
                    "Select Generation Method",
                    "Define Starting Molecules",
                    "Configure Constraints/Objectives",
                    "Generate",
                    "Validate",
                    "Calculate Properties",
                    "Filter",
                    "Rank",
                    "Visualize",
                    "Export",
                    "SELFIES robustness — validity under corruption",
                    "Feature-space GAN & diffusion — the generative model lanes",
                ]
                # the evolutionary claim survives the truing
                algorithms = _extract_supported_algorithms(block)
                assert "evolutionary_optimization" in algorithms
                return
        raise AssertionError("generative-ai block not found")
    def test_the_docking_stage_ids_match_the_shipped_registry(self) -> None:
        # r450 — the sixth shell migration. The registry was trued to
        # the shipped DockingPage at r450 (the r442 draft's nine stages
        # forked from the page on labels — Ligands vs the page's Select
        # Ligands, Receptor vs Prepare Receptor, Binding Site/Grid vs
        # Define Binding Site/Grid, Select Engine vs Configure Engine,
        # Dock vs Run Docking, Poses vs Inspect Poses, Interactions vs
        # Analyze Interactions — and the Visualize stage lived
        # unregistered); this Python twin of the vitest parity pin
        # keeps the source contract honest even when the frontend
        # suite is not running.
        src = _defs_source()
        for block in _definition_blocks(src):
            if 'id: "molecular-docking"' in block:
                stages = _extract_stage_calls(block)
                ids = [sid for sid, _ in stages]
                assert ids == [
                    "ligands",
                    "prepare",
                    "receptor",
                    "binding-site-grid",
                    "engine",
                    "dock",
                    "poses",
                    "interactions",
                    "visualize",
                    "export",
                ]
                labels = [label for _, label in stages]
                assert labels == [
                    "Select Ligands",
                    "Prepare Ligands",
                    "Prepare Receptor",
                    "Define Binding Site/Grid",
                    "Configure Engine",
                    "Run Docking",
                    "Inspect Poses",
                    "Analyze Interactions",
                    "Visualize",
                    "Export",
                ]
                # the engine-trio claim survives the truing
                algorithms = _extract_supported_algorithms(block)
                assert sorted(algorithms) == ["autodock4", "autogrid4", "vina"]
                return
        raise AssertionError("molecular-docking block not found")

    def test_the_md_stage_ids_match_the_shipped_registry(self) -> None:
        # r455 — the seventh shell migration. The r442 registry was
        # already canonical on the labels (the r443 renames — "Run
        # Selected Analysis" over the page's bare "Execute", "Inspect"
        # over the page's "Inspect Results"); r455 trues the page INTO
        # the registry. This Python twin of the vitest parity pin keeps
        # the source contract honest even when the frontend suite is
        # not running.
        src = _defs_source()
        for block in _definition_blocks(src):
            if 'id: "molecular-dynamics"' in block:
                stages = _extract_stage_calls(block)
                ids = [sid for sid, _ in stages]
                assert ids == [
                    "load-topology-trajectory",
                    "validate",
                    "select-analysis",
                    "execute",
                    "inspect",
                    "visualize",
                    "export",
                ]
                labels = [label for _, label in stages]
                assert labels == [
                    "Load Topology/Trajectory",
                    "Validate",
                    "Select Analysis",
                    "Run Selected Analysis",
                    "Inspect",
                    "Visualize",
                    "Export",
                ]
                return
        raise AssertionError("molecular-dynamics block not found")

    def test_the_datasets_stage_ids_match_the_shipped_registry(self) -> None:
        # r456 — the eighth shell migration. The r442 draft registry
        # carried NINE stages with a standalone Feature Selection stage
        # the shipped page folds into its Clean / Standardize / Select
        # Columns stage (the r444 BACT fold precedent); r456 trued the
        # registry to the page's eight-stage rail. This Python twin of
        # the vitest parity pin keeps the source contract honest even
        # when the frontend suite is not running.
        src = _defs_source()
        for block in _definition_blocks(src):
            if 'id: "datasets"' in block:
                stages = _extract_stage_calls(block)
                ids = [sid for sid, _ in stages]
                assert ids == [
                    "import",
                    "inspect",
                    "validate",
                    "clean",
                    "descriptor-generation",
                    "split-leakage-audit",
                    "visualize",
                    "export",
                ]
                labels = [label for _, label in stages]
                assert labels == [
                    "Import",
                    "Inspect",
                    "Validate",
                    "Clean / Standardize / Select Columns",
                    "Descriptor / Fingerprint Generation",
                    "Split / Leakage Audit",
                    "Visualize",
                    "Export",
                ]
                return
        raise AssertionError("datasets block not found")

    def test_the_introduction_stage_ids_match_the_shipped_registry(self) -> None:
        # r457 — the ninth shell migration. The r442 draft registry
        # carried a standalone "overview" stage ("What PharmaML Studio
        # Is") that structurally collides with the shared shell's own
        # reserved Overview stage; r457 trues the registry to the
        # shipped rail by the fold (the r456 fold precedent) — the
        # shell's Overview IS this page's opening orientation, leaving
        # the four navigable sections. This Python twin of the vitest
        # parity pin keeps the source contract honest even when the
        # frontend suite is not running.
        src = _defs_source()
        for block in _definition_blocks(src):
            if 'id: "introduction"' in block:
                stages = _extract_stage_calls(block)
                ids = [sid for sid, _ in stages]
                assert ids == [
                    "workspaces",
                    "census",
                    "design-directions",
                    "database",
                ]
                labels = [label for _, label in stages]
                assert labels == [
                    "The Ten Workspaces",
                    "Live Capability Census",
                    "Design Directions Evidence",
                    "The Studio Database",
                ]
                return
        raise AssertionError("introduction block not found")

    def test_the_visualization_stage_ids_match_the_shipped_registry(self) -> None:
        # r458 — the TENTH and final shell migration. The r442 registry
        # was already canonical on the seven-stage rail (the r443
        # renames — "Choose Visualization" over the page's "Select
        # Visualization", "Variables" over "Configure Variables" — and
        # the FOLD: the page's old stage-6 Filter/Compare + stage-7
        # Cross-workflow lanes ride the single registry `compare`
        # stage, the r444/r456 fold precedent); r458 trues the page
        # INTO the registry. This Python twin of the vitest parity pin
        # keeps the source contract honest even when the frontend
        # suite is not running.
        src = _defs_source()
        for block in _definition_blocks(src):
            if 'id: "visualization"' in block:
                stages = _extract_stage_calls(block)
                ids = [sid for sid, _ in stages]
                assert ids == [
                    "select-source",
                    "choose-visualization",
                    "variables",
                    "generate",
                    "inspect",
                    "compare",
                    "export",
                ]
                labels = [label for _, label in stages]
                assert labels == [
                    "Select Dataset/Analysis Result",
                    "Choose Visualization",
                    "Variables",
                    "Generate",
                    "Inspect",
                    "Compare",
                    "Export",
                ]
                return
        raise AssertionError("visualization block not found")
