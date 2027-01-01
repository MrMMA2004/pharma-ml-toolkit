"""R433 (part26 Phase 6 / R14) — the playground-parity feature-frame lane.

Two suites:

* **The parity guard** — every engine family
  (``pharmaml.chem.features.FEATURE_FAMILIES``) must be reachable from
  the descriptor catalog, either through a dedicated entry
  (``ENGINE_FAMILIES``) or a documented control alias
  (``_ENGINE_FAMILY_COVERED_BY``).  A family the engine computes but
  the catalog cannot express is a parity regression — the round-304
  playground retirement's own blind spot, pinned shut.  The fixed
  widths mirror the engine's ``_FAMILY_BITS`` exactly.
* **The route** — ``POST /api/v1/chemistry/feature-frames/register``
  over the REAL 21-family engine (20 historical defaults plus opt-in
  Mordred 3D): exact-family selection, the
  ``FeatureConfig`` knobs, the derived-dataset registration with the
  ``derived-feature-frame`` provenance, the honest reject accounting,
  and the typed 422s (unknown family, unknown dataset, bad target).
"""

from __future__ import annotations

import io

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app
from pharmaml.chem.descriptor_catalog import (
    _ENGINE_FAMILY_COVERED_BY,
    _FIXED_WIDTHS,
    ENGINE_FAMILIES,
    estimate_selection,
    get_entry,
    resolve_catalog_apply_selection,
    search_catalog,
)
from pharmaml.chem.features import _FAMILY_BITS, FEATURE_FAMILIES
from pharmaml.exceptions import DataValidationError

TEST_TOKEN = "test-session-token-0123456789"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


def _upload_smiles(client, rows=None) -> dict:
    buf = io.StringIO()
    buf.write("smiles,y\n")
    for smi, y in rows or [
        ("CCO", "1.5"),
        ("CCC", "2.5"),
        ("CCCO", "3.5"),
        ("not-a-smiles", "4.5"),
        ("CCN", "5.5"),
    ]:
        buf.write(f"{smi},{y}\n")
    r = client.post(
        "/api/v1/datasets",
        headers=auth_headers(),
        files={"file": ("toy.csv", buf.getvalue().encode(), "text/csv")},
        data={"target": "y", "mode": "sync"},
    )
    assert r.status_code == 200, r.text
    return r.json()["dataset"]


# ------------------------------------------------------- the parity guard


class TestPlaygroundParityGuard:
    """The catalog must express every engine family — no silent gaps."""

    def test_every_engine_family_is_reachable_from_the_catalog(self):
        unreachable = [
            family
            for family in FEATURE_FAMILIES
            if family != "descriptors"
            and family not in ENGINE_FAMILIES.values()
            and family not in _ENGINE_FAMILY_COVERED_BY
        ]
        assert not unreachable, (
            f"engine families with no catalog path: {unreachable}"
        )

    def test_every_engine_family_mapping_names_a_real_entry(self):
        for entry_id in ENGINE_FAMILIES:
            get_entry(entry_id)  # raises on a stale mapping

    def test_the_engine_2d_block_is_expressed_by_rdkit_entries(self):
        entries = search_catalog(family="rdkit_2d")
        assert entries, "the descriptors family maps to the rdkit.* rows"

    def test_fixed_widths_mirror_the_engine_constants(self):
        for entry_id, width in _FIXED_WIDTHS.items():
            family = ENGINE_FAMILIES[entry_id]
            assert width == _FAMILY_BITS[family], (
                f"{entry_id}: catalog width {width} != engine "
                f"{_FAMILY_BITS[family]} for {family}"
            )

    def test_the_playgrounds_twelve_missing_families_are_first_class(self):
        expected = {
            "fp.morgan_scaffold",
            "fp.fcfp",
            "fp.fcfp_count",
            "fp.topological_torsion",
            "fp.topological_torsion_count",
            "fp.rdkit_path_counts",
            "fp.atom_pair_counts",
            "fp.pattern",
            "fp.layered",
            "fp.estate",
            "fp.erg",
            "d3.shape_3d",
            "d3.mordred_3d",
            "solv.rism_kh",
        }
        by_id = {e.id for e in search_catalog()}
        assert expected <= by_id

    def test_estimates_answer_for_every_new_family(self):
        for entry_id in ENGINE_FAMILIES:
            if entry_id in {"fp.morgan", "fp.rdkit", "fp.avalon"}:
                continue  # the quick-lane entries, covered elsewhere
            if entry_id == "d3.mordred_3d":
                pytest.importorskip("mordred")
            est = estimate_selection([entry_id], 10)
            entry = est["entries"][0]
            assert entry["columns"] >= 1
            assert entry["itemsize_bytes"] in (1, 4, 8)

    def test_the_3d_and_solvation_families_declare_their_cost(self):
        shape = get_entry("d3.shape_3d")
        assert shape.cost == "expensive"
        assert "n_conformers" in shape.controls
        assert "EXPENSIVE" in shape.description
        mordred_3d = get_entry("d3.mordred_3d")
        assert mordred_3d.cost == "expensive"
        assert mordred_3d.missing_behavior == "nan"
        assert "n_conformers" in mordred_3d.controls
        assert "WHIM/RDF" in mordred_3d.description
        rism = get_entry("solv.rism_kh")
        assert rism.cost == "expensive"
        assert "EXPENSIVE" in rism.description

    def test_count_flavour_families_estimate_as_uint32(self):
        for entry_id in ("fp.estate", "fp.erg", "fp.fcfp_count"):
            est = estimate_selection([entry_id], 1)
            assert est["entries"][0]["itemsize_bytes"] == 4, entry_id

    def test_catalog_apply_routes_and_quick_fingerprint_controls(self):
        morgan = get_entry("fp.morgan").public()
        assert morgan["apply_route"] == "frames"
        assert morgan["compute_kind"] == "morgan"
        assert morgan["engine_family"] == "ecfp"
        feature = get_entry("fp.fcfp").public()
        assert feature["apply_route"] == "feature-frames"
        assert feature["engine_family"] == "fcfp"

        quick = resolve_catalog_apply_selection(
            [
                {
                    "id": "fp.morgan",
                    "params": {
                        "radius": 3,
                        "n_bits": 512,
                        "counts": True,
                        "chirality": True,
                    },
                }
            ],
            route="frames",
        )
        assert quick["kind"] == "morgan"
        assert quick["radius"] == 3
        assert quick["n_bits"] == 512
        assert quick["as_counts"] is True
        assert quick["include_chirality"] is True
        assert quick["catalog_selection"][0]["id"] == "fp.morgan"

    def test_catalog_feature_frame_selection_merges_only_compatible_controls(self):
        resolved = resolve_catalog_apply_selection(
            [
                {
                    "id": "fp.fcfp",
                    "params": {
                        "radius": 3,
                        "n_bits": 1024,
                        "chirality": True,
                    },
                },
                {"id": "fp.pattern", "params": {}},
            ],
            route="feature-frames",
        )
        assert resolved["families"] == ["fcfp", "pattern"]
        assert resolved["radius"] == 3
        assert resolved["n_bits"] == 1024
        assert resolved["include_chirality"] is True
        assert resolved["as_counts"] is False
        assert [entry["id"] for entry in resolved["catalog_selection"]] == [
            "fp.fcfp",
            "fp.pattern",
        ]

        with pytest.raises(DataValidationError, match="conflicting radius"):
            resolve_catalog_apply_selection(
                [
                    {"id": "fp.fcfp", "params": {"radius": 3}},
                    {"id": "fp.morgan_scaffold", "params": {"radius": 2}},
                ],
                route="feature-frames",
            )

    def test_catalog_routes_refuse_cross_engine_or_invalid_controls(self):
        with pytest.raises(DataValidationError, match="does not belong"):
            resolve_catalog_apply_selection(
                [{"id": "fp.fcfp", "params": {}}],
                route="frames",
            )
        with pytest.raises(DataValidationError, match="boolean"):
            resolve_catalog_apply_selection(
                [{"id": "fp.morgan", "params": {"chirality": 1}}],
                route="frames",
            )
        with pytest.raises(DataValidationError, match="integer"):
            resolve_catalog_apply_selection(
                [{"id": "fp.morgan", "params": {"radius": True}}],
                route="frames",
            )

    def test_the_new_filter_families_are_valid(self):
        for family in ("3d", "solvation"):
            entries = search_catalog(family=family)
            assert entries and all(e.family == family for e in entries)

    def test_unknown_family_is_still_a_typed_rejection(self):
        with pytest.raises(DataValidationError, match="family"):
            search_catalog(family="not_a_family")


# ------------------------------------------------------------ the route


class TestFeatureFramesRegister:
    """``POST /api/v1/chemistry/feature-frames/register``."""

    def test_exact_families_round_trip_with_provenance(self, client):
        ds = _upload_smiles(client)
        r = client.post(
            "/api/v1/chemistry/feature-frames/register",
            headers=auth_headers(),
            json={
                "dataset_id": ds["dataset_id"],
                "families": ["estate", "erg"],
                "mode": "sync",
            },
        )
        assert r.status_code == 200, r.text
        body = r.json()
        # 4 of 5 rows survive (the unparseable one is accounted)
        assert body["counts"]["n_rows"] == 5
        assert body["counts"]["n_kept"] == 4
        assert body["counts"]["n_rejected"] == 1
        assert body["rejected"][0]["row"] == 3
        assert body["rejected"][0]["input"] == "not-a-smiles"
        # the engine's own family accounting: fixed widths
        assert body["families_columns"] == {"estate": 79, "erg": 315}
        assert body["counts"]["n_features"] == 79 + 315
        # the derived dataset: source columns + the feature columns
        derived = body["dataset"]
        assert derived["derived"]["kind"] == "derived-feature-frame"
        assert derived["derived"]["families"] == ["estate", "erg"]
        assert derived["derived"]["source_dataset_id"] == ds["dataset_id"]
        assert derived["shape"][0] == 4
        assert derived["shape"][1] == 2 + 79 + 315  # smiles + y + features
        assert derived["columns"][:2] == ["smiles", "y"]
        assert "estate_bit_0" in derived["columns"]
        assert "erg_0" in derived["columns"]

    def test_the_morgan_knobs_reach_the_engine(self, client):
        ds = _upload_smiles(client)
        r = client.post(
            "/api/v1/chemistry/feature-frames/register",
            headers=auth_headers(),
            json={
                "dataset_id": ds["dataset_id"],
                "families": ["ecfp"],
                "morgan_bits": 512,
                "morgan_radius": 3,
                "mode": "sync",
            },
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["families_columns"] == {"ecfp": 512}
        assert body["dataset"]["derived"]["morgan_bits"] == 512
        assert body["dataset"]["derived"]["morgan_radius"] == 3

    def test_mordred_3d_registration_preserves_version_and_column_provenance(self, client):
        pytest.importorskip("mordred")
        from pharmaml.chem.features import mordred_3d_descriptor_names

        ds = _upload_smiles(
            client,
            rows=[("CCO", "1.5"), ("c1ccccc1", "2.5")],
        )
        response = client.post(
            "/api/v1/chemistry/feature-frames/register",
            headers=auth_headers(),
            json={
                "dataset_id": ds["dataset_id"],
                "families": ["mordred_3d"],
                "n_conformers": 2,
                "mode": "sync",
            },
        )
        assert response.status_code == 200, response.text
        body = response.json()
        width = len(mordred_3d_descriptor_names())
        assert width > 0
        assert body["families_columns"] == {"mordred_3d": width}
        derived = body["dataset"]["derived"]
        assert derived["mordred_version"] == "1.2.0"
        assert derived["mordred_3d_columns"] == width
        assert len(derived["mordred_3d_columns_sha256"]) == 64

    def test_unknown_family_is_a_typed_422_with_the_valid_list(self, client):
        ds = _upload_smiles(client)
        r = client.post(
            "/api/v1/chemistry/feature-frames/register",
            headers=auth_headers(),
            json={
                "dataset_id": ds["dataset_id"],
                "families": ["ecfp", "typo"],
                "mode": "sync",
            },
        )
        assert r.status_code == 422, r.text
        detail = r.json()["detail"]
        assert "typo" in detail
        assert "valid families" in detail
        assert "morgan_scaffold" in detail  # the parity families named

    def test_catalog_morgan_selection_uses_quick_fingerprint_registration(self, client):
        ds = _upload_smiles(client)
        selection = [
            {
                "id": "fp.morgan",
                "params": {
                    "radius": 3,
                    "n_bits": 512,
                    "counts": True,
                    "chirality": True,
                },
            }
        ]
        r = client.post(
            "/api/v1/chemistry/frames/register",
            headers=auth_headers(),
            json={
                "dataset_id": ds["dataset_id"],
                "column": "smiles",
                "featurization": "fingerprints",
                "kind": "morgan",
                "radius": 3,
                "n_bits": 512,
                "as_counts": True,
                "include_chirality": True,
                "catalog_selection": selection,
                "mode": "sync",
            },
        )
        assert r.status_code == 200, r.text
        body = r.json()
        derived = body["dataset"]["derived"]
        assert body["featurization"] == "fingerprints"
        assert derived["kind"] == "derived-fingerprints"
        assert derived["radius"] == 3
        assert derived["n_bits"] == 512
        assert derived["as_counts"] is True
        assert derived["include_chirality"] is True
        assert derived["catalog_selection"] == [
            {
                "id": "fp.morgan",
                "engine_family": "ecfp",
                "params": {
                    "radius": 3,
                    "n_bits": 512,
                    "counts": True,
                    "chirality": True,
                },
            }
        ]

    def test_catalog_fcfp_selection_registers_and_retains_provenance(self, client):
        ds = _upload_smiles(client)
        selection = [
            {
                "id": "fp.fcfp",
                "params": {
                    "radius": 3,
                    "n_bits": 512,
                    "chirality": True,
                },
            }
        ]
        r = client.post(
            "/api/v1/chemistry/feature-frames/register",
            headers=auth_headers(),
            json={
                "dataset_id": ds["dataset_id"],
                "families": ["fcfp"],
                "morgan_radius": 3,
                "morgan_bits": 512,
                "include_chirality": True,
                "catalog_selection": selection,
                "mode": "sync",
            },
        )
        assert r.status_code == 200, r.text
        body = r.json()
        derived = body["dataset"]["derived"]
        assert body["families_columns"] == {"fcfp": 512}
        assert derived["catalog_selection"] == [
            {
                "id": "fp.fcfp",
                "engine_family": "fcfp",
                "params": {
                    "radius": 3,
                    "n_bits": 512,
                    "chirality": True,
                },
            }
        ]

    def test_catalog_selection_rejects_mismatched_engine_parameters(self, client):
        ds = _upload_smiles(client)
        r = client.post(
            "/api/v1/chemistry/feature-frames/register",
            headers=auth_headers(),
            json={
                "dataset_id": ds["dataset_id"],
                "families": ["fcfp"],
                "morgan_radius": 2,
                "morgan_bits": 512,
                "include_chirality": True,
                "catalog_selection": [
                    {
                        "id": "fp.fcfp",
                        "params": {
                            "radius": 3,
                            "n_bits": 512,
                            "chirality": True,
                        },
                    }
                ],
                "mode": "sync",
            },
        )
        assert r.status_code == 422, r.text
        assert "does not match its catalog IDs" in r.json()["detail"]

    def test_unknown_dataset_is_a_404(self, client):
        r = client.post(
            "/api/v1/chemistry/feature-frames/register",
            headers=auth_headers(),
            json={"dataset_id": "no-such-id", "families": ["ecfp"]},
        )
        assert r.status_code == 404, r.text

    def test_bad_target_is_a_422(self, client):
        ds = _upload_smiles(client)
        r = client.post(
            "/api/v1/chemistry/feature-frames/register",
            headers=auth_headers(),
            json={
                "dataset_id": ds["dataset_id"],
                "families": ["maccs"],
                "target": "not_a_column",
                "mode": "sync",
            },
        )
        assert r.status_code == 422, r.text
        assert "not_a_column" in r.json()["detail"]

    def test_all_rows_rejected_is_an_honest_422(self, client):
        ds = _upload_smiles(
            client, rows=[("garbage", "1"), ("worse", "2")]
        )
        r = client.post(
            "/api/v1/chemistry/feature-frames/register",
            headers=auth_headers(),
            json={
                "dataset_id": ds["dataset_id"],
                "families": ["ecfp"],
                "mode": "sync",
            },
        )
        assert r.status_code == 422, r.text
        assert "no derived dataset" in r.json()["detail"]

    def test_the_job_mode_submits_a_managed_job(self, client):
        ds = _upload_smiles(client)
        r = client.post(
            "/api/v1/chemistry/feature-frames/register",
            headers=auth_headers(),
            json={
                "dataset_id": ds["dataset_id"],
                "families": ["estate"],
            },
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["mode"] == "job"
        assert body["job"]["operation"] == "chemistry.feature-frames.register"
        assert body["job"]["state"] in {"QUEUED", "RUNNING", "COMPLETED"}

    def test_bool_knobs_are_rejected(self, client):
        ds = _upload_smiles(client)
        r = client.post(
            "/api/v1/chemistry/feature-frames/register",
            headers=auth_headers(),
            json={
                "dataset_id": ds["dataset_id"],
                "families": ["ecfp"],
                "morgan_radius": True,
            },
        )
        assert r.status_code == 422, r.text

    def test_the_source_record_is_never_mutated(self, client):
        ds = _upload_smiles(client)
        before = dict(ds)
        r = client.post(
            "/api/v1/chemistry/feature-frames/register",
            headers=auth_headers(),
            json={
                "dataset_id": ds["dataset_id"],
                "families": ["layered", "pattern"],
                "mode": "sync",
            },
        )
        assert r.status_code == 200, r.text
        # the source record still lists its own shape (5 rows, 2 cols)
        got = client.get(
            f"/api/v1/datasets/{ds['dataset_id']}",
            headers=auth_headers(),
        )
        assert got.status_code == 200
        assert got.json()["shape"] == before["shape"]


# ------------------------------------------- part27 Phase 9: the estimate


class TestFeatureFramesEstimate:
    """``POST /api/v1/chemistry/feature-frames/estimate`` — the
    pre-run plan estimate (part27 Phase 9: family-aware control
    schemas, planned widths, honest memory arithmetic, no fabricated
    wall-clock)."""

    def test_widths_come_from_the_engine_plan(self, client):
        r = client.post(
            "/api/v1/chemistry/feature-frames/estimate",
            headers=auth_headers(),
            json={"families": ["estate", "erg", "maccs"], "n_rows": 7},
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["columns"] == 79 + 315 + 167
        assert body["families"]["estate"]["width"] == 79
        assert body["families"]["erg"]["columns_prefix"] == "erg_"
        assert body["n_rows"] == 7
        assert body["itemsize_bytes"] == 8
        assert body["estimated_bytes"] == (79 + 315 + 167) * 7 * 8
        assert "transient" in body["note"]

    def test_estimate_widths_match_a_real_compute(self, client):
        # the honest pin: the estimate and a REAL compute over the
        # same config must agree family-for-family (the plan is the
        # compute's own column builder, not an independent estimate).
        ds = _upload_smiles(client)
        families = ["estate", "maccs"]
        est = client.post(
            "/api/v1/chemistry/feature-frames/estimate",
            headers=auth_headers(),
            json={"families": families, "n_rows": 5},
        )
        assert est.status_code == 200, est.text
        run = client.post(
            "/api/v1/chemistry/feature-frames/register",
            headers=auth_headers(),
            json={"dataset_id": ds["dataset_id"], "families": families, "mode": "sync"},
        )
        assert run.status_code == 200, run.text
        planned = est.json()["families"]
        actual = run.json()["families_columns"]
        assert planned.keys() == actual.keys()
        for family in families:
            assert planned[family]["width"] == actual[family]

    def test_morgan_bits_drive_only_the_radius_families(self, client):
        base = client.post(
            "/api/v1/chemistry/feature-frames/estimate",
            headers=auth_headers(),
            json={"families": ["ecfp", "maccs"], "n_rows": 1},
        )
        assert base.status_code == 200
        narrow = client.post(
            "/api/v1/chemistry/feature-frames/estimate",
            headers=auth_headers(),
            json={
                "families": ["ecfp", "maccs"],
                "morgan_bits": 512,
                "n_rows": 1,
            },
        )
        assert narrow.status_code == 200
        assert base.json()["families"]["ecfp"]["width"] == 2048
        assert narrow.json()["families"]["ecfp"]["width"] == 512
        # the fixed-width family ignores the knob by the engine's design
        assert (
            narrow.json()["families"]["maccs"]["width"]
            == base.json()["families"]["maccs"]["width"]
            == 167
        )

    def test_the_control_schema_is_family_aware(self, client):
        r = client.post(
            "/api/v1/chemistry/feature-frames/estimate",
            headers=auth_headers(),
            json={"families": ["ecfp", "maccs", "shape_3d"], "n_rows": 1},
        )
        assert r.status_code == 200, r.text
        fam = r.json()["families"]
        assert set(fam["ecfp"]["controls"]) == {
            "as_counts", "include_chirality", "morgan_bits", "morgan_radius",
        }
        # fixed-width families consume NO knob
        assert fam["maccs"]["controls"] == []
        # n_conformers bounds only the 3D family
        assert fam["shape_3d"]["controls"] == ["n_conformers"]

    def test_the_3d_families_carry_the_honest_cost_class(self, client):
        r = client.post(
            "/api/v1/chemistry/feature-frames/estimate",
            headers=auth_headers(),
            json={"families": ["maccs", "shape_3d", "rism"], "n_rows": 1},
        )
        assert r.status_code == 200, r.text
        fam = r.json()["families"]
        assert fam["maccs"]["cost"] == "linear"
        assert fam["shape_3d"]["cost"] == "expensive_per_molecule"
        assert fam["rism"]["cost"] == "expensive_per_molecule"

    def test_mordred_3d_estimate_uses_installed_descriptor_inventory(self, client):
        pytest.importorskip("mordred")
        from pharmaml.chem.features import mordred_3d_descriptor_names

        r = client.post(
            "/api/v1/chemistry/feature-frames/estimate",
            headers=auth_headers(),
            json={"families": ["mordred_3d"], "n_rows": 20, "n_conformers": 2},
        )
        assert r.status_code == 200, r.text
        family = r.json()["families"]["mordred_3d"]
        assert family["width"] == len(mordred_3d_descriptor_names())
        assert family["controls"] == ["n_conformers"]
        assert family["cost"] == "expensive_per_molecule"
        assert r.json()["estimated_bytes"] == 213 * 20 * 8

    def test_unknown_family_is_a_typed_422_with_the_valid_list(self, client):
        r = client.post(
            "/api/v1/chemistry/feature-frames/estimate",
            headers=auth_headers(),
            json={"families": ["typo"], "n_rows": 1},
        )
        assert r.status_code == 422, r.text
        assert "valid families are" in r.json()["detail"]

    def test_bad_n_rows_is_a_422(self, client):
        r = client.post(
            "/api/v1/chemistry/feature-frames/estimate",
            headers=auth_headers(),
            json={"families": ["maccs"], "n_rows": 0},
        )
        assert r.status_code == 422, r.text

    def test_bool_knobs_are_rejected(self, client):
        r = client.post(
            "/api/v1/chemistry/feature-frames/estimate",
            headers=auth_headers(),
            json={"families": ["maccs"], "n_rows": 3, "morgan_bits": True},
        )
        assert r.status_code == 422, r.text


class TestFamilyFailuresAccounting:
    """part27 Phase 9 — the per-family honest failure counts ride the
    register answer and the derived-dataset provenance (the 3D
    convergence/failure counts, never silently absorbed)."""

    def test_healthy_compute_answers_zero_failures(self, client):
        ds = _upload_smiles(client)
        r = client.post(
            "/api/v1/chemistry/feature-frames/register",
            headers=auth_headers(),
            json={
                "dataset_id": ds["dataset_id"],
                "families": ["estate", "maccs"],
                "mode": "sync",
            },
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["families_failures"] == {"estate": 0, "maccs": 0}
        derived = body["dataset"]["derived"]
        assert derived["family_failures"] == {"estate": 0, "maccs": 0}

    def test_failed_3d_pipeline_counts_per_family(self, client, monkeypatch):
        from pharmaml.chem import descriptors as descriptors_module

        def broken(mol_h, n_conformers):  # pragma: no cover - stub
            raise ValueError("embedding exploded")

        monkeypatch.setattr(descriptors_module, "_shape_vector", broken)
        ds = _upload_smiles(client)
        r = client.post(
            "/api/v1/chemistry/feature-frames/register",
            headers=auth_headers(),
            json={
                "dataset_id": ds["dataset_id"],
                "families": ["maccs", "shape_3d"],
                "mode": "sync",
            },
        )
        assert r.status_code == 200, r.text
        body = r.json()
        # 4 kept rows: the 3D pipeline failed for every one of them
        # (the honest stub), the bit family stayed finite
        assert body["counts"]["n_kept"] == 4
        assert body["families_failures"] == {"maccs": 0, "shape_3d": 4}
        assert body["dataset"]["derived"]["family_failures"] == {
            "maccs": 0,
            "shape_3d": 4,
        }
