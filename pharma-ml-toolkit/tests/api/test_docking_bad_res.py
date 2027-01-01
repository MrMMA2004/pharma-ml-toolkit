"""part25 Phase 5 -- the ``allow_bad_res`` lane of the receptor API.

``POST /api/v1/docking/receptor/prepare`` with the pdb (Meeko) format:
the strict default refuses broken residues by name (a typed 422); the
opt-in flag removes them with the full audit; a removal near the
caller's ``binding_site`` is refused again until ``confirm_bad_res``
is sent; the artifact carries the removal provenance.  The import
lane's multipart twin rides the same opt-in.
"""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

pytest.importorskip("rdkit")
pytest.importorskip("meeko")

TEST_TOKEN = "test-session-token-0123456789"
CRAMBIN_PDB = Path(__file__).resolve().parent.parent / "data" / "1crn.pdb"

BROKEN_IDS = ["A:972", "A:973", "A:976", "A:992", "A:1014"]


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def _broken_crambin_text() -> tuple[str, dict[str, tuple[float, float, float]]]:
    """1CRN with five truncated + renumbered residues (the engine test's
    own fixture logic, inline for the API lane)."""
    from pharmaml.docking.receptor import _parse_resseq_key

    atoms = [
        line
        for line in CRAMBIN_PDB.read_text().splitlines()
        if line.startswith(("ATOM", "HETATM"))
    ]
    groups: dict[tuple[str, str, str], list[str]] = {}
    order: list[tuple[str, str, str]] = []
    for line in atoms:
        key = _parse_resseq_key(line)
        if key not in groups:
            groups[key] = []
            order.append(key)
        groups[key].append(line)
    keep_counts = [1, 1, 3, 3, 3]
    out: list[str] = []
    centroids: dict[str, tuple[float, float, float]] = {}
    for index, key in enumerate(order):
        records = groups[key]
        if index < 5:
            resseq = [972, 973, 976, 992, 1014][index]
            kept = records[: keep_counts[index]]
            for line in kept:
                out.append(line[:22] + f"{resseq:4d}" + line[26:])
            pts = [(float(l[30:38]), float(l[38:46]), float(l[46:54])) for l in kept]
            centroids[f"A:{resseq}"] = tuple(  # type: ignore[assignment]
                sum(c) / len(c) for c in zip(*pts)
            )
        else:
            out.extend(records)
    return "\n".join(out) + "\nTER\nEND\n", centroids


def auth():
    return {"X-Session-Token": TEST_TOKEN}


def prepare(client: TestClient, **extra) -> object:
    text, _ = _broken_crambin_text()
    body = {
        "pdbqt_text": text,
        "format": "pdb",
        "filename": "broken.pdb",
    }
    body.update(extra)
    return client.post(
        "/api/v1/docking/receptor/prepare", json=body, headers=auth()
    )


class TestStrictDefault:
    def test_the_pdb_lane_refuses_by_default_naming_the_residues(self, client):
        response = prepare(client)
        assert response.status_code == 422
        detail = json.dumps(response.json()["detail"])
        for rid in BROKEN_IDS:
            assert rid in detail

    def test_the_request_defaults_allow_bad_res_off(self, client):
        """The schema itself: the field exists, defaults False (part25
        Phase 5's opt-in rule)."""
        from pharmaml.api.routes.docking import ReceptorPrepareRequest

        model = ReceptorPrepareRequest.model_fields["allow_bad_res"]
        assert model.default is False
        confirm = ReceptorPrepareRequest.model_fields["confirm_bad_res"]
        assert confirm.default is False


class TestOptInRemoval:
    def test_allow_bad_res_removes_with_the_full_audit(self, client):
        response = prepare(client, allow_bad_res=True)
        assert response.status_code == 200, response.text
        body = response.json()
        report = body["report"]
        assert report["bad_residue_ids"] == BROKEN_IDS
        assert report["bad_residue_atoms"] == {
            "A:972": 1, "A:973": 1, "A:976": 3, "A:992": 3, "A:1014": 3,
        }
        assert report["bad_residues_near_site"] == []
        assert body["artifact"]["filename"] == "receptor-clean.pdbqt"

    def test_the_artifact_carries_the_removal_provenance(self, client):
        response = prepare(client, allow_bad_res=True)
        meta = response.json()["artifact"]["meta"]
        assert meta["allow_bad_res"] is True
        assert meta["bad_residue_ids"] == BROKEN_IDS
        assert meta["bad_residue_atoms"]["A:976"] == 3
        assert meta["bad_residues_near_site"] == []
        assert meta["source"] == "broken.pdb"

    def test_no_removal_leaves_the_provenance_fields_empty(self, client):

        text = CRAMBIN_PDB.read_text()
        response = client.post(
            "/api/v1/docking/receptor/prepare",
            json={"pdbqt_text": text, "format": "pdb", "filename": "clean.pdb",
                  "allow_bad_res": True},
            headers=auth(),
        )
        assert response.status_code == 200, response.text
        report = response.json()["report"]
        assert report["bad_residue_ids"] == []
        assert report["bad_residues_removed"] == 0


class TestBindingSiteConfirmation:
    def test_near_site_removal_is_refused_until_confirmed(self, client):
        _, centroids = _broken_crambin_text()
        cx, cy, cz = centroids["A:972"]
        site = {"center": [cx, cy, cz], "radius": 1.5}
        refused = prepare(client, allow_bad_res=True, binding_site=site)
        assert refused.status_code == 422
        detail = refused.json()["detail"]
        assert isinstance(detail, dict)
        assert detail["confirmation_required"] is True
        assert "A:972" in detail["near_residues"]
        assert "A:1014" not in detail["near_residues"]
        assert detail["removed_residues"] == BROKEN_IDS
        assert detail["removed_atom_counts"]["A:976"] == 3

        accepted = prepare(
            client, allow_bad_res=True, binding_site=site, confirm_bad_res=True
        )
        assert accepted.status_code == 200, accepted.text
        report = accepted.json()["report"]
        assert "A:972" in report["bad_residues_near_site"]
        assert any(n.startswith("WARNING") for n in report["notes"])

    def test_far_site_never_asks_for_confirmation(self, client):
        response = prepare(
            client,
            allow_bad_res=True,
            binding_site={"center": [999.0, 999.0, 999.0], "radius": 10.0},
        )
        assert response.status_code == 200, response.text

    @pytest.mark.parametrize(
        "site",
        [
            {"center": [1.0, 2.0], "radius": 5.0},   # wrong arity
            {"center": [1.0, 2.0, 3.0], "radius": 0},  # zero radius
            {"center": [1.0, 2.0, 3.0], "radius": -1.0},  # negative
        ],
    )
    def test_invalid_sites_are_schema_refusals(self, client, site):
        response = prepare(client, allow_bad_res=True, binding_site=site)
        assert response.status_code == 422
        assert "confirmation_required" not in response.text

    def test_confirmation_without_a_site_is_ignored(self, client):
        response = prepare(client, allow_bad_res=True, confirm_bad_res=True)
        assert response.status_code == 200, response.text


class TestImportLane:
    def test_the_import_lane_rides_the_same_opt_in(self, client):
        text, _ = _broken_crambin_text()
        # strict: the multipart lane refuses the same broken residues
        strict = client.post(
            "/api/v1/docking/import",
            files={"receptor": ("broken.pdb", text.encode("utf-8"), "text/plain")},
            headers=auth(),
        )
        assert strict.status_code == 422
        for rid in BROKEN_IDS:
            assert rid in json.dumps(strict.json()["detail"])

        opted_in = client.post(
            "/api/v1/docking/import",
            files={"receptor": ("broken.pdb", text.encode("utf-8"), "text/plain")},
            data={"allow_bad_res": "true"},
            headers=auth(),
        )
        assert opted_in.status_code == 200, opted_in.text
        report = opted_in.json()["receptor"]["report"]
        assert report["bad_residue_ids"] == BROKEN_IDS
        assert report["bad_residue_atoms"]["A:992"] == 3

    def test_the_import_lane_defaults_off(self, client):
        # FastAPI reflects the Form default into the signature default
        import inspect

        from pharmaml.api.routes.docking import import_structures

        default = inspect.signature(import_structures).parameters["allow_bad_res"].default
        # a Form(False) instance whose .default carries the False value
        assert getattr(default, "default", default) is False
