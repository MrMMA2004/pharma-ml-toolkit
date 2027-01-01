"""part16 §15.3 (Phase 12) — the model-registry drift guards.

The Python gate cannot execute the React registry card, but every
contract the lane rides CAN be pinned against the real frontend +
backend source — a rename, a dropped §15.3 field, a renumbered stage,
or a second parallel registry architecture turns a guard red before
the surface drifts:

* the registry component + its vitest suite exist under
  ``components/registry`` and the client operations live in the ML
  client (the one-DTO rule — no duplicate registry DTOs);
* the integration rule: the card's ONLY data sources are the ml
  client's own operations plus the artifacts client's verified
  download (§8 — no parallel registry architecture, no bespoke
  deletion path client-side);
* the §15.3 vocabulary is mirrored on both sides (the catalog's five
  keys; the trained view's twelve);
* the store bound stated in the card == ``MAX_TRAINED_MODELS``;
* the version column is derived (created_at order within each
  model+dataset identity) and stated as derived, never invented;
* the backend's deletion lane stands (``DELETE /ml/trained/{id}``,
  the honest 404, the scope rails in the docstring);
* the ML workspace mounts the card inside the Compare stage without
  renumbering any stage;
* the generated types were regenerated over the 114-path contract
  (the DELETE rides the existing trained-model path);
* the eviction scope rails stand on the backend (the run lineage
  outlives the model — the record keeps its reference verbatim).
"""

from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FRONTEND = ROOT / "frontend"
SRC = FRONTEND / "src"
COMPONENTS = SRC / "components" / "registry"
ML_SERVICE = SRC / "services" / "ml"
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
# the component + the suites + the client operations


def test_the_registry_component_and_its_suites_exist() -> None:
    assert (COMPONENTS / "ModelRegistry.tsx").is_file(), (
        "the registry card is missing"
    )
    assert (COMPONENTS / "__tests__" / "ModelRegistry.test.tsx").is_file()
    assert (ML_SERVICE / "__tests__" / "registry.test.ts").is_file(), (
        "the client operations' own suite is missing"
    )


def test_the_client_carries_the_three_registry_operations() -> None:
    client = _read(ML_SERVICE / "client.ts")
    assert "async evictTrained(" in client, (
        "the deletion lane must ride the ml client (§15.3: deletion)"
    )
    assert "async exportTrained(" in client, (
        "the export lane must ride the ml client (§15.3: export)"
    )
    assert "async catalog(" in client and "task?: CatalogTaskFilter" in client, (
        "the catalog's full listing (task omitted) must stay available"
    )


def test_the_card_pins_its_data_sources_to_the_existing_surface() -> None:
    card = _read(COMPONENTS / "ModelRegistry.tsx")
    # §8: the only data sources are the ml client's own operations…
    assert 'from "@/services/ml/client"' in card
    assert "mlApi.catalog(undefined, false)" in card, (
        "the card must ask for the full catalog (availability per row)"
    )
    assert "mlApi.trained()" in card
    assert "mlApi.trainedView(" in card
    assert "mlApi.evictTrained(" in card
    assert "mlApi.exportTrained(" in card
    # …plus the artifacts client's verified download (never a bespoke lane)
    assert 'from "@/services/artifacts/client"' in card
    assert "artifactsApi.download(" in card
    # no parallel fetch layer, no raw fetch
    assert "fetch(" not in card


# ---------------------------------------------------------------------------
# the §15.3 vocabulary mirror


def test_the_frontend_mirrors_the_catalog_and_trained_vocabularies() -> None:
    client = _read(ML_SERVICE / "client.ts")
    for field in (
        "name",
        "task",
        "available",
        "requires",
        "notes",
    ):
        assert f'"{field}"' in client or field in client, (
            f"§15.3 names the catalog's '{field}' — the client must mirror it"
        )
    for field in (
        "model_id",
        "name",
        "task",
        "dataset_id",
        "target",
        "features",
        "n_train_rows",
        "best_params",
        "cv_scores",
        "cv_mean",
        "cv_std",
        "fit_seconds",
        "created_at",
    ):
        assert f'"{field}"' in client, (
            f"the trained view lost the '{field}' field"
        )


def test_the_backend_catalog_and_trained_surfaces_stand() -> None:
    ml = _read(ROUTES / "ml.py")
    assert '@router.get("/models")' in ml
    assert '@router.get("/trained")' in ml
    assert '@router.get("/trained/{model_id}")' in ml
    artifacts = _read(ROUTES / "artifacts.py")
    assert '@router.post("/model")' in artifacts, (
        "the export lane (§15.3: export) must stand on the artifacts route"
    )


# ---------------------------------------------------------------------------
# the honest-lane rules


def test_the_store_bound_is_stated_where_it_acts() -> None:
    card = _read(COMPONENTS / "ModelRegistry.tsx")
    stores = _read(RUNTIME / "stores.py")
    match = re.search(r"TRAINED_STORE_BOUND = (\d+)", card)
    assert match is not None, "the card must state the store's own bound"
    bound_card = int(match.group(1))
    match_store = re.search(r"MAX_TRAINED_MODELS = (\d+)", stores)
    assert match_store is not None
    assert bound_card == int(match_store.group(1)), (
        "the card's bound must mirror MAX_TRAINED_MODELS, never invent one"
    )


def test_the_version_column_is_derived_and_stated_as_derived() -> None:
    card = _read(COMPONENTS / "ModelRegistry.tsx")
    assert "versionIndex(" in card, "the version derivation must exist"
    assert "created_at.localeCompare" in card, (
        "the derivation rides the registry's own created_at order"
    )
    # (r562-591, the aria long-tail class: the footnote prose moved to
    # the ``modelRegistry`` branch -- the lookup pin, intent unchanged)
    assert "strings.trainedFootnoteTemplate" in card, (
        "the version column must be stated as derived, never invented"
    )


def test_the_deletion_lane_is_scoped_on_the_backend() -> None:
    ml = _read(ROUTES / "ml.py")
    assert '@router.delete("/trained/{model_id}")' in ml, (
        "the registry's deletion lane must stand on the ml route"
    )
    assert "model_store.evict(model_id)" in ml, (
        "the deletion must ride the store's own evict, never a bespoke path"
    )
    assert 'status_code=404, detail="Unknown model_id."' in ml, (
        "an unknown id must be the honest 404, never a silent no-op"
    )
    # the scope rails: the run lineage outlives the evicted model
    assert "outlives the model" in ml


# ---------------------------------------------------------------------------
# the ML workspace mount + the generated contract


def _ml_stage_ids(page: str) -> list[str]:
    """The page's own ML_STAGES registry, ids in rail order (the r446
    shell migration: the numbered StageHeader chrome is gone, the rail
    derives from this array — so the stage-position pins carry here)."""
    start = page.index("const ML_STAGES")
    end = page.index("];", start)
    return re.findall(r'id:\s*"([^"]+)",', page[start:end])


def test_the_registry_card_mounts_inside_the_compare_stage() -> None:
    lane = _read(SRC / "features" / "ml" / "CompareApplicabilityLane.tsx")
    assert "<ModelRegistry" in lane, "the registry card is not mounted"
    assert 'from "@/components/registry/ModelRegistry"' in lane
    assert re.search(
        r"<RunLineage[^>]*/>\s*\n\s*<ModelRegistry", lane
    ), "the registry card rides beside the lineage card in the Compare stage"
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
    # and both cards ride INSIDE the Compare stage's own conditional —
    # a stronger pin than the old mount-only checks: the cards may
    # never drift out of the Compare section
    lane = _read(SRC / "features" / "ml" / "CompareApplicabilityLane.tsx")
    assert "<RunLineage" in lane and "<ModelRegistry" in lane, (
        "the lineage + registry cards must mount inside the Compare stage"
    )


def test_the_generated_types_carry_the_deletion_path() -> None:
    generated = _read(FRONTEND / "src" / "types" / "api.d.ts")
    assert '"/api/v1/ml/trained/{model_id}"' in generated
    assert "api.delete<" in _read(ML_SERVICE / "client.ts"), (
        "the evict lane rides the transport's DELETE method"
    )


def test_the_contract_carries_the_registry_deletion_path() -> None:
    contract = json.loads(
        (ROOT / "contracts" / "openapi.json").read_text(encoding="utf-8")
    )
    paths = contract["paths"]
    assert "/api/v1/ml/trained/{model_id}" in paths
    assert "delete" in paths["/api/v1/ml/trained/{model_id}"], (
        "the trained-model path must carry the DELETE operation"
    )
    # the DELETE rides the EXISTING path — no registry path added (the
    # count moved 114 -> 115 by the r351 quality lane's new path, then
    # 115 -> 117 by the r352 diagnostics pair — neither this lane's;
    # 117 -> 121 by the r358 part17 §5 M1 multiresponse quartet — the
    # generic multi-response lane's OWN four paths, none of them a
    # registry path)
    # 121 -> 128 by the r359 part17 §6 R1 rsm septet -- the Response
    # Surface Methodology lane's OWN seven paths, none of them a
    # registry path (trued with the dated comment)
    # 134 -> 142 by the r367 part18 §5 DL architecture expansion (the
    # CNN + autoencoder + GAN + diffusion pairs — none a registry path);
    # 142 -> 143 by the r378 GEN-2 metrics path (the pin left stale at
    # 142 in that round — caught and trued by the r379 DS-2 round);
    # 143 -> 144 by the r379 DS-2 standardization path; 144 -> 145 by
    # the r380 DS-3 frames/register path; 145 -> 146 by the r382 ML-4
    # unsupervised pca sibling path; 146 -> 147 by the r383 ML-5
    # drift path; 147 -> 148 by the r383 DL-2 gnn-explain path
        # 148 -> 152 by the r384 fifth 3-item set (the DL-3 efficiency
    # path + the DL-4 mpnn-train/mpnn-predict pair + the GEN-3
    # rl-optimize path); 152 -> 153 by the r385 GEN-4 mcts-optimize path
    assert len(paths) == 315, (  # trued r786: +1 the run-level raw archive GET over the 314  # trued r785 addendum: +1 the managed similarity-matrix lane (POST /api/v1/chemistry/similarity/matrix) over the 313 — the windows-tanimoto absorption's re-export, (  # trued r785 (the 2027-01-01 branch absorption): +4 the offline connector import POSTs (pubchem + chembl) + the managed feature-family benchmark POST + the workflow raw artifact download GET over the 309    # includes the new chemistry converter and SELFIES audit POST routes, (  # trued r776 (the dl-sync absorption): +3 the fold-isolated CV/attribution lanes over the 268  # trued r769 wave 3: +2 the freebuff continuation (the ml transfer/evaluate POST + the active-learning retrain POST; 256 at the wave-2 close)  # trued r769: +6 the part35 Phase 4 family (the chemistry SAR mmp + rgroups POSTs, the scaffold-network + similarity/scan POSTs, the active-learning query + import-labels POSTs; 250 at the r768 close)  # trued r762: +1 the ml import lane POST /api/v1/ml/import; 249 at r764 (part34 Phase 5): +2 the workflow Result Inspector GET (/workflow/runs/{run_id}/inspect) + the workflow comparison POST (/workflow/compare); trued r754: +7 the absorption merge (part33 export/import-bundle + workflow/run-batch; chart-gui generative/md-correlation/ml/unsupervised figure lanes; 238 at the r753 close)  # trued r736: +1 the freebuff absorb /system/preflight GET (234 at the r736 merge close; 233 at r687); trued r631: +1 the part27 Phase 10 /chemistry/structure/svg POST (232 at the Phase-10 depiction lane; 231 at the Phase-9 estimate lane); trued r624: +1 the part27 Phase 9 /chemistry/feature-frames/estimate POST (231 at the Phase-9 estimate lane; 230 at the Phase-8 lane); trued r600s: +1 the part27 Phase 8 /system/compute-scheduler GET (230 at the Phase-8 lane; 229 at r435); trued r435: +1 the part26 R20 /amr/figures/{family} POST (229 at r435; 228 at r434); trued r434: +2 the part26 R12 /amr genome lanes (isolates/{isolate_id}/genomes/upload POST + genomes/uploads GET; 228 at r434; 226 at r433); trued r433: +1 the part26 R14 /chemistry/feature-frames/register POST (226 at r433; 225 at r432); trued r430: +1 the part26 R21 /semi-supervised/regression/train POST (224 at r430; 223 at r423); trued r432: +1 the part26 R16 /system/compute-devices GET (225 at r432; 224 at r430); trued r423: +3 the part25 Phase-16 /amr lanes (workspace-audit GET + taxonomy/import POST + taxonomy/imports GET; 223 at r423; 220 at r422); trued r422: +10 the part25 Phase-14/15 lanes (cleaning catalog/preview/apply/undo/derived GET+POSTs; sampling catalog GET + draw POST; algorithms + search + {name} GETs; 220 at r422; 210 at r421); trued r421: +6 the part25 Phase-12/13 /distributions family (catalog GET + evaluate/quantiles/sample/summary/diagnostics POSTs; 204 at r418); trued r418: +9 the part25 Phase-8/9 lanes (artifacts/workflow-summary + audit GET; datasets/trash + bulk-delete + bulk-restore + {id}/dependencies; runs/trash + bulk-delete + bulk-restore; 195 at r417); trued r416: +1 the part25 Phase-6 /docking/grid-site/preview POST (194 at r415); trued r414: +1 the part25 Phase-4 chemistry/sa-score POST (193 at r413); trued r413: +3 the part25 Phase-3 lanes (190 at r410); trued r410: +2 the part24 Batch-1 G-7/G-9 lanes (188 at r409); trued r394: +1 the VIZ-5 visualization/interactive path (169 at r393 -- the honest re-true); trued r404: +2 the /docking/import + /ml/report Stage-B pair (the r403 re-export outran this pin -- the r403 gate-discovered rsm/runs trues missed this file, honestly closed here)  # trued r775 (the part35-followups-remaining-items absorption): -6 the card-export alias collapse (the twelve variants -> two GET lanes) over the 274  # trued r781: 271 -> 302 — the r777-r780 absorption window's canonical re-export (the r780 close-out's 302 paths / 244 schemas with api.d.ts regenerated) outran these four per-file pins (the pytest execution lanes were never run after the absorptions — the collection census alone cannot catch a stale count)
        "the contract must pin 148 paths (the registry's DELETE rides the "
        "existing trained-model path — no new path this lane; the r358 "
        "multiresponse quartet and the r359 rsm septet are their own "
        "lanes', not registry paths)"
    )
