"""The typed step contracts of the lightweight Scientific Workflow
Engine (part13 Phase 6, §8 — the round-322 API lane).

The §8 directive's own constraint governs this module: *do not
introduce a large workflow engine automatically; first assess whether
the existing JobManager and capability registry can support a
lightweight implementation; keep the application fully local and
offline-capable.*  The assessment lives in
``docs/ARCHITECTURE_REVIEW.md`` (Prefect / Knime / JupyterLab /
marimo reviewed; the decision: the in-tree layer over JobManager +
the capability vocabulary).  This package IS that layer — pure Python,
zero new dependencies, every step bound to a REAL backend callable
that already exists in this tree (no algorithm is reimplemented
here, the JobManager's own rule).

The contract vocabulary mirrors the capability registry's discipline
(:mod:`pharmaml.studio.capability_registry`): one frozen record per
user-facing step, typed input/output ports with a closed kind
vocabulary, and an explicit audit note — so a workflow node can be
validated against its step's contract BEFORE any execution begins
(§8's "typed input/output contracts" + "dependency validation").
"""

from __future__ import annotations

from dataclasses import dataclass

__all__ = [
    "PORT_KINDS",
    "STEP_REGISTRY",
    "ParamSpec",
    "PortSpec",
    "StepSpec",
]

#: The closed port-kind vocabulary (§8's typed contracts).  Two ports
#: are compatible only when their kinds are EQUAL — the engine never
#: guesses an implicit conversion between artifact families.
PORT_KINDS: tuple[str, ...] = (
    "records",     # list[dict] — raw tabular rows (a dataset's import form)
    "dataframe",   # pandas DataFrame — the pipeline's working frame
    "split",       # the train/test quartet bundle from the split step
    "model",       # a FITTED sklearn-compatible estimator
    "metrics",     # dict[str, float] — an evaluation/summary answer
    "ad_report",   # dict — an applicability-domain verdict block
    "shap_summary",  # dict — the SHAP feature-attribution answer
    "admet_report",  # dict — the ADMET physchem/radial scorecard block
    "docking_report",  # dict — the docking score summary (LE + consensus)
    "md_report",   # dict — the MD timeseries summary + correlations
    "pkpd_report", # dict — the PK/PD NCA summary (AUC, MRT, tmax, half-life)
    "scenario_report",  # dict — the dose-scenario comparison (per-scenario Cmax/AUC/trough)
    "vina_report",  # dict — one real Vina docking run (poses + best affinity)
    "ode_report",  # dict — one real ODE simulation (Cmax/Tmax/AUC + grid series)
    "nlme_report",  # dict — one real NLME population fit (estimates + objective)
    "similarity_report",  # dict — the similarity scan pairs + counts
    "scaffold_report",  # dict — the scaffold network summary
    "sar_report",   # dict — the SAR matched pairs / cliffs / transformation deltas
    "mpo_report",   # dict — the molecule-level MPO ranking + constraints
    "active_learning_report",  # dict — the active-learning query batch + rationale
    "report",      # dict — a generated report artifact record
)


@dataclass(frozen=True)
class PortSpec:
    """One typed input or output port of a step (§8's contracts).

    ``kind`` must be one of :data:`PORT_KINDS`; ``required`` only
    applies to inputs (an optional input port may be left unwired —
    the step then runs without that artifact and must tolerate it).
    """

    name: str
    kind: str
    required: bool = True
    description: str = ""


@dataclass(frozen=True)
class ParamSpec:
    """One tunable parameter of a step — surfaced by the registry
    routes so a caller knows the dial exists without reading the
    backend's source."""

    name: str
    default: object
    description: str = ""


@dataclass(frozen=True)
class StepSpec:
    """One user-facing workflow step: the typed contract + the REAL
    backend it delegates to (the runner lives in
    :mod:`pharmaml.workflow.runners` and imports that backend lazily
    — heavy stacks stay out of module import time)."""

    step_id: str
    title: str
    description: str
    backend: str
    workspace: str
    inputs: tuple[PortSpec, ...] = ()
    outputs: tuple[PortSpec, ...] = ()
    parameters: tuple[ParamSpec, ...] = ()
    notes: str = ""


def _steps() -> dict[str, StepSpec]:
    """The step inventory (§8's example chain, one step per stage).

    Every ``backend`` names a module that EXISTS in this tree and is
    covered by its own test suite — the capability registry's rule 11
    (tests or an explicit test-gap record) holds here too: the
    engine-level lane is ``tests/test_workflow_engine.py`` + the
    route family's ``tests/api/test_workflow.py``.
    """
    registry: dict[str, StepSpec] = {}

    def add(spec: StepSpec) -> None:
        registry[spec.step_id] = spec

    add(StepSpec(
        step_id="dataset.import",
        title="Dataset Import",
        description=(
            "Build the working frame from inline records (list of "
            "dict rows, the bounded API form).  The local/offline "
            "CSV-path import is the CLI's own lane — the REST lane "
            "never reads server-side paths."
        ),
        backend="pandas.DataFrame (the toolkit's own frame layer)",
        workspace="datasets",
        inputs=(PortSpec("records", "records",
                         description="the raw tabular rows to import"),),
        outputs=(PortSpec("dataset", "dataframe",
                          description="the imported working frame"),),
        parameters=(ParamSpec("smiles_column", "smiles",
                              "the column holding the molecules"),
                    ParamSpec("target_column", "pIC50",
                              "the numeric target column (regression)")),
        notes=(
            "Honest scope: a request-borne records list, never a "
            "server-side file read; the honest local CSV lane is "
            "the pharmaml CLI."
        ),
    ))
    add(StepSpec(
        step_id="chem.standardize",
        title="Standardization",
        description=(
            "Standardize every SMILES through the backend's own "
            "per-row standardizer, carrying the per-row verdicts "
            "(valid/invalid counts) forward as an artifact."
        ),
        backend="pharmaml.chem.csv_standardize.standardize_smiles",
        workspace="datasets",
        inputs=(PortSpec("dataset", "dataframe",
                         description="the frame whose smiles column is "
                                     "standardized"),),
        outputs=(
            PortSpec("dataset", "dataframe",
                     description="the frame with standardized SMILES "
                                 "(invalid rows dropped)"),
            PortSpec("standardization", "metrics",
                     description="the per-row verdict counts"),
        ),
        parameters=(ParamSpec("smiles_column", "smiles",
                              "the column to standardize"),),
        notes=(
            "Rows that fail standardization are reported in the "
            "verdict artifact and dropped — never silently repaired."
        ),
    ))
    add(StepSpec(
        step_id="chem.descriptors",
        title="Descriptor Generation",
        description=(
            "Compute molecular descriptors over the standardized "
            "SMILES with the backend's own descriptor engine."
        ),
        backend="pharmaml.chem.descriptors.compute_descriptors",
        workspace="datasets",
        inputs=(PortSpec("dataset", "dataframe",
                         description="a frame with a SMILES column"),),
        outputs=(PortSpec("dataset", "dataframe",
                          description="the descriptor matrix (frame)"),),
        parameters=(ParamSpec("descriptor_set", "rdkit_all",
                               "rdkit_all | morgan | mordred"),
                    ParamSpec("smiles_column", "smiles",
                              "the column to featurize")),
        notes=(
            "Mordred's per-cell Missing/Error verdicts are NaN — "
            "the backend's own documented contract, untouched here."
        ),
    ))
    add(StepSpec(
        step_id="ml.split",
        title="Data Split",
        description=(
            "Split the descriptor frame into the train/test quartet "
            "with the strategy-aware splitter."
        ),
        backend="pharmaml.ml.preprocessing.make_train_test_split",
        workspace="machine-learning",
        inputs=(PortSpec("dataset", "dataframe",
                         description="the feature frame with the target "
                                     "column"),),
        outputs=(PortSpec("split", "split",
                          description="the train/test quartet bundle"),),
        parameters=(ParamSpec("target_column", "pIC50",
                               "the numeric target column"),
                    ParamSpec("test_size", 0.2,
                              "the held-out fraction"),
                    ParamSpec("random_state", 42,
                              "the reproducibility seed")),
        notes=(
            "The split runs BEFORE feature selection in the built-in "
            "template — the toolkit's own leakage rule (selection on "
            "training data only, the look.ipynb fix) — even though "
            "§8's illustrative order lists selection first."
        ),
    ))
    add(StepSpec(
        step_id="ml.feature_selection",
        title="Feature Selection",
        description=(
            "Select the union of per-method top-k columns, fitted on "
            "the TRAINING split only and applied to the test frame as "
            "a pure column subset."
        ),
        backend="pharmaml.ml.preprocessing.select_kbest_union",
        workspace="machine-learning",
        inputs=(PortSpec("split", "split",
                         description="the train/test quartet bundle"),),
        outputs=(PortSpec("split", "split",
                          description="the column-subset quartet "
                                      "bundle"),),
        parameters=(ParamSpec("k", 8,
                              "per-method top-k columns"),
                    ParamSpec("methods", ("f_regression",
                                          "mutual_info_regression"),
                              "the scoring function pair")),
        notes=(
            "The leakage-free contract is the backend's own: nothing "
            "here ever refits on the test frame."
        ),
    ))
    add(StepSpec(
        step_id="ml.train",
        title="Model Training",
        description=(
            "Instantiate a registry model and fit it on the training "
            "split."
        ),
        backend="pharmaml.ml.models.build_model",
        workspace="machine-learning",
        inputs=(PortSpec("split", "split",
                         description="the (selected) quartet bundle"),),
        outputs=(PortSpec("model", "model",
                          description="the fitted estimator"),),
        parameters=(ParamSpec("model", "random_forest",
                              "a MODEL_REGISTRY key"),
                    ParamSpec("task", "regression",
                              "classification | regression"),
                    ParamSpec("random_state", 42,
                              "the estimator's reproducibility seed")),
        notes=(
            "Unknown model names raise the backend's own typed "
            "ModelError — a partial-failure event in a workflow run, "
            "never a silent fallback."
        ),
    ))
    add(StepSpec(
        step_id="ml.evaluate",
        title="Model Evaluation",
        description=(
            "Evaluate the fitted model on the held-out split with the "
            "train-side mirror metrics."
        ),
        backend="pharmaml.ml.evaluation.evaluate_model",
        workspace="machine-learning",
        inputs=(
            PortSpec("split", "split",
                     description="the quartet bundle"),
            PortSpec("model", "model",
                     description="the fitted estimator"),
        ),
        outputs=(PortSpec("metrics", "metrics",
                          description="the held-out metric dict"),),
        parameters=(ParamSpec("task", "regression",
                              "the evaluation task"),),
        notes=(
            "TRAIN-side metrics are an overfit DIAGNOSTIC, never a "
            "quality claim — the backend's own caveat, carried "
            "verbatim."
        ),
    ))
    add(StepSpec(
        step_id="ml.applicability",
        title="Applicability Domain",
        description=(
            "The leverage/Williams applicability-domain readout over "
            "the fitted model's design matrix."
        ),
        backend="pharmaml.ml.applicability.leverage_williams",
        workspace="machine-learning",
        inputs=(
            PortSpec("split", "split",
                     description="the quartet bundle"),
            PortSpec("model", "model",
                     description="the fitted estimator"),
        ),
        outputs=(PortSpec("ad_report", "ad_report",
                          description="the Williams verdict block"),),
        parameters=(ParamSpec("residual_limit", 3.0,
                              "the standardized-residual band"),),
        notes=(
            "Regression-only geometry: the residual axis needs a "
            "numeric target — the backend's own guard, honoured here."
        ),
    ))
    add(StepSpec(
        step_id="ml.shap",
        title="SHAP",
        description=(
            "The tree-explainer SHAP summary over the fitted model's "
            "training rows."
        ),
        backend="pharmaml.ml.explain.shap_summary",
        workspace="machine-learning",
        inputs=(
            PortSpec("split", "split",
                     description="the quartet bundle"),
            PortSpec("model", "model",
                     description="the FITTED tree estimator"),
        ),
        outputs=(PortSpec("shap_summary", "shap_summary",
                          description="the per-feature mean |SHAP| "
                                      "answer"),),
        notes=(
            "The tree explainer refuses non-tree estimators with a "
            "typed error — an honest partial-failure event, never a "
            "silent kernel fallback."
        ),
    ))
    add(StepSpec(
        step_id="admet.scorecard",
        title="ADMET Scorecard",
        description=(
            "Score every molecule in the frame with the offline ADMET "
            "backend: the computed physicochemical panel, the five-axis "
            "radial summary on the vendored DrugBank quantile grid, and "
            "the low-confidence endpoint list."
        ),
        backend="pharmaml.ml.admet.summarize_molecule",
        workspace="machine-learning",
        inputs=(PortSpec("dataset", "dataframe",
                         description="a frame with a SMILES column"),),
        outputs=(PortSpec("admet_report", "admet_report",
                          description="the ADMET scorecard block with "
                                      "per-row verdicts + provenance"),),
        parameters=(ParamSpec("smiles_column", "smiles",
                              "the column holding the molecules"),),
        notes=(
            "Honest scope: the 41 TDC-trained chemprop ensembles are NOT "
            "shipped, so the radial axes use the offline physchem "
            "stand-ins (logP/QED) and are model estimates, never "
            "experimental facts; invalid SMILES rows are counted and "
            "reported, never silently dropped."
        ),
    ))
    add(StepSpec(
        step_id="chem.similarity",
        title="Similarity Scan",
        description=(
            "Scan reference SMILES against the dataset's SMILES column "
            "with the similarity backend's Tanimoto fingerprint scan: "
            "the pairs at or above the threshold, sorted by descending "
            "similarity."
        ),
        backend="pharmaml.chem.similarity.similarity_scan",
        workspace="datasets",
        inputs=(PortSpec(
            "dataset", "dataframe",
            description="the target library frame (a SMILES column)",
        ),),
        outputs=(PortSpec(
            "similarity_report", "similarity_report",
            description="the scan pairs + counts block",
        ),),
        parameters=(
            ParamSpec("smiles_column", "smiles",
                      "the target SMILES column"),
            ParamSpec("reference_smiles", "",
                      "comma-separated reference SMILES to scan for"),
            ParamSpec("threshold", 0.9,
                      "minimum Tanimoto similarity to keep"),
            ParamSpec("fingerprint", "rdkit", "rdkit | morgan"),
            ParamSpec("n_bits", 2048, "fingerprint bit length"),
            ParamSpec("radius", 2, "Morgan radius (morgan only)"),
        ),
        notes=(
            "Honest scope: the scan needs RDKit and raises the backend's "
            "typed DependencyError when it is absent (a FAILED node, "
            "never an empty result); the report carries the pair count "
            "and a bounded preview of the top pairs, not the whole matrix."
        ),
    ))
    add(StepSpec(
        step_id="chem.scaffold_network",
        title="Scaffold Network",
        description=(
            "Build the two-tier Bemis-Murcko scaffold network for the "
            "dataset's SMILES column: exact and generic scaffold nodes, "
            "the edges between them, and the input accounting."
        ),
        backend="pharmaml.ml.scaffold_network.build_scaffold_network",
        workspace="datasets",
        inputs=(PortSpec(
            "dataset", "dataframe",
            description="a frame with a SMILES column",
        ),),
        outputs=(PortSpec(
            "scaffold_report", "scaffold_report",
            description="the scaffold network summary block",
        ),),
        parameters=(
            ParamSpec("smiles_column", "smiles",
                      "the column holding the molecules"),
        ),
        notes=(
            "Honest scope: the network needs RDKit and raises the "
            "backend's typed DependencyError when it is absent (a FAILED "
            "node, never an empty network); acyclic molecules and invalid "
            "rows are counted separately and the first 12 invalid rows "
            "are reported verbatim."
        ),
    ))
    add(StepSpec(
        step_id="chem.sar",
        title="SAR Matched Pairs",
        description=(
            "Matched molecular pairs, activity cliffs and transformation "
            "deltas over the dataset's SMILES and activity columns with "
            "the SAR backend (pure-Python fragmentation, no RDKit)."
        ),
        backend=(
            "pharmaml.ml.sar.matched_pairs, activity_cliffs, mmp_deltas"
        ),
        workspace="datasets",
        inputs=(PortSpec(
            "dataset", "dataframe",
            description=(
                "a frame with a SMILES column and a numeric activity "
                "column"
            ),
        ),),
        outputs=(PortSpec(
            "sar_report", "sar_report",
            description="the pairs / cliffs / deltas summary block",
        ),),
        parameters=(
            ParamSpec("smiles_column", "smiles", "the SMILES column"),
            ParamSpec("activity_column", "pIC50",
                      "the numeric activity column"),
            ParamSpec("min_shared", 0,
                      "minimum distinct molecules sharing a context"),
            ParamSpec("min_delta", 1.0,
                      "activity-cliff activity-delta threshold"),
            ParamSpec("min_pairs", 1,
                      "minimum pairs supporting a transformation"),
        ),
        notes=(
            "Honest scope: the backend's fragmentation runs on the "
            "toolkit's own molecular graph and needs no RDKit; non-finite "
            "activity values and unparsable or empty SMILES are dropped "
            "by the backend's documented contract and the report counts "
            "those rows separately, never hiding them."
        ),
    ))
    add(StepSpec(
        step_id="ml.mpo",
        title="Molecule MPO",
        description=(
            "Rank the dataset's molecules against the declared property "
            "goals with the molecule-level multi-parameter optimisation "
            "backend (Derringer-Suich desirabilities, weighted geometric "
            "mean, optional acceptance gates)."
        ),
        backend="pharmaml.ml.mpo.score_mpo",
        workspace="machine-learning",
        inputs=(PortSpec(
            "dataset", "dataframe",
            description=(
                "a frame with a SMILES column and any property columns "
                "the constraints name"
            ),
        ),),
        outputs=(PortSpec(
            "mpo_report", "mpo_report",
            description="the MPO ranking + constraint block",
        ),),
        parameters=(
            ParamSpec("smiles_column", "smiles",
                      "the column holding the molecules"),
            ParamSpec(
                "constraints", "",
                "JSON list of property-constraint objects (property, "
                "goal, low, high, target, weight, exponent, required)",
            ),
        ),
        notes=(
            "Honest scope: a property present as a frame column is used "
            "verbatim; otherwise it is computed from SMILES through the "
            "RDKit physchem panel (computed estimates, never experimental "
            "facts).  Invalid rows are counted and listed verbatim by "
            "the backend; the report carries a bounded preview of the "
            "ranked rows."
        ),
    ))
    add(StepSpec(
        step_id="ml.active_learning",
        title="Active-Learning Query",
        description=(
            "Split the dataset into a labeled set and an unlabeled pool "
            "and rank the pool's next assay candidates with the "
            "active-learning backend under the chosen strategy."
        ),
        backend=(
            "pharmaml.ml.active_learning.ActiveLearningLoop.query"
        ),
        workspace="machine-learning",
        inputs=(PortSpec(
            "dataset", "dataframe",
            description=(
                "a frame with numeric features, the class-label column "
                "and (optionally) a SMILES column"
            ),
        ),),
        outputs=(PortSpec(
            "active_learning_report", "active_learning_report",
            description="the query batch + rationale block",
        ),),
        parameters=(
            ParamSpec("smiles_column", "smiles", "the SMILES column"),
            ParamSpec("target_column", "pIC50",
                      "the class-label column"),
            ParamSpec("id_column", "ligand",
                      "the stable sample-ID column (empty = row index)"),
            ParamSpec("feature_columns", "",
                      "comma-separated numeric feature columns (empty = "
                      "every other numeric column)"),
            ParamSpec("n_query", 5,
                      "how many pool molecules to select"),
            ParamSpec("strategy", "uncertainty",
                      "uncertainty | margin | entropy | committee | "
                      "diversity | representative"),
            ParamSpec("pool_fraction", 0.5,
                      "fraction of rows held out as the unlabeled pool"),
            ParamSpec("random_state", 42,
                      "the deterministic split seed"),
        ),
        notes=(
            "Honest scope: labels come only from the labeled rows; the "
            "pool's target column is ignored and no experimental label "
            "is fabricated.  Importing assay labels and retraining is "
            "the engine's separate interactive loop "
            "(import_experimental_labels + retrain), not run by this "
            "one-shot query step; the pool split is a deterministic "
            "seeded holdout."
        ),
    ))
    add(StepSpec(
        step_id="docking.score",
        title="Docking Score Summary",
        description=(
            "Score an inline docking-campaign summary table with the "
            "docking backends: one row per ligand (repeated ligand rows "
            "are deduplicated, conflicting repeats are reported), the "
            "ligand efficiency of every scored ligand, and — when "
            "evidence columns are named — the min-max consensus score "
            "over those columns."
        ),
        backend=(
            "pharmaml.docking.scoring.ligand_efficiency_series, "
            "consensus_rescore"
        ),
        workspace="molecular-docking",
        inputs=(PortSpec(
            "dataset", "dataframe",
            description="the docking summary rows (one row per ligand entry)",
        ),),
        outputs=(PortSpec(
            "docking_report", "docking_report",
            description="the ligand-efficiency + consensus score block",
        ),),
        parameters=(
            ParamSpec("label_column", "ligand",
                      "the ligand identifier column"),
            ParamSpec("affinity_column", "best_lowest_energy",
                      "the binding-energy column (kcal/mol, more negative "
                      "is better)"),
            ParamSpec("atoms_column", "num_heavy_atoms",
                      "the heavy-atom count column (positive whole numbers)"),
            ParamSpec("evidence_columns", "",
                      "comma-separated evidence columns for consensus "
                      "rescoring (empty = skip the consensus block)"),
        ),
        notes=(
            "Honest scope: this step scores an inline campaign summary "
            "table; it never launches a docking engine binary (the Vina "
            "docking campaign lanes own that and run as their own "
            "jobs).  Rows that fail validation are counted and the first "
            "12 are reported verbatim, never silently dropped; the "
            "consensus direction uses the scoring backend's own "
            "energy/affinity name heuristic."
        ),
    ))
    add(StepSpec(
        step_id="md.timeseries",
        title="MD Timeseries Summary",
        description=(
            "Summarize an inline per-frame MD analysis table: per-group "
            "finite statistics for every metric column and the pairwise "
            "guarded Pearson correlation matrix through the MD study "
            "backend."
        ),
        backend="pharmaml.md.study.metric_correlations",
        workspace="molecular-dynamics-analysis",
        inputs=(PortSpec(
            "dataset", "dataframe",
            description=(
                "the per-frame analysis table: a time column, an optional "
                "group column (one ligand per group), and numeric metric "
                "columns"
            ),
        ),),
        outputs=(PortSpec(
            "md_report", "md_report",
            description="the per-group stats + guarded correlation block",
        ),),
        parameters=(
            ParamSpec("time_column", "time", "the frame time column"),
            ParamSpec("group_column", "ligand",
                      "the group column (one trajectory per value); a "
                      "table without it is summarised as one group"),
            ParamSpec("metric_columns", "",
                      "comma-separated metric columns (empty = every "
                      "other numeric column, first 8)"),
        ),
        notes=(
            "Honest scope: the table is the exported per-frame analysis "
            "(for example RMSD / Rg / hbond counts); no trajectory file is "
            "read and no MDAnalysis engine runs here.  Correlations are "
            "guarded Pearson values (constant or NaN-bearing series yield "
            "null, never zero) and fewer than two metric columns yields no "
            "correlation block; at most 8 groups are analysed per run."
        ),
    ))
    add(StepSpec(
        step_id="pkpd.nca",
        title="PK/PD NCA Summary",
        description=(
            "Summarize an inline concentration-time table with the PK/PD "
            "backend's non-compartmental analysis: per-group AUC, MRT, "
            "Cmax, Tmax and terminal half-life."
        ),
        backend="pharmaml.pharma.pk.nca_summary",
        workspace="pkpd",
        inputs=(PortSpec(
            "dataset", "dataframe",
            description=(
                "the concentration-time table: a time column, a "
                "concentration column, and an optional group column"
            ),
        ),),
        outputs=(PortSpec(
            "pkpd_report", "pkpd_report",
            description="the per-group NCA summary block",
        ),),
        parameters=(
            ParamSpec("time_column", "time",
                      "the frame time column"),
            ParamSpec("conc_column", "conc",
                      "the concentration column"),
            ParamSpec("group_column", "",
                      "the group column (one profile per value); empty "
                      "summarises the whole table as one profile"),
        ),
        notes=(
            "Honest scope: the table is the exported concentration-time "
            "data (one row per sample); no ODE or NLME engine runs "
            "here.  NCA uses the backend's own trapezoidal AUC and "
            "terminal-phase rule; groups with fewer than two finite "
            "samples are reported, never silently dropped."
        ),
    ))
    add(StepSpec(
        step_id="pkpd.scenario",
        title="PK/PD Dose-Scenario Simulation",
        description=(
            "Compare several dosing scenarios with the PK/PD backend's "
            "one-compartment oral (Bateman) model and superposition: "
            "per-scenario Cmax, Tmax, AUC and trough."
        ),
        backend="pharmaml.pkpd.compartments.scenario_summary",
        workspace="pkpd",
        inputs=(PortSpec(
            "dataset", "dataframe",
            description=(
                "one row per scenario: scenario name, dose, dosing "
                "interval (tau) and number of doses"
            ),
        ),),
        outputs=(PortSpec(
            "scenario_report", "scenario_report",
            description="the per-scenario comparison block",
        ),),
        parameters=(
            ParamSpec("scenario_column", "scenario",
                      "the scenario-name column (empty = auto names)"),
            ParamSpec("dose_column", "dose",
                      "the per-dose amount column"),
            ParamSpec("tau_column", "tau",
                      "the dosing-interval (hours) column"),
            ParamSpec("n_doses_column", "n_doses",
                      "the number-of-doses column"),
            ParamSpec("ka", 1.0,
                      "absorption rate constant (1/h)"),
            ParamSpec("ke", 0.1,
                      "elimination rate constant (1/h)"),
            ParamSpec("volume", 1.0,
                      "volume of distribution (L)"),
            ParamSpec("t_end", 48.0,
                      "simulation horizon (hours)"),
            ParamSpec("dt", 0.5,
                      "output time step (hours)"),
        ),
        notes=(
            "Honest scope: the comparison uses the backend's own "
            "one-compartment oral (Bateman) model with superposition; "
            "no ODE solver or NLME engine runs here.  Scenarios with "
            "non-positive tau or n_doses < 1 are reported, never "
            "silently dropped."
        ),
    ))
    add(StepSpec(
        step_id="docking.vina",
        title="Vina Docking Run",
        description=(
            "Run one real AutoDock Vina docking on a receptor PDBQT and a "
            "ligand PDBQT with an explicit search box, then parse the "
            "output PDBQT's own affinity table into a ranked pose list."
        ),
        backend=(
            "pharmaml.docking.workflow.run_vina, "
            "pharmaml.docking.parsing.parse_vina_output"
        ),
        workspace="molecular-docking",
        inputs=(),
        outputs=(PortSpec(
            "vina_report", "vina_report",
            description="the run's pose table, best affinity and output path",
        ),),
        parameters=(
            ParamSpec("receptor", "", "the receptor PDBQT file path"),
            ParamSpec("ligand", "", "the ligand PDBQT file path"),
            ParamSpec("out_path", "",
                      "the output PDBQT path (empty = a fresh file in the "
                      "workflow temp folder)"),
            ParamSpec("center_x", 0.0, "search box centre x (angstrom)"),
            ParamSpec("center_y", 0.0, "search box centre y (angstrom)"),
            ParamSpec("center_z", 0.0, "search box centre z (angstrom)"),
            ParamSpec("size_x", 20.0, "search box edge x (angstrom)"),
            ParamSpec("size_y", 20.0, "search box edge y (angstrom)"),
            ParamSpec("size_z", 20.0, "search box edge z (angstrom)"),
            ParamSpec("exhaustiveness", 8, "Vina search depth"),
            ParamSpec("num_modes", 9, "maximum number of poses written"),
            ParamSpec("seed", 42, "Vina random seed"),
            ParamSpec("timeout_s", 3600.0, "subprocess timeout (seconds)"),
            ParamSpec("vina_bin", "vina",
                      "the Vina executable name or explicit path"),
            ParamSpec("engine_dir", "",
                      "optional folder holding the Vina executable"),
        ),
        notes=(
            "Honest scope: this step launches the real Vina executable "
            "resolved by the docking backend (explicit path, engine_dir, "
            "PATH, or a verified bundled binary) and parses Vina's own "
            "output PDBQT.  When no executable resolves, the backend's "
            "typed DockingError fails the node verbatim -- no pose is "
            "invented.  Affinities are Vina's predicted estimates in "
            "kcal/mol, never experimental facts, and no pose validity or "
            "docking accuracy is claimed."
        ),
    ))
    add(StepSpec(
        step_id="md.trajectory",
        title="MD Trajectory File Analysis",
        description=(
            "Read a real trajectory file pair (topology + optional "
            "trajectory; a multi-model PDB carries its own frames) through "
            "the MD file readers and compute per-frame RMSD to the first "
            "frame and radius of gyration."
        ),
        backend=(
            "pharmaml.md.readers.load_trajectory, "
            "pharmaml.md.metrics.rmsd_trajectory, "
            "pharmaml.md.metrics.radius_of_gyration_trajectory"
        ),
        workspace="molecular-dynamics-analysis",
        inputs=(),
        outputs=(PortSpec(
            "md_report", "md_report",
            description="the per-frame RMSD/Rg stats + guarded correlations",
        ),),
        parameters=(
            ParamSpec("topology_path", "",
                      "the topology file path (.pdb/.gro/.psf/.tpr)"),
            ParamSpec("trajectory_path", "",
                      "optional trajectory file path (.xtc/.dcd/.trr/.pdb); "
                      "empty reads the topology file's own frames"),
            ParamSpec("max_frames", 1000,
                      "the frame-count parse bound (the backend cap)"),
        ),
        notes=(
            "Honest scope: the files are read by the MD readers over the "
            "optional MDAnalysis wheel; when the wheel is absent the "
            "backend's typed DependencyError fails the node verbatim.  "
            "RMSD is computed against the first frame after optimal "
            "superposition and Rg is unweighted (the backend's geometric "
            "form); the backend's frame/atom parse bounds apply."
        ),
    ))
    add(StepSpec(
        step_id="pkpd.ode",
        title="PK/PD ODE Simulation",
        description=(
            "Integrate a one-compartment PK model with real dosing events "
            "through the PK/PD ODE solver (IV bolus or first-order oral "
            "absorption) and report Cmax, Tmax, trapezoidal AUC and trough."
        ),
        backend="pharmaml.pkpd.ode.solve_ode",
        workspace="pkpd",
        inputs=(),
        outputs=(PortSpec(
            "ode_report", "ode_report",
            description="the simulated regimen's exposure summary + grid",
        ),),
        parameters=(
            ParamSpec("route", "iv", "dosing route: 'iv' or 'oral'"),
            ParamSpec("cl", 3.0, "clearance (volume/hour)"),
            ParamSpec("volume", 20.0, "volume of distribution"),
            ParamSpec("ka", 1.0,
                      "first-order absorption rate (1/hour, oral only)"),
            ParamSpec("dose", 100.0, "dose amount per administration"),
            ParamSpec("tau", 12.0, "dosing interval (hours)"),
            ParamSpec("n_doses", 3, "number of doses (>= 1)"),
            ParamSpec("t_end", 48.0, "simulation horizon (hours)"),
            ParamSpec("dt", 0.5, "output grid step (hours)"),
        ),
        notes=(
            "Honest scope: the solver is the PK/PD backend's own RK45/RK4 "
            "integrator with the dosing events it supports; the model is "
            "linear one-compartment (no nonlinear elimination, no "
            "covariates).  Exposure numbers are model outputs, never "
            "measured patient data; a dosing event after t_end, a "
            "non-positive parameter or a grid above 2000 points fails the "
            "node verbatim."
        ),
    ))
    add(StepSpec(
        step_id="pkpd.nlme",
        title="PK/PD Population NLME Fit",
        description=(
            "Fit a one-compartment population model to a concentration-time "
            "table (one group per subject) with the PK/PD NLME engine and "
            "report the fixed-effect estimates, objective and "
            "information criteria."
        ),
        backend="pharmaml.pkpd.population.fit_nlme",
        workspace="pkpd",
        inputs=(PortSpec(
            "dataset", "dataframe",
            description=(
                "the concentration-time table: a time column, a "
                "concentration column and a subject column"
            ),
        ),),
        outputs=(PortSpec(
            "nlme_report", "nlme_report",
            description="the population fit summary block",
        ),),
        parameters=(
            ParamSpec("time_column", "time", "the sample time column"),
            ParamSpec("conc_column", "conc",
                      "the concentration column"),
            ParamSpec("subject_column", "ligand",
                      "the subject (group) column"),
            ParamSpec("route", "iv", "model route: 'iv' or 'oral'"),
            ParamSpec("dose", 20.0, "dose amount per administration"),
            ParamSpec("volume", 20.0, "volume of distribution"),
            ParamSpec("dose_column", "",
                      "optional per-subject dose column (constant within "
                      "a subject; exact dose normalization for the linear "
                      "models)"),
            ParamSpec("weight_column", "",
                      "optional per-subject weight column (iv route only; "
                      "allometric volume ~ weight, clearance ~ weight**0.75)"),
            ParamSpec("reference_weight_kg", 70.0,
                      "the reference body weight (kg) for the weight "
                      "covariate"),
            ParamSpec("error_model", "additive",
                      "'additive', 'proportional' or 'combined'"),
            ParamSpec("theta0", "",
                      "comma-separated initial fixed effects on the log "
                      "scale (empty = route default)"),
            ParamSpec("omega0", "",
                      "comma-separated initial IIV variances (empty = "
                      "route default)"),
            ParamSpec("sigma0", "",
                      "comma-separated initial residual-error parameters "
                      "(empty = error-model default)"),
            ParamSpec("outer_maxiter", 200,
                      "Nelder-Mead iteration cap"),
        ),
        notes=(
            "Honest scope: the fit is the PK/PD backend's own FOCEi-lite "
            "engine (diagonal IIV only, finite-difference eta gradients, "
            "no censoring) over the rows present in the table.  Rows with "
            "non-finite time or concentration are dropped per subject and "
            "counted; a subject needs at least two finite samples.  "
            "Estimates are model estimates over the supplied data, never "
            "experimental facts, and no trial design or dosing advice is "
            "implied.  An optional per-subject dose column is an exact "
            "dose normalization for the linear models; an optional weight "
            "column (iv route only) applies allometric scaling (volume ~ "
            "weight, clearance ~ weight**0.75)."
        ),
    ))
    add(StepSpec(
        step_id="report.generate",
        title="Report Generation",
        description=(
            "Assemble the run's answers into a multi-page PDF report."
        ),
        backend="pharmaml.viz.report.save_pdf_report",
        workspace="visualization",
        inputs=(
            PortSpec("metrics", "metrics",
                     description="the evaluation metric dict",
                     required=False),
            PortSpec("ad_report", "ad_report",
                     description="the applicability-domain block",
                     required=False),
            PortSpec("shap_summary", "shap_summary",
                     description="the SHAP answer", required=False),
            PortSpec("admet_report", "admet_report",
                     description="the ADMET scorecard block", required=False),
            PortSpec("docking_report", "docking_report",
                     description="the docking score summary block",
                     required=False),
            PortSpec("md_report", "md_report",
                     description="the MD timeseries summary block",
                     required=False),
            PortSpec("pkpd_report", "pkpd_report",
                     description="the PK/PD NCA summary block",
                     required=False),
            PortSpec("scenario_report", "scenario_report",
                     description="the dose-scenario comparison block",
                     required=False),
            PortSpec("vina_report", "vina_report",
                     description="the Vina docking run block",
                     required=False),
            PortSpec("ode_report", "ode_report",
                     description="the PK/PD ODE simulation block",
                     required=False),
            PortSpec("nlme_report", "nlme_report",
                     description="the PK/PD population NLME fit block",
                     required=False),
            PortSpec("similarity_report", "similarity_report",
                     description="the similarity scan block",
                     required=False),
            PortSpec("scaffold_report", "scaffold_report",
                     description="the scaffold network block",
                     required=False),
            PortSpec("sar_report", "sar_report",
                     description="the SAR matched-pairs block",
                     required=False),
            PortSpec("mpo_report", "mpo_report",
                     description="the molecule MPO block",
                     required=False),
            PortSpec("active_learning_report", "active_learning_report",
                     description="the active-learning query block",
                     required=False),
        ),
        outputs=(PortSpec("report", "report",
                          description="the report artifact record"),),
        parameters=(ParamSpec("title", "PharmaML workflow report",
                              "the report's title page"),),
        notes=(
            "The artifact records the generated file's path + "
            "sha-256 — the bytes stay on the local disk (offline "
            "guarantee), the digest rides the lineage."
        ),
    ))
    return registry


#: The single step registry (frozen specs, keyed by step_id).
STEP_REGISTRY: dict[str, StepSpec] = _steps()
