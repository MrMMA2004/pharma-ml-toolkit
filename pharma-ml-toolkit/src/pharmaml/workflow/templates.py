"""The built-in workflow templates (part13 Phase 6, §8 — the
round-322 API lane; §8's "saved workflow templates").

The guided QSAR template transcribes §8's own example chain —
Dataset Import → Standardization → Descriptor Generation →
Feature Selection → Data Split → Model Training → Model Evaluation →
Applicability Domain → SHAP → Report Generation — with ONE honest
reorder: the split runs BEFORE feature selection, because the
toolkit's own leakage rule (selection fitted on training data only,
the look.ipynb fix) is a contract, not a preference.  The template's
note says so explicitly; nothing is silently rearranged.

Every template is a plain :class:`WorkflowSpec` — serialisable,
validatable, and executable by the same engine the GUI will drive
(the GUI lane rides the next continuation).
"""

from __future__ import annotations

from .engine import NodeSpec, WorkflowSpec

__all__ = ["TEMPLATE_REGISTRY", "list_templates"]


def _guided_qsar() -> WorkflowSpec:
    nodes: dict[str, NodeSpec] = {}
    nodes["import"] = NodeSpec(
        node_id="import",
        step_id="dataset.import",
        params={"smiles_column": "smiles", "target_column": "pIC50"},
    )
    nodes["standardize"] = NodeSpec(
        node_id="standardize",
        step_id="chem.standardize",
        params={"smiles_column": "smiles"},
        wiring={"dataset": {"node": "import", "port": "dataset"}},
    )
    nodes["descriptors"] = NodeSpec(
        node_id="descriptors",
        step_id="chem.descriptors",
        params={"descriptor_set": "rdkit_all", "smiles_column": "smiles"},
        wiring={"dataset": {"node": "standardize", "port": "dataset"}},
    )
    nodes["split"] = NodeSpec(
        node_id="split",
        step_id="ml.split",
        params={"target_column": "pIC50", "test_size": 0.25},
        wiring={"dataset": {"node": "descriptors", "port": "dataset"}},
    )
    nodes["selection"] = NodeSpec(
        node_id="selection",
        step_id="ml.feature_selection",
        params={"k": 8},
        wiring={"split": {"node": "split", "port": "split"}},
    )
    nodes["train"] = NodeSpec(
        node_id="train",
        step_id="ml.train",
        params={"model": "random_forest", "task": "regression"},
        wiring={"split": {"node": "selection", "port": "split"}},
    )
    nodes["evaluate"] = NodeSpec(
        node_id="evaluate",
        step_id="ml.evaluate",
        params={"task": "regression"},
        wiring={
            "split": {"node": "selection", "port": "split"},
            "model": {"node": "train", "port": "model"},
        },
    )
    nodes["applicability"] = NodeSpec(
        node_id="applicability",
        step_id="ml.applicability",
        params={"residual_limit": 3.0},
        wiring={
            "split": {"node": "selection", "port": "split"},
            "model": {"node": "train", "port": "model"},
        },
    )
    nodes["shap"] = NodeSpec(
        node_id="shap",
        step_id="ml.shap",
        wiring={
            "split": {"node": "selection", "port": "split"},
            "model": {"node": "train", "port": "model"},
        },
    )
    nodes["report"] = NodeSpec(
        node_id="report",
        step_id="report.generate",
        params={"title": "Guided QSAR workflow report"},
        wiring={
            "metrics": {"node": "evaluate", "port": "metrics"},
            "ad_report": {"node": "applicability", "port": "ad_report"},
            "shap_summary": {"node": "shap", "port": "shap_summary"},
        },
    )
    return WorkflowSpec(
        name="guided-qsar",
        description=(
            "part13 §8's own example chain, wired over the REAL "
            "backends: import, standardization, rdkit descriptors, "
            "the leakage-safe split-then-select arrangement, a "
            "random-forest regression fit with its held-out "
            "evaluation, the leverage/Williams applicability domain, "
            "the tree-explainer SHAP summary, and the multi-page PDF "
            "report."
        ),
        nodes=nodes,
        metadata={
            "lineage": "part13 §8 example chain (Dataset Import -> "
                        "Standardization -> Descriptor Generation -> "
                        "[Data Split before Feature Selection: the "
                        "toolkit's leakage rule] -> Model Training -> "
                        "Model Evaluation -> Applicability Domain -> "
                        "SHAP -> Report Generation)",
            "leakage_note": (
                "feature selection is fitted on the training split "
                "only and applied to the held-out frame as a pure "
                "column subset -- the look.ipynb fix, kept as the "
                "contract even though §8's illustrative order lists "
                "selection first"
            ),
        },
    )


def _minimal_regression() -> WorkflowSpec:
    nodes: dict[str, NodeSpec] = {}
    nodes["import"] = NodeSpec(
        node_id="import",
        step_id="dataset.import",
        params={"smiles_column": "smiles", "target_column": "pIC50"},
    )
    nodes["descriptors"] = NodeSpec(
        node_id="descriptors",
        step_id="chem.descriptors",
        params={"descriptor_set": "rdkit_all", "smiles_column": "smiles"},
        wiring={"dataset": {"node": "import", "port": "dataset"}},
    )
    nodes["split"] = NodeSpec(
        node_id="split",
        step_id="ml.split",
        params={"target_column": "pIC50", "test_size": 0.25},
        wiring={"dataset": {"node": "descriptors", "port": "dataset"}},
    )
    nodes["train"] = NodeSpec(
        node_id="train",
        step_id="ml.train",
        params={"model": "random_forest", "task": "regression"},
        wiring={"split": {"node": "split", "port": "split"}},
    )
    nodes["evaluate"] = NodeSpec(
        node_id="evaluate",
        step_id="ml.evaluate",
        params={"task": "regression"},
        wiring={
            "split": {"node": "split", "port": "split"},
            "model": {"node": "train", "port": "model"},
        },
    )
    nodes["report"] = NodeSpec(
        node_id="report",
        step_id="report.generate",
        params={"title": "Minimal regression workflow report"},
        wiring={"metrics": {"node": "evaluate", "port": "metrics"}},
    )
    return WorkflowSpec(
        name="minimal-regression",
        description=(
            "The six-node core: import, rdkit descriptors, split, "
            "random-forest regression fit, held-out evaluation, PDF "
            "report — the smallest honest chain a caller can rewire "
            "from (a split needs numeric features: the SMILES frame "
            "alone carries none)."
        ),
        nodes=nodes,
        metadata={
            "lineage": "the minimal core chain (import -> descriptors "
                        "-> split -> train -> evaluate -> report)",
        },
    )


def _admet_triage() -> WorkflowSpec:
    nodes: dict[str, NodeSpec] = {}
    nodes["import"] = NodeSpec(
        node_id="import",
        step_id="dataset.import",
        params={"smiles_column": "smiles", "target_column": "pIC50"},
    )
    nodes["standardize"] = NodeSpec(
        node_id="standardize",
        step_id="chem.standardize",
        params={"smiles_column": "smiles"},
        wiring={"dataset": {"node": "import", "port": "dataset"}},
    )
    nodes["descriptors"] = NodeSpec(
        node_id="descriptors",
        step_id="chem.descriptors",
        params={"descriptor_set": "rdkit_all", "smiles_column": "smiles"},
        wiring={"dataset": {"node": "standardize", "port": "dataset"}},
    )
    nodes["split"] = NodeSpec(
        node_id="split",
        step_id="ml.split",
        params={"target_column": "pIC50", "test_size": 0.25},
        wiring={"dataset": {"node": "descriptors", "port": "dataset"}},
    )
    nodes["selection"] = NodeSpec(
        node_id="selection",
        step_id="ml.feature_selection",
        params={"k": 8},
        wiring={"split": {"node": "split", "port": "split"}},
    )
    nodes["train"] = NodeSpec(
        node_id="train",
        step_id="ml.train",
        params={"model": "random_forest", "task": "regression"},
        wiring={"split": {"node": "selection", "port": "split"}},
    )
    nodes["evaluate"] = NodeSpec(
        node_id="evaluate",
        step_id="ml.evaluate",
        params={"task": "regression"},
        wiring={
            "split": {"node": "selection", "port": "split"},
            "model": {"node": "train", "port": "model"},
        },
    )
    nodes["admet"] = NodeSpec(
        node_id="admet",
        step_id="admet.scorecard",
        params={"smiles_column": "smiles"},
        wiring={"dataset": {"node": "standardize", "port": "dataset"}},
    )
    nodes["report"] = NodeSpec(
        node_id="report",
        step_id="report.generate",
        params={"title": "ADMET triage workflow report"},
        wiring={
            "metrics": {"node": "evaluate", "port": "metrics"},
            "admet_report": {"node": "admet", "port": "admet_report"},
        },
    )
    return WorkflowSpec(
        name="admet-triage",
        description=(
            "Compound intake through standardization, rdkit descriptors, "
            "the leakage-safe split-then-select arrangement, a random-forest "
            "regression fit with held-out evaluation, the offline ADMET "
            "physchem/radial scorecard over the standardized molecule set, "
            "and a PDF report carrying both the metrics and the scorecard."
        ),
        nodes=nodes,
        metadata={
            "lineage": (
                "import -> standardization -> descriptors -> split -> "
                "selection -> train -> evaluate + ADMET scorecard -> report"
            ),
            "leakage_note": (
                "feature selection is fitted on the training split only and "
                "applied to the held-out frame as a pure column subset -- "
                "the look.ipynb fix, kept as the contract"
            ),
            "admet_note": (
                "the ADMET scorecard is the offline physchem panel and the "
                "vendored DrugBank radial grid (model estimates, never "
                "experimental facts); the 41 TDC-trained chemprop ensembles "
                "are NOT shipped, so no learned endpoint prediction is made"
            ),
        },
    )


def _docking_md() -> WorkflowSpec:
    nodes: dict[str, NodeSpec] = {}
    nodes["import"] = NodeSpec(
        node_id="import",
        step_id="dataset.import",
        params={"smiles_column": "smiles", "target_column": "pIC50"},
    )
    nodes["docking_score"] = NodeSpec(
        node_id="docking_score",
        step_id="docking.score",
        params={
            "label_column": "ligand",
            "affinity_column": "best_lowest_energy",
            "atoms_column": "num_heavy_atoms",
            "evidence_columns": "",
        },
        wiring={"dataset": {"node": "import", "port": "dataset"}},
    )
    nodes["md_timeseries"] = NodeSpec(
        node_id="md_timeseries",
        step_id="md.timeseries",
        params={
            "time_column": "time",
            "group_column": "ligand",
            "metric_columns": "rmsd,rg",
        },
        wiring={"dataset": {"node": "import", "port": "dataset"}},
    )
    nodes["report"] = NodeSpec(
        node_id="report",
        step_id="report.generate",
        params={"title": "Docking-to-MD workflow report"},
        wiring={
            "docking_report": {
                "node": "docking_score", "port": "docking_report",
            },
            "md_report": {"node": "md_timeseries", "port": "md_report"},
        },
    )
    return WorkflowSpec(
        name="docking-md",
        description=(
            "Docking-to-MD handoff table: per-frame MD analysis rows "
            "joined with each ligand's docking score row are scored by "
            "the docking backend (ligand efficiency per ligand) and "
            "summarised by the MD backend (per-ligand metric statistics "
            "and guarded correlations), then written into one PDF report."
        ),
        nodes=nodes,
        metadata={
            "lineage": (
                "import -> docking.score + md.timeseries -> report"
            ),
            "handoff_note": (
                "one records table carries the per-frame MD rows joined "
                "with each ligand's docking columns (ligand, "
                "best_lowest_energy, num_heavy_atoms) plus the generic "
                "import columns (smiles, numeric pIC50); the docking step "
                "deduplicates the repeated ligand rows and the MD step "
                "groups frames by ligand"
            ),
            "docking_note": (
                "ligand efficiency and optional consensus rescoring run "
                "over the inline summary rows only; no docking engine "
                "binary is launched by the workflow"
            ),
            "md_note": (
                "the MD step summarises the exported per-frame metrics "
                "(rmsd, rg) with the guarded Pearson backend; no "
                "trajectory file is read and no MDAnalysis engine runs"
            ),
        },
    )


#: The built-in template registry (§8's "saved workflow templates").
def _docking_md_pkpd() -> WorkflowSpec:
    nodes: dict[str, NodeSpec] = {}
    nodes["import"] = NodeSpec(
        node_id="import",
        step_id="dataset.import",
        params={"smiles_column": "smiles", "target_column": "pIC50"},
    )
    nodes["docking_score"] = NodeSpec(
        node_id="docking_score",
        step_id="docking.score",
        params={
            "label_column": "ligand",
            "affinity_column": "best_lowest_energy",
            "atoms_column": "num_heavy_atoms",
            "evidence_columns": "",
        },
        wiring={"dataset": {"node": "import", "port": "dataset"}},
    )
    nodes["md_timeseries"] = NodeSpec(
        node_id="md_timeseries",
        step_id="md.timeseries",
        params={
            "time_column": "time",
            "group_column": "ligand",
            "metric_columns": "rmsd,rg",
        },
        wiring={"dataset": {"node": "import", "port": "dataset"}},
    )
    nodes["pkpd_nca"] = NodeSpec(
        node_id="pkpd_nca",
        step_id="pkpd.nca",
        params={
            "time_column": "time",
            "conc_column": "conc",
            "group_column": "ligand",
        },
        wiring={"dataset": {"node": "import", "port": "dataset"}},
    )
    nodes["report"] = NodeSpec(
        node_id="report",
        step_id="report.generate",
        params={"title": "Docking-MD-PK/PD workflow report"},
        wiring={
            "docking_report": {
                "node": "docking_score", "port": "docking_report",
            },
            "md_report": {"node": "md_timeseries", "port": "md_report"},
            "pkpd_report": {"node": "pkpd_nca", "port": "pkpd_report"},
        },
    )
    return WorkflowSpec(
        name="docking-md-pkpd",
        description=(
            "Docking-to-MD-to-PK/PD handoff: per-ligand docking scores, "
            "per-frame MD metrics, and per-profile NCA (AUC, MRT, Cmax, "
            "Tmax, terminal half-life) written into one PDF report."
        ),
        nodes=nodes,
        metadata={
            "lineage": (
                "import -> docking.score + md.timeseries + pkpd.nca -> report"
            ),
            "handoff_note": (
                "one records table carries the per-frame MD rows joined "
                "with each ligand's docking columns (ligand, "
                "best_lowest_energy, num_heavy_atoms) plus the generic "
                "import columns (smiles, numeric pIC50). The PK/PD NCA "
                "step additionally requires a concentration column "
                "('conc' by default) holding concentration-time samples "
                "for each ligand/profile; rows without a finite "
                "concentration are reported, never silently dropped."
            ),
            "pkpd_note": (
                "NCA uses the backend's own trapezoidal AUC and terminal-"
                "phase rule; groups with fewer than two finite (time, conc) "
                "samples are reported, never silently dropped."
            ),
        },
    )


def _pkpd_scenario() -> WorkflowSpec:
    nodes: dict[str, NodeSpec] = {}
    nodes["import"] = NodeSpec(
        node_id="import",
        step_id="dataset.import",
        params={"smiles_column": "smiles", "target_column": "pIC50"},
    )
    nodes["pkpd_scenario"] = NodeSpec(
        node_id="pkpd_scenario",
        step_id="pkpd.scenario",
        params={
            "scenario_column": "scenario",
            "dose_column": "dose",
            "tau_column": "tau",
            "n_doses_column": "n_doses",
        },
        wiring={"dataset": {"node": "import", "port": "dataset"}},
    )
    nodes["report"] = NodeSpec(
        node_id="report",
        step_id="report.generate",
        params={"title": "PK/PD dose-scenario workflow report"},
        wiring={
            "scenario_report": {
                "node": "pkpd_scenario", "port": "scenario_report",
            },
        },
    )
    return WorkflowSpec(
        name="pkpd-scenario",
        description=(
            "Dose-scenario comparison: several dosing regimens are "
            "simulated with the PK/PD backend's one-compartment oral "
            "(Bateman) model and superposition, reporting per-scenario "
            "Cmax, Tmax, AUC and trough in one PDF report."
        ),
        nodes=nodes,
        metadata={
            "lineage": (
                "import -> pkpd.scenario -> report"
            ),
            "handoff_note": (
                "the imported records table must carry the scenario "
                "columns (scenario, dose, tau, n_doses) plus the generic "
                "import columns (smiles, numeric pIC50); the scenario "
                "step reads dose/tau/n_doses per row and reports every "
                "scenario, never silently dropping one"
            ),
            "pkpd_note": (
                "the comparison uses the backend's own one-compartment "
                "oral (Bateman) model with superposition; no ODE solver "
                "or NLME engine runs here"
            ),
        },
    )


def _edge_contracts(nodes: dict[str, NodeSpec]) -> list[dict[str, str]]:
    """Derive the explicit typed edge contracts of a template.

    Every wiring edge is described by its producer node/step/port, its
    consumer node/step/port and the port kind that both sides agree on.
    The engine's ``validate()`` already enforces the kind equality; this
    table makes that contract readable from the template metadata and
    the API template index (part35 Phase 4 cross-workspace pipeline gap).
    """
    from .contracts import STEP_REGISTRY

    edges: list[dict[str, str]] = []
    for node in nodes.values():
        step = STEP_REGISTRY[node.step_id]
        inputs = {p.name: p for p in step.inputs}
        for port in sorted(node.wiring):
            edge = node.wiring[port]
            source = nodes[edge["node"]]
            source_step = STEP_REGISTRY[source.step_id]
            source_port = next(
                p for p in source_step.outputs if p.name == edge["port"]
            )
            edges.append({
                "from": source.node_id,
                "from_step": source.step_id,
                "from_port": edge["port"],
                "to": node.node_id,
                "to_step": node.step_id,
                "to_port": port,
                "kind": inputs[port].kind,
            })
            if source_port.kind != inputs[port].kind:
                raise ValueError(
                    f"edge contract kind mismatch: {source.node_id}."
                    f"{edge['port']} is {source_port.kind!r} but "
                    f"{node.node_id}.{port} needs {inputs[port].kind!r}"
                )
    return edges


def _research_pipeline() -> WorkflowSpec:
    """The canonical cross-workspace research pipeline.

    One typed chain: compound intake (import + standardization) ->
    docking score -> MD timeseries -> PK/PD NCA + dose scenario ->
    ADMET scorecard -> PDF report.  Every edge names its port kind
    explicitly in ``metadata['edge_contracts']``; the offline handoff
    table is one records list carrying every stage's columns.
    """
    nodes: dict[str, NodeSpec] = {}
    nodes["import"] = NodeSpec(
        node_id="import",
        step_id="dataset.import",
        params={"smiles_column": "smiles", "target_column": "pIC50"},
    )
    nodes["standardize"] = NodeSpec(
        node_id="standardize",
        step_id="chem.standardize",
        params={"smiles_column": "smiles"},
        wiring={"dataset": {"node": "import", "port": "dataset"}},
    )
    nodes["docking_score"] = NodeSpec(
        node_id="docking_score",
        step_id="docking.score",
        params={
            "label_column": "ligand",
            "affinity_column": "best_lowest_energy",
            "atoms_column": "num_heavy_atoms",
            "evidence_columns": "",
        },
        wiring={"dataset": {"node": "standardize", "port": "dataset"}},
    )
    nodes["md_timeseries"] = NodeSpec(
        node_id="md_timeseries",
        step_id="md.timeseries",
        params={
            "time_column": "time",
            "group_column": "ligand",
            "metric_columns": "rmsd,rg",
        },
        wiring={"dataset": {"node": "standardize", "port": "dataset"}},
    )
    nodes["pkpd_nca"] = NodeSpec(
        node_id="pkpd_nca",
        step_id="pkpd.nca",
        params={
            "time_column": "time",
            "conc_column": "conc",
            "group_column": "ligand",
        },
        wiring={"dataset": {"node": "standardize", "port": "dataset"}},
    )
    nodes["pkpd_scenario"] = NodeSpec(
        node_id="pkpd_scenario",
        step_id="pkpd.scenario",
        params={
            "scenario_column": "scenario",
            "dose_column": "dose",
            "tau_column": "tau",
            "n_doses_column": "n_doses",
        },
        wiring={"dataset": {"node": "standardize", "port": "dataset"}},
    )
    nodes["pkpd_nlme"] = NodeSpec(
        node_id="pkpd_nlme",
        step_id="pkpd.nlme",
        params={
            "time_column": "time",
            "conc_column": "conc",
            "subject_column": "ligand",
            "route": "iv",
            "dose": 20.0,
            "volume": 20.0,
            "error_model": "additive",
            "outer_maxiter": 120,
        },
        wiring={"dataset": {"node": "standardize", "port": "dataset"}},
    )
    nodes["pkpd_ode"] = NodeSpec(
        node_id="pkpd_ode",
        step_id="pkpd.ode",
        params={
            "route": "oral",
            "cl": 3.0,
            "volume": 20.0,
            "ka": 1.0,
            "dose": 100.0,
            "tau": 12.0,
            "n_doses": 3,
            "t_end": 48.0,
            "dt": 0.5,
        },
    )
    nodes["admet"] = NodeSpec(
        node_id="admet",
        step_id="admet.scorecard",
        params={"smiles_column": "smiles"},
        wiring={"dataset": {"node": "standardize", "port": "dataset"}},
    )
    nodes["report"] = NodeSpec(
        node_id="report",
        step_id="report.generate",
        params={"title": "Cross-workspace research pipeline report"},
        wiring={
            "docking_report": {
                "node": "docking_score", "port": "docking_report",
            },
            "md_report": {"node": "md_timeseries", "port": "md_report"},
            "pkpd_report": {"node": "pkpd_nca", "port": "pkpd_report"},
            "scenario_report": {
                "node": "pkpd_scenario", "port": "scenario_report",
            },
            "ode_report": {"node": "pkpd_ode", "port": "ode_report"},
            "nlme_report": {
                "node": "pkpd_nlme", "port": "nlme_report",
            },
            "admet_report": {"node": "admet", "port": "admet_report"},
        },
    )
    return WorkflowSpec(
        name="research-pipeline",
        description=(
            "The canonical cross-workspace chain: compound intake "
            "(import + standardization) -> docking score -> MD "
            "timeseries -> PK/PD NCA + dose scenario + real ODE "
            "simulation + real population NLME fit -> ADMET scorecard "
            "-> one PDF report, with every edge's port kind declared."
        ),
        nodes=nodes,
        metadata={
            "lineage": (
                "import -> standardize -> docking.score + "
                "md.timeseries + pkpd.nca + pkpd.scenario + "
                "pkpd.ode + pkpd.nlme + admet.scorecard -> report"
            ),
            "edge_contracts": _edge_contracts(nodes),
            "handoff_note": (
                "one records table carries every stage's columns: the "
                "generic import columns (smiles, numeric pIC50), the "
                "docking columns (ligand, best_lowest_energy, "
                "num_heavy_atoms), the MD columns (time, rmsd, rg), the "
                "PK/PD columns (conc, time and ligand as the NLME subject "
                "groups), and the dosing-scenario columns (scenario, "
                "dose, tau, n_doses); standardization drops invalid SMILES "
                "rows and preserves every other column"
            ),
            "honest_scope": (
                "this chain now runs the real PK/PD ODE solver "
                "(pkpd.ode) and the real FOCEi-lite population NLME fit "
                "(pkpd.nlme) alongside the table scorers; the docking "
                "score and MD timeseries nodes still score exported "
                "tables -- the real Vina binary run (docking.vina) and "
                "real trajectory read (md.trajectory) are separate steps "
                "that need a Vina executable or trajectory files and are "
                "not wired into this table-only chain; the ADMET scorecard "
                "uses the offline physchem/radial grid"
            ),
        },
    )


def _chem_analytics() -> WorkflowSpec:
    """Chemistry-analytics chain over the existing Phase-4 engines.

    One standardized compound table fans out to the similarity scan,
    scaffold network, SAR matched pairs, molecule MPO and the
    active-learning query; every answer lands in one PDF report.
    """
    nodes: dict[str, NodeSpec] = {}
    nodes["import"] = NodeSpec(
        node_id="import",
        step_id="dataset.import",
        params={"smiles_column": "smiles", "target_column": "pIC50"},
    )
    nodes["standardize"] = NodeSpec(
        node_id="standardize",
        step_id="chem.standardize",
        params={"smiles_column": "smiles"},
        wiring={"dataset": {"node": "import", "port": "dataset"}},
    )
    nodes["similarity"] = NodeSpec(
        node_id="similarity",
        step_id="chem.similarity",
        params={
            "smiles_column": "smiles",
            "reference_smiles": "c1ccccc1O",
            "threshold": 0.5,
            "fingerprint": "rdkit",
            "n_bits": 2048,
            "radius": 2,
        },
        wiring={"dataset": {"node": "standardize", "port": "dataset"}},
    )
    nodes["scaffold_network"] = NodeSpec(
        node_id="scaffold_network",
        step_id="chem.scaffold_network",
        params={"smiles_column": "smiles"},
        wiring={"dataset": {"node": "standardize", "port": "dataset"}},
    )
    nodes["sar"] = NodeSpec(
        node_id="sar",
        step_id="chem.sar",
        params={
            "smiles_column": "smiles",
            "activity_column": "pIC50",
            "min_shared": 0,
            "min_delta": 1.0,
            "min_pairs": 1,
        },
        wiring={"dataset": {"node": "standardize", "port": "dataset"}},
    )
    nodes["mpo"] = NodeSpec(
        node_id="mpo",
        step_id="ml.mpo",
        params={
            "smiles_column": "smiles",
            "constraints": (
                '[{"property": "pIC50", "goal": "maximize", '
                '"low": 3.0, "high": 9.0}]'
            ),
        },
        wiring={"dataset": {"node": "standardize", "port": "dataset"}},
    )
    nodes["active_learning"] = NodeSpec(
        node_id="active_learning",
        step_id="ml.active_learning",
        params={
            "smiles_column": "smiles",
            "target_column": "active_class",
            "id_column": "ligand",
            "feature_columns": "feat_a,feat_b",
            "n_query": 3,
            "strategy": "uncertainty",
            "pool_fraction": 0.4,
            "random_state": 42,
        },
        wiring={"dataset": {"node": "standardize", "port": "dataset"}},
    )
    nodes["report"] = NodeSpec(
        node_id="report",
        step_id="report.generate",
        params={"title": "Chemistry analytics workflow report"},
        wiring={
            "similarity_report": {
                "node": "similarity", "port": "similarity_report",
            },
            "scaffold_report": {
                "node": "scaffold_network", "port": "scaffold_report",
            },
            "sar_report": {"node": "sar", "port": "sar_report"},
            "mpo_report": {"node": "mpo", "port": "mpo_report"},
            "active_learning_report": {
                "node": "active_learning",
                "port": "active_learning_report",
            },
        },
    )
    return WorkflowSpec(
        name="chem-analytics",
        description=(
            "Chemistry-analytics chain: compound intake (import + "
            "standardization) -> similarity scan + scaffold network + "
            "SAR matched pairs + molecule MPO + active-learning query "
            "-> one PDF report, with every edge's port kind declared."
        ),
        nodes=nodes,
        metadata={
            "lineage": (
                "import -> standardize -> chem.similarity + "
                "chem.scaffold_network + chem.sar + ml.mpo + "
                "ml.active_learning -> report"
            ),
            "edge_contracts": _edge_contracts(nodes),
            "handoff_note": (
                "one records table carries every stage's columns: the "
                "generic import columns (smiles, numeric pIC50), a binary "
                "class-label column (active_class) and numeric feature "
                "columns (feat_a, feat_b); the similarity reference list "
                "(reference_smiles) is the caller's seed compound and the "
                "template default is the first example ligand; "
                "standardization drops invalid SMILES rows and preserves "
                "every other column"
            ),
            "honest_scope": (
                "the chain scores exported tables: no docking binary is "
                "launched, no trajectory is read, and no assay label is "
                "fabricated; the similarity scan and scaffold network need "
                "RDKit and fail their nodes verbatim when it is absent; "
                "the active-learning step is a one-shot query, not a "
                "retrain loop"
            ),
        },
    )


TEMPLATE_REGISTRY: dict[str, WorkflowSpec] = {
    "guided-qsar": _guided_qsar(),
    "minimal-regression": _minimal_regression(),
    "admet-triage": _admet_triage(),
    "docking-md": _docking_md(),
    "docking-md-pkpd": _docking_md_pkpd(),
    "pkpd-scenario": _pkpd_scenario(),
    "research-pipeline": _research_pipeline(),
    "chem-analytics": _chem_analytics(),
}


def list_templates() -> list[dict]:
    """The template index the registry route serves (each entry: the
    spec dict + the node/step counts + the honest notes)."""
    index: list[dict] = []
    for template_id, spec in TEMPLATE_REGISTRY.items():
        index.append({
            "template_id": template_id,
            "name": spec.name,
            "description": spec.description,
            "node_count": len(spec.nodes),
            "nodes": [
                {"node_id": n.node_id, "step_id": n.step_id}
                for n in spec.nodes.values()
            ],
            "metadata": spec.metadata,
            "spec": spec.to_dict(),
        })
    return index
