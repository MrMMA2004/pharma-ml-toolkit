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
  over the REAL 20-family engine: exact-family selection, the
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
            "solv.rism_kh",
        }
        by_id = {e.id for e in search_catalog()}
        assert expected <= by_id

    def test_estimates_answer_for_every_new_family(self):
        for entry_id in ENGINE_FAMILIES:
            if entry_id in {"fp.morgan", "fp.rdkit", "fp.avalon"}:
                continue  # the quick-lane entries, covered elsewhere
            est = estimate_selection([entry_id], 10)
            entry = est["entries"][0]
            assert entry["columns"] >= 1
            assert entry["itemsize_bytes"] in (1, 4, 8)

    def test_the_3d_and_solvation_families_declare_their_cost(self):
        shape = get_entry("d3.shape_3d")
        assert shape.cost == "expensive"
        assert "n_conformers" in shape.controls
        assert "EXPENSIVE" in shape.description
        rism = get_entry("solv.rism_kh")
        assert rism.cost == "expensive"
        assert "EXPENSIVE" in rism.description

    def test_count_flavour_families_estimate_as_uint32(self):
        for entry_id in ("fp.estate", "fp.erg", "fp.fcfp_count"):
            est = estimate_selection([entry_id], 1)
            assert est["entries"][0]["itemsize_bytes"] == 4, entry_id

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
