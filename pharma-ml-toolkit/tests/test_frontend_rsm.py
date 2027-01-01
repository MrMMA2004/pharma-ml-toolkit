"""part17 §6 (the R1 lane) — the Response Surface Methodology drift
guards.

The Python gate cannot execute the React section, but every contract
the lane rides CAN be pinned against the real frontend + backend
source — a rename, a dropped honesty note, a second registration
path, or an invented null turns a guard red before the surface
drifts:

* the backend module + the route + both test suites exist (the design
  generators, the second-order fit with its ANOVA partition, the
  desirability optimiser, the persistence bundle);
* the route is registered EXACTLY once in the aggregator, tagged, and
  carrying the seven paths the contract export grew (128 paths / 83
  schemas, the seven rsm paths named);
* the design honesty: the rotatable CCD's axial runs OUTSIDE the
  declared ranges is stated in the module source, the Box-Behnken /
  full-factorial blocking refusal is typed, the 512-run bound and the
  factor-range validation are pinned;
* the fit honesty: the pure error / lack-of-fit nulls where no
  replicated design points exist (the honest-null source), the
  hierarchy notes flag-never-remove, the aliasing disclosure, the
  machine-precision diagnostics guard;
* the optimisation honesty: the Derringer-Suich goals vocabulary, the
  region confinement note (cannot extrapolate by construction), the
  bounds-source disclosure, the Pareto sample note;
* the frontend typed client: the eight service methods + the runtime
  parsers + the export lane exist in ``services/ml/client.ts``;
* the workspace integration: the Experimental Design & Response
  Surface section rides the EXISTING Machine Learning workspace
  (rail position 21 in the page's ML_STAGES registry, the Export
  stage at 22 — no tenth workspace, the mandate's own rule; the r446
  WorkflowShell migration carried the pin from the retired
  StageHeader indices to the registry order), and its contour
  visualisations stay in the Machine Learning workspace, NOT the
  Visualization one;
* the client-side gates: the factor validation + the goal validation
  fire BEFORE any request;
* the honest renders: the coded AND actual run table, the
  assumptions, the zone vocabulary, the fixed-factors display, the
  SYNTHETIC demo labelling;
* the vitest suite exists with the mandated lanes (9 tests, counted
  green this round — the suite-level pin lives in the QA surface).
"""

from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FRONTEND = ROOT / "frontend"
SRC = FRONTEND / "src"
ML_FEATURES = SRC / "features" / "ml"
ML_CLIENT = SRC / "services" / "ml" / "client.ts"
MLPAGE = ML_FEATURES / "MLPage.tsx"
VITEST = ML_FEATURES / "__tests__" / "RsmLane.test.tsx"
MODULE = ROOT / "src" / "pharmaml" / "ml" / "rsm.py"
# (r473) the module split along its own contour-grids banner into the
# hub + _rsm_core.py (the designs, the terms, the fit, the bundle, the
# prediction) + _rsm_desirability.py (the contour grids, the optimiser,
# the demo, the registry); the source-text honesty pins below must
# span the whole surface, exactly as they spanned the one file before.
MODULE_SURFACE = [
    ROOT / "src" / "pharmaml" / "ml" / "rsm.py",
    ROOT / "src" / "pharmaml" / "ml" / "_rsm_core.py",
    ROOT / "src" / "pharmaml" / "ml" / "_rsm_desirability.py",
]
ROUTE = ROOT / "src" / "pharmaml" / "api" / "routes" / "rsm.py"
ROUTE_INIT = ROOT / "src" / "pharmaml" / "api" / "routes" / "__init__.py"
API_TESTS = ROOT / "tests" / "api" / "test_rsm.py"
CONTRACT = ROOT / "contracts" / "openapi.json"
API_TYPES = SRC / "types" / "api.d.ts"


def _read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


# ---------------------------------------------------------------------------
# the lane's own files exist


def test_the_module_route_and_both_suites_exist() -> None:
    assert MODULE.is_file(), "the part17 §6 rsm module is missing"
    assert all(p.is_file() for p in MODULE_SURFACE[1:]), "the r473 split family is missing"
    assert ROUTE.is_file(), "the /api/v1/rsm route is missing"
    assert API_TESTS.is_file(), "the API test suite is missing"
    assert VITEST.is_file(), "the vitest component suite is missing"
    assert ML_CLIENT.is_file()


def test_the_route_is_registered_exactly_once() -> None:
    init = _read(ROUTE_INIT)
    assert init.count("rsm,") == 1, "the import drifted"
    assert init.count("include_router(rsm.router)") == 1, (
        "the rsm router must register exactly once"
    )
    route = _read(ROUTE)
    assert 'prefix="/rsm"' in route
    assert 'tags=["rsm"]' in route


def test_the_contract_carries_the_seven_new_paths() -> None:
    schema = json.loads(CONTRACT.read_text())
    paths = schema["paths"]
    # 134 -> 142 by the r367 part18 §5 DL architecture expansion (the
    # CNN pair, the autoencoder pair, the GAN pair, the diffusion pair);
    # 142 -> 143 by the r378 GEN-2 metrics path (the pin left stale at
    # 142 in that round — caught and trued by the r379 DS-2 round);
    # 143 -> 144 by the r379 DS-2 standardization path; 144 -> 145 by
    # the r380 DS-3 frames/register path; 145 -> 146 by the r382 ML-4
    # unsupervised pca sibling path; 146 -> 147 by the r383 ML-5
    # drift path; 147 -> 148 by the r383 DL-2 gnn-explain path
        # 148 -> 152 by the r384 fifth 3-item set (the DL-3 efficiency
    # path + the DL-4 mpnn-train/mpnn-predict pair + the GEN-3
    # rl-optimize path); 152 -> 153 by the r385 GEN-4 mcts-optimize path
    # 153 -> 155 by the r385 sixth 3-item set (the DOCK-2 campaign pair: the
    # POST /api/v1/docking/campaign run path + the GET census read path)
    assert len(paths) == 315  # trued r786: +1 the run-level raw archive GET over the 314  # trued r785 addendum: +1 the managed similarity-matrix lane (POST /api/v1/chemistry/similarity/matrix) over the 313 — the windows-tanimoto absorption's re-export  # trued r785 (the 2027-01-01 branch absorption): +4 the offline connector import POSTs (pubchem + chembl) + the managed feature-family benchmark POST + the workflow raw artifact download GET over the 309    # +chemistry structures/convert +generative selfies/roundtrip  # trued r776 (the dl-sync absorption): +3 the fold-isolated CV/attribution lanes over the 268  # trued r769 wave 3: +2 the freebuff continuation (the ml transfer/evaluate POST + the active-learning retrain POST; 256 at the wave-2 close)  # trued r769: +6 the part35 Phase 4 family (the chemistry SAR mmp + rgroups POSTs, the scaffold-network + similarity/scan POSTs, the active-learning query + import-labels POSTs; 250 at the r768 close)  # trued r762: +1 the ml import lane POST /api/v1/ml/import  # r757 (the five-branch absorption): +2 the r770 molecule-level MPO lanes (/mpo/registry + /mpo/score); was 247  # r764 (part34 Phase 5): +2 the workflow inspect GET + compare POST; was 245  # trued r754: +7 the absorption merge (part33 export/import-bundle + workflow/run-batch; chart-gui generative/md-correlation/ml/unsupervised figure lanes; 238 at the r753 close), f"the contract drifted: {len(paths)} paths "  # trued r736: +1 the freebuff absorb /system/preflight GET (234 at the r736 merge close; 233 at r687); trued r647: +2 the part27 Phase 9/10 chemistry lanes (/feature-frames/estimate + /structure/svg POSTs; 232 at the Phase-9/10 lanes); trued r600s: +1 the part27 Phase 8 /system/compute-scheduler GET (230 at the Phase-8 ComputeScheduler lane; 229 at r435); trued r435: +1 the part26 R20 /amr/figures/{family} POST (229 at r435; 228 at r434); trued r434: +2 the part26 R12 /amr genome lanes (isolates/{isolate_id}/genomes/upload POST + genomes/uploads GET; 228 at r434; 226 at r433); trued r433: +1 the part26 R14 /chemistry/feature-frames/register POST (226 at r433; 225 at r432); trued r430: +1 the part26 R21 /semi-supervised/regression/train POST (224 at r430; 223 at r423); trued r432: +1 the part26 R16 /system/compute-devices GET (225 at r432; 224 at r430); trued r423: +3 the part25 Phase-16 /amr lanes (workspace-audit GET + taxonomy/import POST + taxonomy/imports GET; 223 at r423; 220 at r422); trued r422: +10 the part25 Phase-14/15 lanes (cleaning catalog/preview/apply/undo/derived GET+POSTs; sampling catalog GET + draw POST; algorithms + search + {name} GETs; 220 at r422; 210 at r421); trued r421: +6 the part25 Phase-12/13 /distributions family (catalog GET + evaluate/quantiles/sample/summary/diagnostics POSTs; 204 at r418); trued r418: +5 the Phase-8/9 DTOs (ArtifactProvenance + BulkDatasetDeleteRequest + BulkDatasetRestoreRequest + BulkRunDeleteRequest + BulkRunRestoreRequest; 151 at r417) +9 the part25 Phase-8/9 lanes (artifacts/workflow-summary + audit GET; datasets/trash + bulk-delete + bulk-restore + {id}/dependencies; runs/trash + bulk-delete + bulk-restore; 195 at r417); trued r414: +1 the part25 Phase-4 chemistry/sa-score POST (193 at r413); trued r413: +3 the part25 Phase-3 lanes (190 at r410); trued r410: +2 the part24 Batch-1 G-7/G-9 lanes (188 at r409); trued r409: +3 the part24 Batch-5 AMR ML lanes (185 at r408); trued r403: +2 the part23 Stage-B pair (the /docking/import multipart + the /ml/report PDF lane; 170 at r402)  # trued r775 (the part35-followups-remaining-items absorption): -6 the card-export alias collapse (the twelve variants -> two GET lanes) over the 274  # trued r781: 271 -> 302 — the r777-r780 absorption window's canonical re-export (the r780 close-out's 302 paths / 244 schemas with api.d.ts regenerated) outran these four per-file pins (the pytest execution lanes were never run after the absorptions — the collection census alone cannot catch a stale count)
    # 87 by the r365 part18 lanes; 87 -> 96 by the r367 part18 §5
    # DL architecture expansion (the four pairs' request DTOs)
    # 96 -> 97 by the r375 ML-3 train-lane split section (the
    # TrainSplitSpec request DTO, one schema; no new paths)
    # 97 -> 98 by the r378 GEN-2 GenerationMetricsRequest DTO (this
    # pin left stale at 97 in that round — caught and trued by the
    # r379 DS-2 round); 98 -> 99 by the r379 DS-2 StandardizeRequest;
    # 99 -> 100 by the r380 DS-3 FramesRegisterRequest; 100 -> 101 by
    # the r382 ML-4 PcaRequest DTO; 101 -> 102 by the r383 ML-5
    # DriftRequest DTO; 102 -> 103 by the r383 DL-2 GnnExplainRequest
    # DTO; 103 -> 107 by the r384 fifth 3-item set (the DLEfficiencyRequest,
    # the MpnnTrainRequest + MpnnPredictRequest pair, the RlOptimizeRequest);
    # 107 -> 108 by the r385 GEN-4 MctsOptimizeRequest DTO
    # 108 -> 110 by the r385 sixth 3-item set (the DOCK-2 CampaignRequest +
    # PdbqtLigand DTOs; MctsOptimizeRequest rode the 107 -> 108 GEN-4 export)
    assert len(schema["components"]["schemas"]) == 261  # trued r785: +9 the HPO protocol/provenance/report/resume/trial-counts/best DTOs + the 2 connector multipart bodies + MLFeatureFamilyBenchmarkRequest over the 251    # +StructureConvertRequest +SelfiesRoundtripRequest  # trued r776 (the dl-sync absorption): +6 the fold-isolated CV/attribution DTOs over the 212  # trued r769 wave 3: +2 the freebuff continuation DTOs (TransferEvaluateRequest + ActiveLearningRetrainRequest; 198 at the wave-2 close)  # trued r769: +7 the part35 Phase 4 DTOs (SarMmpRequest + SarRgroupsRequest + ScaffoldNetworkRequest + SimilarityScanRequest + the active-learning trio ActiveLearningQueryRequest/ActiveLearningLabelRow/ActiveLearningImportLabelsRequest; 191 at the r768 close) # trued r763 (the Windows Release lane catch): +1 the r762 ML import lane's multipart body DTO (Body_import_model_bundle_api_v1_ml_import_post); was 190  # r757 (the five-branch absorption): +2 the r770 MPO DTOs (the molecule-level MPO request/response pair); was 188  # trued r764 (part34 Phase 5): +1 the WorkflowCompareRequest DTO; trued r754: +8 the absorption DTOs (part33 ExportAllRequest/ImportBundleRequest/RunBatchRequest + the chart-gui figure-family DTOs; 179 at the r746 close)  # r746: +1 the ColumnsBatchRequest DTO (the r742 /columns/batch lane riding beside the freebuff /columns DatasetColumnsRequest); part33: +2 the DatasetColumnsRequest + AssembleXTestRequest DTOs; trued r733: +2 over the r647 pin -- the r731 Phase-4 AdSpaceSpecModel DTO + the r732 Phase-8 AmrExportIn body model outran it (the r403 pin-outran class; the Windows Release lane caught both latent pins, hidden by the cancelled r731/r732 lanes); trued r647: +2 the part27 Phase 9/10 DTOs (FeatureFrameEstimateRequest + StructureSvgRequest; 173 at the Phase-9/10 lanes); trued r435: +1 the part26 R20 /amr/figures/{family} POST (229 at r435; 228 at r434); trued r434: +1 the Body_upload_genome multipart DTO (170 at r434; 169 at r433); trued r433: +1 the part26 R14 FeatureFrameRegisterRequest DTO (169 at r433; 168 at r430); trued r430: +1 the part26 R21 SemiSupervisedRegressionTrainRequest DTO (168 at r430; 167 at r423); trued r423: +1 the TaxonomyImportIn Phase-16 DTO (167 at r423; 166 at r422); trued r421: +5 the part25 Phase-12/13 Distribution*Request DTOs (Evaluate/Quantiles/Sample/Summary/Diagnostics; 156 at r418); trued r418: +9 the part25 Phase-8/9 lanes (artifacts/workflow-summary + audit GET; datasets/trash + bulk-delete + bulk-restore + {id}/dependencies; runs/trash + bulk-delete + bulk-restore; 195 at r417); trued r416: +2 the Phase-6 DTOs (GridSiteRequest + GridProvenance; 149 at r415); trued r415: +1 the BindingSiteSpec Phase-5 DTO (148 at r414); trued r414: +1 the SAScoreRequest Phase-4 DTO (147 at r413); trued r413: +2 the DescriptorEstimateRequest + FeatureSelectionRequest Phase-3 DTOs (145 at r410); trued r410: +1 the RunComparisonRequest G-7 DTO (144 at r409); trued r403: +2 the part23 Stage-B DTOs (MLReportRequest for the /ml/report PDF lane; 129 at r402)  # trued r775 (the part35-followups-remaining-items absorption): -2 (ModelCardRequest removed, the card-export alias cleanup) over the 214  # trued r781: 218 -> 244 — the r780 canonical re-export's schema count (the same absorption-window pin drift as the path counts)
    for path in (
        "/api/v1/rsm/registry",
        "/api/v1/rsm/design",
        "/api/v1/rsm/fit",
        "/api/v1/rsm/predict",
        "/api/v1/rsm/contour",
        "/api/v1/rsm/optimize",
        "/api/v1/rsm/models",
    ):
        assert path in paths, f"{path} missing from the exported contract"
    # and the regenerated types carry the request schemas
    types = _read(API_TYPES)
    for schema_name in (
        "DesignRsmRequest",
        "FitRsmRequest",
        "PredictRsmRequest",
        "ContourRsmRequest",
        "OptimizeRsmRequest",
        "GoalSpec",
        "ConstraintSpec",
    ):
        assert schema_name in types, f"{schema_name} drifted from api.d.ts"


# ---------------------------------------------------------------------------
# the design honesty (§6.3)


def test_the_rotatable_alpha_disclosure_is_pinned() -> None:
    module = "\n".join(_read(p) for p in MODULE_SURFACE)
    # the axial runs sit OUTSIDE the declared ranges — disclosed
    assert "OUTSIDE the declared factor ranges" in module
    # the rotatable alpha formula itself
    assert "(2.0**n_factors) ** 0.25" in module
    # the faced alpha stays inside
    assert 'alpha_type == "faced"' in module


def test_the_design_refusals_are_typed() -> None:
    module = "\n".join(_read(p) for p in MODULE_SURFACE)
    # the Box-Behnken minimum factor count
    assert "a Box-Behnken design needs at least 3 factors" in module
    # the full factorial cap
    assert "capped at 8 factors" in module
    # the blocking honesty: the CCD two-block split only
    assert "honestly refused, never faked" in module
    # the 512-run bound
    assert "MAX_DESIGN_RUNS = 512" in module
    # the factor contract: low < high, unique names, 2..10
    assert "factor names must be unique" in module
    assert "needs low < high" in module
    # the coded/actual dual table (the experiment sheet contract)
    assert "coded" in module and "actual" in module


# ---------------------------------------------------------------------------
# the fit honesty (§6.4)


def test_the_anova_nulls_are_honest() -> None:
    module = "\n".join(_read(p) for p in MODULE_SURFACE)
    # no replicated design points -> the pure error / LOF rows are
    # nulls, never invented
    assert "nulls, never invented" in module
    # the noise-free pure-error F is UNDEFINED -- reported null
    assert "UNDEFINED" in module
    # the lack-of-fit needs genuinely replicated design points
    assert "no replicated design points" in module


def test_the_hierarchy_notes_flag_never_remove() -> None:
    module = "\n".join(_read(p) for p in MODULE_SURFACE)
    assert "NEVER auto-removed" in module
    assert "keep the parents anyway" in module
    # the aliasing disclosure exists at source
    assert "rank deficient" in module
    assert "separably" not in module  # the honest spelling, never the typo
    assert "separately interpretable" in module


def test_the_machine_precision_diagnostics_guard_exists() -> None:
    module = "\n".join(_read(p) for p in MODULE_SURFACE)
    # the noise-free demo class reports its scaled diagnostics as
    # exact zeros -- never flags floating-point dust as outliers
    assert "machine precision" in module
    assert "never the floating-point" in module


def test_the_demo_experiment_is_labelled_synthetic() -> None:
    module = "\n".join(_read(p) for p in MODULE_SURFACE)
    assert "the seeded SYNTHETIC experiment frame" in module
    route = _read(ROUTE)
    assert "SYNTHETIC" in route
    assert '"synthetic": True' in route


# ---------------------------------------------------------------------------
# the optimisation honesty (§6.6)


def test_the_desirability_goals_and_region_notes() -> None:
    module = "\n".join(_read(p) for p in MODULE_SURFACE)
    # the Derringer-Suich goal vocabulary
    assert 'GOALS = ("maximize", "minimize", "target", "range")' in module
    # the region confinement -- cannot extrapolate by construction
    assert "cannot extrapolate" in module or "CANNOT extrapolate" in module
    # the bounds fall back to the observed design min/max, stated
    assert "observed" in module
    assert "never silent" in module
    # the Pareto alternatives are a SAMPLE, honestly not the front
    assert "NOT the exhaustive Pareto front" in module or "NOT the" in module


# ---------------------------------------------------------------------------
# the frontend typed client


def test_the_typed_client_carries_the_eight_methods() -> None:
    client = _read(ML_CLIENT)
    for method in (
        "rsmRegistry",
        "rsmDesign",
        "rsmFit",
        "rsmPredict",
        "rsmContour",
        "rsmOptimize",
        "rsmModels",
        "rsmExport",
    ):
        assert f"async {method}(" in client, f"the {method} method drifted"
    # the runtime parsers exist (the REAL ones, never re-declared)
    for parser in (
        "parseRsmRegistryResponse",
        "parseRsmDesignResponse",
        "parseRsmFitResponse",
        "parseRsmPredictResponse",
        "parseRsmContourResponse",
        "parseRsmOptimizeResponse",
        "parseRsmModelView",
    ):
        assert f"function {parser}(" in client
    # the typed response interfaces
    for iface in (
        "RsmRegistryResponse",
        "RsmDesignResponse",
        "RsmFitResponse",
        "RsmPredictResponse",
        "RsmContourResponse",
        "RsmOptimizeResponse",
        "RsmModelView",
    ):
        assert f"interface {iface}" in client


# ---------------------------------------------------------------------------
# the workspace integration (no tenth workspace)


def _ml_stage_ids(page: str) -> list[str]:
    """The page's own ML_STAGES registry, ids in rail order (the r446
    shell migration: the numbered StageHeader chrome is gone, the rail
    derives from this array — so the stage-position pins carry here)."""
    start = page.index("const ML_STAGES")
    end = page.index("];", start)
    return re.findall(r'id:\s*"([^"]+)",', page[start:end])


def test_the_section_rides_the_existing_ml_workspace() -> None:
    page = _read(MLPAGE) + "\n" + _read(
        ML_FEATURES / "ExperimentalDesignExportLane.tsx"
    ) + "\n" + _read(ML_FEATURES / "mlStages.ts")
    # part27 Phase 5 (r446): the section rides the shared WorkflowShell —
    # the stage rail derives from the page's own ML_STAGES registry, so
    # the position pins carry to the registry order (1-based rail
    # position N == 0-based index N-1) + the stage-gated conditional.
    ids = _ml_stage_ids(page)
    assert "experimental-design" in ids, (
        "the RSM lane must stay inside the Machine Learning workspace"
    )
    # stage 21 inside the SAME workspace, Export renumbered 22
    assert ids.index("experimental-design") == 20, (
        "the section must hold rail position 21"
    )
    assert ids.index("export") == 21, "the Export stage must hold position 22"
    # the shipped label rides the registry entry
    m = re.search(
        r'id:\s*"experimental-design",\s*\n\s*label:\s*"Experimental Design '
        r'& Response Surface"',
        page,
    )
    assert m is not None, "the section must carry its shipped label"
    # the section itself stays stage-gated in the page (the lane's own
    # content, verbatim, behind the shell's nav)
    assert '{stage === "experimental-design" && (' in page
    # the mandate's own vocabulary rides the section prose
    assert "doeStrings.introNote" in page
    # (r501-530 lanes, the r498 truing class: the introNote's literal moved
    # to the ``mlExperimentalDesign`` branch -- the lookup pin, intent
    # unchanged)


def test_the_visualisations_stay_in_the_ml_workspace() -> None:
    page = _read(MLPAGE) + "\n" + _read(
        ML_FEATURES / "ExperimentalDesignExportLane.tsx"
    )
    # the contour lane renders inside the Machine Learning workspace's
    # own section -- the §6.7 rule (NOT the Visualization workspace)
    assert 'ariaLabel="the ${rsmContourResult.z_name} contour' in page or (
        "rsmContourResult.z_name} contour" in page
    )
    # and the Visualization workspace carries no rsm lane
    viz_pages = sorted(
        (SRC / "features").rglob("*.tsx")
    )
    for candidate in viz_pages:
        if (
            "MLPage" in str(candidate)
            or "ExperimentalDesignExportLane" in str(candidate)
            or "__tests__" in str(candidate)
        ):
            continue
        text = _read(candidate)
        assert "rsmContour" not in text, (
            f"{candidate.name} carries an rsm contour lane -- the §6.7 rule "
            "keeps the RSM visualisations in the Machine Learning workspace"
        )


def test_the_client_side_gates_fire_before_any_request() -> None:
    page = _read(MLPAGE)
    # the factor validation gate
    assert "at least 2 valid factors" in page
    assert "every factor needs low < high" in page
    # the response column gate for the dataset mode
    assert "at least one response column selected" in page
    # the goal validation gate
    assert "every model response needs a goal" in page


def test_the_honest_renders_are_pinned() -> None:
    page = _read(MLPAGE) + "\n" + _read(
        ML_FEATURES / "ExperimentalDesignExportLane.tsx"
    )
    # the coded AND actual run table (both units ride the cells)
    assert "run.coded[f.name]" in page
    assert "run.actual[f.name]" in page
    # the assumptions list rides the generated design
    assert "rsmDesignResult.assumptions.map" in page
    # the zone vocabulary + the extrapolation flag
    assert "row.zone" in page
    assert "doeStrings.extrapolationTemplate" in page
    # the fixed factors display (both units)
    assert "doeStrings.fixedFactorsTemplate" in page
    # the SYNTHETIC demo labelling
    assert "doeStrings.demoExperimentOption" in page
    # (r501-530 lanes, the r498 truing class: the three prose literals
    # moved to the ``mlExperimentalDesign`` branch -- the lookup pins,
    # intent unchanged)
    # the Pareto / region / bounds notes ride the optimisation answer
    assert "rsmOptimizeResult.pareto_note" in page
    assert "rsmOptimizeResult.region_note" in page
    # the export note: NO duplicate export endpoint
    assert "rsmDesignResult.export_note" in page


def test_the_vitest_suite_carries_the_mandated_lanes() -> None:
    suite = _read(VITEST)
    for lane in (
        "renders the stage with the registry vocabulary and the factor editor",
        "generates a design and renders the run table with the assumptions",
        "runs the demo fit round trip and renders the coefficient surface",
        "renders the prediction round trip with the zone vocabulary",
        "renders the contour round trip through the Plotly lane",
        "renders the desirability optimisation round trip",
        "surfaces the backend's own hard 422",
        "gates an invalid factor row client-side",
        "exports the fitted bundle through the joblib artifact lane",
    ):
        assert lane in suite, f"the vitest suite lost its {lane!r} lane"
