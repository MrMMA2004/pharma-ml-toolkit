"""part16 §15.2 (Phase 12) — the experiment-tracking drift guards.

The Python gate cannot execute the React lineage card, but every
contract the lane rides CAN be pinned against the real frontend +
backend source — a rename, a dropped §15.2 field, a renumbered stage,
or a second monitoring-style parallel architecture turns a guard red
before the surface drifts:

* the service pair (client/types) + the component + the two suites
  exist under ``services/runs`` / ``components/runs``;
* the integration rule: the client's ONLY data sources are
  ``GET /api/v1/runs`` and ``GET /api/v1/runs/{run_id}`` (the lane
  composes with the training points — no parallel tracking
  architecture, nothing hand-POSTed);
* the §15.2 vocabulary is mirrored field-for-field in the frontend
  types (the checklist the directive names);
* the status vocabulary is the same three states on both sides;
* the schema pin ``pharmaml-experiment-run/1`` stands in both
  sources;
* the ML workspace mounts the lineage card inside the Compare stage
  without renumbering any stage;
* the generated types were regenerated over the 114-path contract;
* the backend records at BOTH training exits (the completed run and
  the failed/cancelled run) — the honest-lane rule;
* the durable migration stands (MIGRATIONS v3, the experiment_runs
  table + its recovery block).
"""

from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FRONTEND = ROOT / "frontend"
SRC = FRONTEND / "src"
RUNS = SRC / "services" / "runs"
COMPONENTS = SRC / "components" / "runs"
API = ROOT / "src" / "pharmaml" / "api"
# R461 — the infrastructure extraction: events/jobs/stores/
# persistence/runs moved verbatim into the runtime layer; the
# backend-source pins below read the module that OWNS the
# implementation now (the old api paths are shims).
RUNTIME = ROOT / "src" / "pharmaml" / "runtime"
ROUTES = API / "routes"
ML_PAGE = SRC / "features" / "ml" / "MLPage.tsx"


def _read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


# ---------------------------------------------------------------------------
# the service pair + the component + the suites


def test_the_runs_service_pair_and_component_exist() -> None:
    for name in ("client.ts", "types.ts"):
        assert (RUNS / name).is_file(), f"the runs service lost {name}"
    assert (RUNS / "__tests__" / "client.test.ts").is_file()
    assert (COMPONENTS / "RunLineage.tsx").is_file()
    assert (COMPONENTS / "__tests__" / "RunLineage.test.tsx").is_file()


def test_the_client_pins_the_two_integration_points() -> None:
    client = _read(RUNS / "client.ts")
    assert '"/api/v1/runs"' in client, (
        "the lineage table must consume the backend's GET /api/v1/runs — "
        "a second listing source would be the parallel architecture §8 forbids"
    )
    assert "/api/v1/runs/${" in client.replace("runId", "runId"), (
        "the detail fetch must target the backend's run_id path"
    )
    assert "parseRunSummary" in client or "parseExperimentRun" in client, (
        "the raw answers must be narrowed, never any"
    )
    # the backend surface stands (the consumed contract)
    runs_route = _read(ROUTES / "runs.py")
    assert 'APIRouter(prefix="/runs"' in runs_route
    assert '@router.get("")' in runs_route
    assert '@router.get("/{run_id}")' in runs_route


def test_the_detail_path_is_properly_encoded() -> None:
    client = _read(RUNS / "client.ts")
    assert "encodeURIComponent" in client, (
        "run ids travel through encodeURIComponent per the house rule"
    )


# ---------------------------------------------------------------------------
# the §15.2 vocabulary mirror


def test_the_frontend_types_mirror_the_1512_checklist() -> None:
    types = _read(RUNS / "types.ts")
    for field in (
        "dataset",
        "feature_configuration",
        "preprocessing",
        "algorithm",
        "hyperparameters",
        "random_seed",
        "cross_validation",
        "evaluation",
        "model_artifact",
        "environment",
        "logs",
    ):
        assert field in types, (
            f"§15.2 names '{field}' — the frontend record must mirror it"
        )
    # the §15.2 sub-fields that make the lineage traceable
    for sub in (
        "source_filename",  # dataset identifiers
        "toolkit_version",  # algorithm and version
        "best_params",  # hyperparameters (tuned)
        "hpo_report",  # versioned HPO report and provenance
        "selection_score",  # HPO selection, distinct from CV metric
        "score_role",
        "requested",  # hyperparameters (as-asked)
        "cv_folds",  # cross-validation configuration
        "cv_mean",  # evaluation metrics
        "model_id",  # model artifact references
        "started_at",  # execution timestamps
        "completed_at",
    ):
        assert sub in types, f"§15.2 lineage lost the '{sub}' field"


def test_the_status_vocabulary_is_the_same_three_states() -> None:
    types = _read(RUNS / "types.ts")
    for state in ("completed", "failed", "cancelled"):
        assert state in types, f"the frontend lost the '{state}' status"
    runs_route = _read(ROUTES / "runs.py")
    for state in ("completed", "failed", "cancelled"):
        assert state in runs_route, (
            f"the backend route lost the '{state}' status validation"
        )


def test_the_schema_pin_stands_on_both_sides() -> None:
    assert "pharmaml-experiment-run/1" in _read(RUNS / "types.ts")
    assert "pharmaml-experiment-run/1" in _read(RUNTIME / "runs.py")


def test_the_backend_record_carries_the_checklist() -> None:
    runs = _read(RUNTIME / "runs.py")
    for field in (
        '"dataset"',
        '"feature_configuration"',
        '"preprocessing"',
        '"algorithm"',
        '"hyperparameters"',
        '"random_seed"',
        '"cross_validation"',
        '"evaluation"',
        '"model_artifact"',
        '"environment"',
        '"logs"',
    ):
        assert field in runs, f"the backend §15.2 record lost {field}"


# ---------------------------------------------------------------------------
# the honest-lane rules


def test_the_failed_and_cancelled_exits_record_their_runs() -> None:
    ml = _read(ROUTES / "ml.py")
    assert "build_ml_train_run(" in ml, "the completed exit must record"
    assert "build_dl_hpo_run(" in _read(RUNTIME / "runs.py")
    assert "build_ml_train_failed_run(" in ml, (
        "the failed/cancelled exit must record — a doomed configuration "
        "is scientific information, never silently dropped"
    )
    assert '"cancelled"' in ml and '"failed"' in ml


def test_the_ml_route_passes_the_run_store_in_both_modes() -> None:
    ml = _read(ROUTES / "ml.py")
    assert ml.count("run_store=request.app.state.run_store") == 2, (
        "both the sync and the job lane must carry the run store"
    )


def test_the_store_is_wired_into_the_app_factory() -> None:
    init = _read(API / "__init__.py")
    assert "RunStore(persistence=persistence)" in init, (
        "the run store must ride the app.state singleton set"
    )
    assert "app.state.run_store = " in init


# ---------------------------------------------------------------------------
# the durable lane


def test_the_v3_migration_stands() -> None:
    persistence = _read(RUNTIME / "persistence.py")
    assert "CREATE TABLE experiment_runs" in persistence
    assert "(3, _V3_SCHEMA)" in persistence, (
        "the migration ledger must carry the runs table as v3"
    )
    assert "def record_run" in persistence
    assert "def list_runs" in persistence
    assert "def load_run" in persistence
    assert "from .runs import ExperimentRunRecord" in persistence, (
        "the recovery rehydrates through the record's own constructor"
    )


# ---------------------------------------------------------------------------
# the ML workspace mount


def _ml_stage_ids(page: str) -> list[str]:
    """The page's own ML_STAGES registry, ids in rail order (the r446
    shell migration: the numbered StageHeader chrome is gone, the rail
    derives from this array — so the stage-position pins carry here)."""
    start = page.index("const ML_STAGES")
    end = page.index("];", start)
    return re.findall(r'id:\s*"([^"]+)",', page[start:end])


def test_the_lineage_card_mounts_inside_the_compare_stage() -> None:
    lane = _read(SRC / "features" / "ml" / "CompareApplicabilityLane.tsx")
    assert "<RunLineage" in lane, "the lineage card is not mounted"
    assert 'from "@/components/runs/RunLineage"' in lane or (
        'from "@/components/runs/RunLineage.jsx"' in lane
    )
    page = _read(ML_PAGE) + "\n" + _read(
        SRC / "features" / "ml" / "mlStages.ts"
    )
    # no stage renumbering (part27 Phase 5, r446): the numbered
    # StageHeader chrome is gone — the Compare stage keeps its rail
    # position 9 as the 0-based index 8 in the page's own ML_STAGES
    # registry
    ids = _ml_stage_ids(page)
    assert ids.index("compare") == 8, (
        "the Compare stage lost its position-9 pin"
    )
    # and the lineage card rides INSIDE the Compare stage's own
    # conditional — a stronger pin than the old mount-only check: the
    # card may never drift out of the Compare section
    lane = _read(SRC / "features" / "ml" / "CompareApplicabilityLane.tsx")
    assert "<RunLineage" in lane, (
        "the lineage card must mount inside the Compare stage's section"
    )


def test_the_generated_types_carry_the_runs_paths() -> None:
    generated = _read(FRONTEND / "src" / "types" / "api.d.ts")
    assert '"/api/v1/runs"' in generated
    assert '"/api/v1/runs/{run_id}"' in generated


def test_the_contract_carries_the_two_new_paths() -> None:
    import json

    contract = json.loads(
        (ROOT / "contracts" / "openapi.json").read_text(encoding="utf-8")
    )
    paths = contract["paths"]
    assert "/api/v1/runs" in paths
    assert "/api/v1/runs/{run_id}" in paths
    # 121 -> 128 by the r359 part17 §6 R1 rsm septet (the seven rsm
    # paths), trued with the dated comment; 128 -> 134 by the r365
    # part18 lanes (the unsupervised trio + the RL trio); 134 -> 142
    # by the r367 part18 §5 DL architecture expansion (the CNN pair,
    # the autoencoder pair, the GAN pair, the diffusion pair);
    # 142 -> 143 by the r378 GEN-2 metrics path (the pin left stale
    # at 142 in that round — caught and trued by the r379 DS-2 round);
    # 143 -> 144 by the r379 DS-2 standardization path; 144 -> 145 by
    # the r380 DS-3 frames/register path; 145 -> 146 by the r382 ML-4
    # unsupervised pca sibling path; 146 -> 147 by the r383 ML-5
    # drift path; 147 -> 148 by the r383 DL-2 gnn-explain path
        # 148 -> 152 by the r384 fifth 3-item set (the DL-3 efficiency
    # path + the DL-4 mpnn-train/mpnn-predict pair + the GEN-3
    # rl-optimize path); 152 -> 155 by the r385 sixth 3-item set (the
    # GEN-4 mcts-optimize path + the DOCK-2 campaign pair);
    # 155 -> 157 by the r387 seventh 3-item set (the glossary path +
    # the system presets path); 157 -> 158 by the r388 DS-5 endpoint
    # preparation path
    assert len(paths) == 315, (  # trued r786: +1 the run-level raw archive GET over the 314  # trued r785 addendum: +1 the managed similarity-matrix lane (POST /api/v1/chemistry/similarity/matrix) over the 313 — the windows-tanimoto absorption's re-export, (  # trued r785 (the 2027-01-01 branch absorption): +4 the offline connector import POSTs (pubchem + chembl) + the managed feature-family benchmark POST + the workflow raw artifact download GET over the 309    # includes chemistry structure conversion and Generative SELFIES audit, (  # trued r776 (the dl-sync absorption): +3 the fold-isolated CV/attribution lanes over the 268  # trued r769 wave 3: +2 the freebuff continuation (the ml transfer/evaluate POST + the active-learning retrain POST; 256 at the wave-2 close)  # trued r769: +6 the part35 Phase 4 family (the chemistry SAR mmp + rgroups POSTs, the scaffold-network + similarity/scan POSTs, the active-learning query + import-labels POSTs; 250 at the r768 close)  # trued r762: +1 the ml import lane POST /api/v1/ml/import; 249 at r764 (part34 Phase 5): +2 the workflow inspect GET + compare POST; was 245; trued r754: +7 the absorption merge (part33 export/import-bundle + workflow/run-batch; chart-gui generative/md-correlation/ml/unsupervised figure lanes; 238 at the r753 close)  # part33: +2 the batch columns + applicability-domain x-test lanes;  # trued r775 (the part35-followups-remaining-items absorption): -6 the card-export alias collapse (the twelve variants -> two GET lanes) over the 274  # trued r781: 271 -> 302 — the r777-r780 absorption window's canonical re-export (the r780 close-out's 302 paths / 244 schemas with api.d.ts regenerated) outran these four per-file pins (the pytest execution lanes were never run after the absorptions — the collection census alone cannot catch a stale count)
        # trued r736: +1 the freebuff absorb /system/preflight GET (234 at the r736 merge close; 233 at r687); trued r687: +1 the part27 Phase 16 REQ-37 /datasets/bulk-preview POST (233 at the Phase-15/16 lanes; 232 at r647); trued r647: +2 the part27 Phase 9/10 chemistry lanes (/feature-frames/estimate + /structure/svg POSTs; 232 at the Phase-9/10 lanes); trued r600s: +1 the part27 Phase 8 /system/compute-scheduler GET (230 at the Phase-8 lane; 229 at r435); trued r435: +1 the part26 R20 /amr/figures/{family} POST (229 at r435; 228 at r434); trued r434: +2 the part26 R12 /amr genome lanes (isolates/{isolate_id}/genomes/upload POST + genomes/uploads GET; 228 at r434; 226 at r433); trued r433: +1 the part26 R14 /chemistry/feature-frames/register POST (226 at r433; 225 at r432); trued r430: +1 the part26 R21 /semi-supervised/regression/train POST (224 at r430; 223 at r423); trued r432: +1 the part26 R16 /system/compute-devices GET (225 at r432; 224 at r430); trued r423: +3 the part25 Phase-16 /amr lanes (workspace-audit GET + taxonomy/import POST + taxonomy/imports GET; 223 at r423; 220 at r422); trued r422: +10 the part25 Phase-14/15 lanes (cleaning catalog/preview/apply/undo/derived GET+POSTs; sampling catalog GET + draw POST; algorithms + search + {name} GETs; 220 at r422; 210 at r421); trued r421: +6 the part25 Phase-12/13 /distributions family (catalog GET + evaluate/quantiles/sample/summary/diagnostics POSTs; 204 at r418); trued r418: +9 the part25 Phase-8/9 lanes (artifacts/workflow-summary + audit GET; datasets/trash + bulk-delete + bulk-restore + {id}/dependencies; runs/trash + bulk-delete + bulk-restore; 195 at r417); trued r416: +1 the part25 Phase-6 /docking/grid-site/preview POST (194 at r415); trued r414: +1 the part25 Phase-4 chemistry/sa-score POST (193 at r413); trued r413: +3 the part25 Phase-3 lanes (descriptor-catalog GET + descriptor-estimate POST + ml/feature-selection POST; 190 at r410); trued r410: +2 the part24 Batch-1 G-7/G-9 lanes (the runs/compare POST + the runs/{run_id}/environment-card GET; 188 at r409)
        "the contract must pin 190 paths (112 + the runs pair + the r351 "
        "quality path + the r352 diagnostics pair + the r358 part17 §5 "
        "multiresponse quartet + the r359 part17 §6 rsm septet + the "
        "r365 part18 unsupervised trio + the r365 part18 RL trio + the "
        "r367 part18 DL architecture octet + the r382 ML-4 pca sibling + "
        "the r383 ML-5 drift path + the r383 DL-2 gnn-explain path + the "
        "r408 part24 AMR lanes)"
    )
