"""part17 §5 (the M1 lane) — the multi-response ML drift guards.

The Python gate cannot execute the React section, but every contract
the lane rides CAN be pinned against the real frontend + backend
source — a rename, a dropped honesty note, a second registration path,
or a silent aggregate turns a guard red before the surface drifts:

* the backend module + the route + the API test suite exist (the
  strategy registry with stated mechanisms, the trainer, the
  persistence bundle, the masked multi-task wrapper);
* the route is registered EXACTLY once in the aggregator, tagged, and
  carrying the four paths the contract export grew (121 paths / 75
  schemas, the four multiresponse paths named);
* the mechanism honesty: every strategy row states its mechanism
  (native 2-D Y / wrapper per-target clones / chain feed) and the
  per_target missing lane rides the wrapper mechanism only — the
  typed refusal pinned in the module source;
* the leakage discipline: the trainer splits FIRST and the feature
  pipeline + per-target scalers are fit on the train partition only
  (the source order pinned);
* the §5.6 contract completeness: the persistence contract carries
  the mandate's own key list;
* the frontend typed client: the five service methods + the runtime
  parsers + the export lane exist in ``services/ml/client.ts``;
* the ML workspace integration: the Multi-Response section rides the
  EXISTING Machine Learning workspace (stage index 20, the Export
  stage renumbered 21 — no tenth workspace, the mandate's own rule);
* the client-side gates: the >= 2-target validation fires BEFORE any
  request (the disabled button + the guard pinned as source text);
* the honest renders: the per-target metric cards, the
  aggregate-alongside-never-instead note, the bounded residual sample
  with its bound reported, the SYNTHETIC demo labelling;
* the vitest suite exists with the mandated lanes (6 tests, counted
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
VITEST = ML_FEATURES / "__tests__" / "MultiresponseLane.test.tsx"
MODULE = ROOT / "src" / "pharmaml" / "ml" / "multiresponse.py"
ROUTE = ROOT / "src" / "pharmaml" / "api" / "routes" / "multiresponse.py"
ROUTE_INIT = ROOT / "src" / "pharmaml" / "api" / "routes" / "__init__.py"
API_TESTS = ROOT / "tests" / "api" / "test_multiresponse.py"
CONTRACT = ROOT / "contracts" / "openapi.json"
API_TYPES = SRC / "types" / "api.d.ts"


def _read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


# ---------------------------------------------------------------------------
# the lane's own files exist


def test_the_module_route_and_both_suites_exist() -> None:
    assert MODULE.is_file(), "the part17 §5 multiresponse module is missing"
    assert ROUTE.is_file(), "the /api/v1/multiresponse route is missing"
    assert API_TESTS.is_file(), "the API test suite is missing"
    assert VITEST.is_file(), "the vitest component suite is missing"
    assert ML_CLIENT.is_file()


def test_the_route_is_registered_exactly_once() -> None:
    init = _read(ROUTE_INIT)
    assert init.count("multiresponse,") == 1, "the import drifted"
    assert init.count("include_router(multiresponse.router)") == 1, (
        "the multiresponse router must register exactly once"
    )
    route = _read(ROUTE)
    assert 'prefix="/multiresponse"' in route
    assert 'tags=["multiresponse"]' in route


def test_the_contract_carries_the_four_new_paths() -> None:
    schema = json.loads(CONTRACT.read_text())
    paths = schema["paths"]
    # 121 -> 128 / 75 -> 83 by the r359 part17 §6 R1 rsm septet (the
    # seven rsm paths + the eight request schemas) -- the RSM lane's
    # own growth, trued here with the dated comment
    # 134 -> 142 / 87 -> 96 by the r367 part18 §5 DL architecture
    # expansion (the CNN + autoencoder + GAN + diffusion pairs' paths
    # and request DTOs); 142 -> 143 by the r378 GEN-2 metrics path
    # (the pin left stale at 142 in that round — caught and trued by
    # the r379 DS-2 round); 143 -> 144 by the r379 DS-2 path;
    # 144 -> 145 by the r380 DS-3 frames/register path; 145 -> 146 by
    # the r382 ML-4 unsupervised pca sibling path; 146 -> 147 by the
    # r383 ML-5 drift path; 147 -> 148 by the r383 DL-2 gnn-explain path
        # 148 -> 152 by the r384 fifth 3-item set (the DL-3 efficiency
    # path + the DL-4 mpnn-train/mpnn-predict pair + the GEN-3
    # rl-optimize path); 152 -> 153 by the r385 GEN-4 mcts-optimize path
    # 153 -> 155 by the r385 sixth 3-item set (the DOCK-2 campaign pair: the
    # POST /api/v1/docking/campaign run path + the GET census read path)
    assert len(paths) == 315  # trued r786: +1 the run-level raw archive GET over the 314  # trued r785 addendum: +1 the managed similarity-matrix lane (POST /api/v1/chemistry/similarity/matrix) over the 313 — the windows-tanimoto absorption's re-export  # trued r785 (the 2027-01-01 branch absorption): +4 the offline connector import POSTs (pubchem + chembl) + the managed feature-family benchmark POST + the workflow raw artifact download GET over the 309    # +1 chemistry structures/convert +1 generative selfies/roundtrip  # trued r776 (the dl-sync absorption): +3 the fold-isolated CV/attribution lanes over the 268  # trued r769 wave 3: +2 the freebuff continuation (the ml transfer/evaluate POST + the active-learning retrain POST; 256 at the wave-2 close)  # trued r769: +6 the part35 Phase 4 family (the chemistry SAR mmp + rgroups POSTs, the scaffold-network + similarity/scan POSTs, the active-learning query + import-labels POSTs; 250 at the r768 close)  # trued r762: +1 the ml import lane POST /api/v1/ml/import (the trained-model import + apply-to-dataset ask); 249 at r764  # trued r754: +7 the absorption merge (part33 export/import-bundle + workflow/run-batch; chart-gui generative/md-correlation/ml/unsupervised figure lanes; 238 at the r753 close), f"the contract drifted: {len(paths)} paths "  # trued r736: +1 the freebuff absorb /system/preflight GET (234 at the r736 merge close; 233 at r687); trued r647: +2 the part27 Phase 9/10 chemistry lanes (/feature-frames/estimate + /structure/svg POSTs; 232 at the Phase-9/10 lanes); trued r600s: +1 the part27 Phase 8 /system/compute-scheduler GET (230 at the Phase-8 ComputeScheduler lane; 229 at r435); trued r435: +1 the part26 R20 /amr/figures/{family} POST (229 at r435; 228 at r434); trued r434: +2 the part26 R12 /amr genome lanes (isolates/{isolate_id}/genomes/upload POST + genomes/uploads GET; 228 at r434; 226 at r433); trued r433: +1 the part26 R14 /chemistry/feature-frames/register POST (226 at r433; 225 at r432); trued r430: +1 the part26 R21 /semi-supervised/regression/train POST (224 at r430; 223 at r423); trued r432: +1 the part26 R16 /system/compute-devices GET (225 at r432; 224 at r430); trued r423: +3 the part25 Phase-16 /amr lanes (workspace-audit GET + taxonomy/import POST + taxonomy/imports GET; 223 at r423; 220 at r422); trued r422: +10 the part25 Phase-14/15 lanes (cleaning catalog/preview/apply/undo/derived GET+POSTs; sampling catalog GET + draw POST; algorithms + search + {name} GETs; 220 at r422; 210 at r421); trued r421: +6 the part25 Phase-12/13 /distributions family (catalog GET + evaluate/quantiles/sample/summary/diagnostics POSTs; 204 at r418); trued r418: +5 the Phase-8/9 DTOs (ArtifactProvenance + BulkDatasetDeleteRequest + BulkDatasetRestoreRequest + BulkRunDeleteRequest + BulkRunRestoreRequest; 151 at r417) +9 the part25 Phase-8/9 lanes (artifacts/workflow-summary + audit GET; datasets/trash + bulk-delete + bulk-restore + {id}/dependencies; runs/trash + bulk-delete + bulk-restore; 195 at r417); trued r414: +1 the part25 Phase-4 chemistry/sa-score POST (193 at r413); trued r413: +3 the part25 Phase-3 lanes (190 at r410); trued r410: +2 the part24 Batch-1 G-7/G-9 lanes (188 at r409); trued r394: +1 the VIZ-5 visualization/interactive path (169 at r393 -- the honest re-true); trued r404: +2 the /docking/import + /ml/report Stage-B pair (the r403 re-export outran this pin -- the r403 gate-discovered rsm/runs trues missed these two files, honestly closed here)  # trued r775 (the part35-followups-remaining-items absorption): -6 the card-export alias collapse (the twelve variants -> two GET lanes) over the 274  # trued r781: 271 -> 302 — the r777-r780 absorption window's canonical re-export (the r780 close-out's 302 paths / 244 schemas with api.d.ts regenerated) outran these four per-file pins (the pytest execution lanes were never run after the absorptions — the collection census alone cannot catch a stale count)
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
    assert len(schema["components"]["schemas"]) == 261  # trued r785: +9 the HPO protocol/provenance/report/resume/trial-counts/best DTOs + the 2 connector multipart bodies + MLFeatureFamilyBenchmarkRequest over the 251    # +StructureConvertRequest +SelfiesRoundtripRequest  # trued r776 (the dl-sync absorption): +6 the fold-isolated CV/attribution DTOs over the 212  # trued r769 wave 3: +2 the freebuff continuation DTOs (TransferEvaluateRequest + ActiveLearningRetrainRequest; 198 at the wave-2 close)  # trued r769: +7 the part35 Phase 4 DTOs (SarMmpRequest + SarRgroupsRequest + ScaffoldNetworkRequest + SimilarityScanRequest + the active-learning trio ActiveLearningQueryRequest/ActiveLearningLabelRow/ActiveLearningImportLabelsRequest; 191 at the r768 close) # trued r762: +1 the ml import Body_import_model_bundle multipart DTO; 190 at r764 (part34 Phase 5): +1 the WorkflowCompareRequest DTO; trued r754: +8 the absorption DTOs (part33 ExportAllRequest/ImportBundleRequest/RunBatchRequest + the chart-gui figure-family DTOs; 179 at the r746 close)  # part33: +2 the DatasetColumnsRequest + AssembleXTestRequest DTOs; trued r733: +2 over the r647 pin -- the r731 Phase-4 AdSpaceSpecModel DTO + the r732 Phase-8 AmrExportIn body model outran it (the r403 pin-outran class; the Windows Release lane caught both latent pins, hidden by the cancelled r731/r732 lanes); trued r647: +2 the part27 Phase 9/10 DTOs (FeatureFrameEstimateRequest + StructureSvgRequest; 173 at the Phase-9/10 lanes); trued r435: +1 the part26 R20 /amr/figures/{family} POST (229 at r435; 228 at r434); trued r434: +1 the Body_upload_genome multipart DTO (170 at r434; 169 at r433); trued r433: +1 the part26 R14 FeatureFrameRegisterRequest DTO (169 at r433; 168 at r430); trued r430: +1 the SemiSupervisedRegressionTrainRequest part26 R21 DTO (168 at r430; 167 at r423); trued r423: +1 the TaxonomyImportIn Phase-16 DTO (167 at r423; 166 at r422); trued r421: +5 the part25 Phase-12/13 Distribution*Request DTOs (Evaluate/Quantiles/Sample/Summary/Diagnostics; 156 at r418); trued r418: +9 the part25 Phase-8/9 lanes (artifacts/workflow-summary + audit GET; datasets/trash + bulk-delete + bulk-restore + {id}/dependencies; runs/trash + bulk-delete + bulk-restore; 195 at r417); trued r416: +2 the Phase-6 DTOs (GridSiteRequest + GridProvenance; 149 at r415); trued r415: +1 the BindingSiteSpec Phase-5 DTO (148 at r414); trued r414: +1 the SAScoreRequest Phase-4 DTO (147 at r413); trued r413: +2 the Phase-3 DTOs (145 at r410); trued r410: +1 the RunComparisonRequest G-7 DTO (144 at r409); trued r394: +1 the InteractiveFigureRequest DTO (128 at r393 -- the honest re-true); trued r404: +2 the DockingImportRequest + MLReportRequest Stage-B DTOs (the r403 re-export outran this pin)  # trued r775 (the part35-followups-remaining-items absorption): -2 (ModelCardRequest removed, the card-export alias cleanup) over the 214  # trued r781: 218 -> 244 — the r780 canonical re-export's schema count (the same absorption-window pin drift as the path counts)
    for path in (
        "/api/v1/multiresponse/registry",
        "/api/v1/multiresponse/train",
        "/api/v1/multiresponse/predict",
        "/api/v1/multiresponse/models",
    ):
        assert path in paths, f"{path} missing from the exported contract"
    # and the regenerated types carry the request schemas
    types = _read(API_TYPES)
    assert "TrainMultiResponseRequest" in types
    assert "PredictMultiResponseRequest" in types


# ---------------------------------------------------------------------------
# the mechanism honesty + the mandate's own algorithm minimum


def test_the_registry_states_every_mechanism() -> None:
    module = _read(MODULE)
    assert 'mechanism: Literal["native", "wrapper", "chain"]' in module
    for key in (
        '"pls2"',
        '"multi_task_elastic_net"',
        '"multi_output"',
        '"regressor_chain"',
    ):
        assert f"key={key}," in module, f"the mandated strategy {key} drifted"
    # the per-target missing lane rides the wrapper mechanism only —
    # the typed refusal is pinned as source text
    assert 'if missing == "per_target" and spec.mechanism != "wrapper":' in module
    # the sample-weight capability is stated per strategy, never assumed
    assert "sample_weight_support" in module


def test_the_demo_frame_is_labelled_synthetic() -> None:
    module = _read(MODULE)
    assert "The seeded SYNTHETIC demo frame" in module
    assert '"synthetic": True' in _read(ROUTE) or "synthetic" in _read(ROUTE)


# ---------------------------------------------------------------------------
# the leakage discipline + the contract completeness


def test_the_trainer_splits_first_and_fits_on_the_train_partition() -> None:
    module = _read(MODULE)
    # the split precedes the preprocessing fit (the leakage rule as
    # source order): the split block ends, then the missing-strategy
    # block, then _fit_all_parts
    split_at = module.index("# the split FIRST (leakage discipline")
    fit_at = module.index("fitted = _fit_all_parts(")
    assert split_at < fit_at, "the split must precede the pipeline fit"
    # and the helper's own contract says it
    assert "fit on THIS partition's" in module
    assert "split FIRST" in module


def test_the_persistence_contract_carries_the_mandate_keys() -> None:
    module = _read(MODULE)
    for key in (
        '"target_names"',
        '"target_order"',
        '"target_units"',
        '"target_scaler"',
        '"feature_names"',
        '"preprocessing"',
        '"estimator_strategy"',
        '"hyperparameters"',
        '"split"',
        '"random_seed"',
        '"per_target_metrics"',
        '"environment"',
    ):
        assert key in module, f"the §5.6 contract lost its {key} key"


# ---------------------------------------------------------------------------
# the frontend typed client


def test_the_typed_client_carries_the_five_methods() -> None:
    client = _read(ML_CLIENT)
    for method in (
        "multiresponseRegistry",
        "multiresponseTrain",
        "multiresponsePredict",
        "multiresponseModels",
        "multiresponseExport",
    ):
        assert f"async {method}(" in client, f"the {method} method drifted"
    # the runtime parsers exist (the REAL ones, never re-declared)
    for parser in (
        "parseMultiresponseRegistryResponse",
        "parseMultiresponseTrainResponse",
        "parseMultiresponsePredictResponse",
        "parseMultiresponseModelsResponse",
    ):
        assert f"function {parser}(" in client
    # the typed response interfaces
    for iface in (
        "MultiresponseRegistryResponse",
        "MultiresponseTrainResponse",
        "MultiresponsePredictResponse",
        "MultiresponseModelView",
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
    page = _read(MLPAGE) + "\n" + _read(ML_FEATURES / "mlStages.ts")
    # part27 Phase 5 (r446): the section rides the shared WorkflowShell —
    # the position pins carry to the page's ML_STAGES registry order
    # (1-based rail position N == 0-based index N-1)
    ids = _ml_stage_ids(page)
    assert "multiresponse-regression" in ids, (
        "the multi-response lane must stay inside the Machine Learning "
        "workspace"
    )
    # stage 20 inside the SAME workspace
    assert ids.index("multiresponse-regression") == 19, (
        "the section must hold rail position 20"
    )
    # the r359 RSM lane keeps stage 21 (Experimental Design & Response
    # Surface) -- the Export stage keeps its renumbered position 22
    assert ids.index("experimental-design") == 20, (
        "the RSM lane must hold rail position 21"
    )
    assert ids.index("export") == 21, "the Export stage must hold position 22"
    # the shipped label rides the registry entry
    m = re.search(
        r'id:\s*"multiresponse-regression",\s*\n\s*label:\s*"Multi-Response '
        r'Regression"',
        page,
    )
    assert m is not None, "the section must carry its shipped label"
    # the section itself stays stage-gated in the page
    assert '{stage === "multiresponse-regression" && (' in page
    # the mandate's own vocabulary rides the section prose
    assert "no tenth workspace" not in page  # never re-stated as a claim
    assert "part17 §5 (M1) lane" in page or "part17 §5, the M1 lane" in page


def test_the_client_side_target_gate_fires_before_any_request() -> None:
    page = _read(MLPAGE)
    assert "multi-response training needs at least 2 target columns" in page
    # the disabled train button while the gate fails
    assert "mrTargetColumns.length < 2" in page
    # and the per_target mechanism refusal is mirrored client-side
    assert "wrapper mechanism only" in page


def test_the_honest_renders_are_pinned() -> None:
    page = _read(MLPAGE) + "\n" + _read(
        ML_FEATURES / "ExplainabilityMultiresponseLane.tsx"
    )
    # the per-target metric cards
    assert "per_target_metrics" in page
    # the aggregate-alongside-never-instead note
    assert "mrsStrings.aggregatesSuffix" in page
    # the bounded residual sample with its bound reported
    assert "mrsStrings.residualSampleTemplate" in page
    # the SYNTHETIC demo labelling rides the provenance line
    assert "mrsStrings.demoProvenancePhrase" in page
    # (r501-530 lanes, the r498 truing class: the three prose literals
    # moved to the ``mlMultiresponse`` branch -- the lookup pins, intent
    # unchanged)
    # the models comparison surface
    assert "the comparison surface" in page


def test_the_vitest_suite_carries_the_mandated_lanes() -> None:
    suite = _read(VITEST)
    for lane in (
        "renders the stage with the registry vocabulary",
        "runs the demo train round trip",
        "renders the predict round trip in the stable target order",
        "surfaces the backend's own hard 422",
        "gates a one-target selection client-side",
        "exports the trained model through the joblib artifact lane",
    ):
        assert lane in suite, f"the vitest suite lost its {lane!r} lane"
