"""MD-5 (the roadmap's row 41) — the real trajectory file ingestion
lane over ``POST /api/v1/md/load``.

``pharmaml.md.readers`` decodes ``.xtc`` / ``.dcd`` / multi-model
``.pdb`` files through the OPTIONAL ``MDAnalysis`` wheel into the same
in-memory ``Trajectory`` the synthetic demo feeds — while
``routes/md.py`` previously accepted only the seeded generator, inline
coordinate stacks, and pasted ``.xvg`` text (its own docstring said
"no file dependencies for the demo path", the acknowledged gap).

The roadmap's own acceptance clauses:

* the dependency-gated test (executed in the full environment, skipped
  with the reason when the wheel is absent): the shipped
  ``tests/data/1crn.pdb`` loads, the atom count matches (crambin's
  327), and the RMSD-to-first-frame metric runs over the decoded
  trajectory; the session store hands the SAME trajectory to the
  hbond lane via ``source: "session"``;
* the honest-degrade lane pinned: without the wheel the route answers
  the 422 with the pip hint (never a silent 500);
* the upload cap enforced (the datasets lane's own 64 MiB rule) and
  the extension whitelist (415) / file-pair rules (422) pinned.
"""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app
from pharmaml.md.readers import mdanalysis_available

TEST_TOKEN = "test-session-token-0123456789"

REPO_ROOT = Path(__file__).resolve().parents[2]
CRN_PDB = REPO_ROOT / "tests" / "data" / "1crn.pdb"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


# ---------------------------------------------------------------------------
# the honest-degrade lane (executed whenever the wheel is absent)
# ---------------------------------------------------------------------------

def test_absent_wheel_is_the_honest_422(client, monkeypatch) -> None:
    monkeypatch.setattr(
        "pharmaml.api.routes.md.mdanalysis_available", lambda: False
    )
    response = client.post(
        "/api/v1/md/load",
        files={"topology": ("protein.pdb", b"ATOM      1  N   ...")},
        headers=auth_headers(),
    )
    assert response.status_code == 422, response.text
    detail = response.json()["detail"]
    assert "MDAnalysis is required" in detail
    assert "pip install MDAnalysis" in detail
    assert "/api/v1/system/diagnostics" in detail


# ---------------------------------------------------------------------------
# the upload rules (cap / whitelist / file-pair), wheel-independent
# ---------------------------------------------------------------------------

def test_upload_cap_enforced(client, monkeypatch) -> None:
    monkeypatch.setattr(
        "pharmaml.api.routes.md.MAX_UPLOAD_BYTES", 64
    )
    payload = b"ATOM      1  N   MET     1      " * 8  # 224 bytes
    response = client.post(
        "/api/v1/md/load",
        files={"topology": ("protein.pdb", payload)},
        headers=auth_headers(),
    )
    assert response.status_code == 413, response.text
    assert "byte session cap" in response.json()["detail"]


def test_unknown_extension_is_415(client) -> None:
    response = client.post(
        "/api/v1/md/load",
        files={"topology": ("protein.txt", b"hello")},
        headers=auth_headers(),
    )
    assert response.status_code == 415, response.text
    assert "Unsupported trajectory file type" in response.json()["detail"]


def test_xtc_without_topology_is_422(client) -> None:
    response = client.post(
        "/api/v1/md/load",
        files={"trajectory": ("run.xtc", b"\x00" * 64)},
        headers=auth_headers(),
    )
    assert response.status_code == 422, response.text
    assert "needs its topology file" in response.json()["detail"]


def test_no_file_is_422(client) -> None:
    response = client.post("/api/v1/md/load", headers=auth_headers())
    assert response.status_code == 422, response.text


# ---------------------------------------------------------------------------
# the dependency-gated full-environment lane
# ---------------------------------------------------------------------------

@pytest.mark.skipif(
    not mdanalysis_available(),
    reason="the optional MDAnalysis wheel is absent — the honest-degrade "
    "lanes above still pin the route's behaviour",
)
def test_1crn_pdb_loads_and_feeds_the_metric_bundle(client) -> None:
    data = CRN_PDB.read_bytes()
    response = client.post(
        "/api/v1/md/load",
        files={"topology": ("1crn.pdb", data)},
        headers=auth_headers(),
    )
    assert response.status_code == 200, response.text
    body = response.json()
    # crambin's exact atom count
    assert body["meta"]["n_atoms"] == 327
    assert body["meta"]["n_frames"] >= 1
    assert body["trajectory_id"].startswith("mdtraj-")
    # the REAL metric bundle rides the answer (the same keys the
    # analyze route serves)
    for key in ("rmsd", "radius_of_gyration", "n_frames"):
        assert key in body, key
    # the RMSD-to-first-frame lane runs over the decoded coordinates
    assert body["rmsd"][0] == pytest.approx(0.0, abs=1e-9)
    return body


@pytest.mark.skipif(
    not mdanalysis_available(),
    reason="the optional MDAnalysis wheel is absent",
)
def test_session_source_feeds_the_hbond_lane(client) -> None:
    body = test_1crn_pdb_loads_and_feeds_the_metric_bundle(client)
    trajectory_id = body["trajectory_id"]
    # crambin: residue 1 (MET 1) N/CA and the backbone O of residue 2 —
    # the lane's own 422s would fire for out-of-range indices, so the
    # in-range selections prove the session trajectory really arrived
    response = client.post(
        "/api/v1/md/hbond",
        json={
            "source": "session",
            "trajectory_id": trajectory_id,
            "donors": [{"donor": 0, "hydrogen": 1}],
            "acceptors": [2],
        },
        headers=auth_headers(),
    )
    assert response.status_code == 200, response.text
    # the hbond lane really ran over the SESSION trajectory (its
    # timeline block carries the one-frame series)
    assert isinstance(response.json()["hbond"]["timeline"], list)
    # unknown id -> the honest 404
    missing = client.post(
        "/api/v1/md/hbond",
        json={
            "source": "session",
            "trajectory_id": "mdtraj-does-not-exist",
            "donors": [{"donor": 0, "hydrogen": 1}],
            "acceptors": [2],
        },
        headers=auth_headers(),
    )
    assert missing.status_code == 404
    assert "Unknown trajectory_id." in missing.json()["detail"]
    # session without the id -> the route's own 422
    no_id = client.post(
        "/api/v1/md/hbond",
        json={
            "source": "session",
            "donors": [{"donor": 0, "hydrogen": 1}],
            "acceptors": [2],
        },
        headers=auth_headers(),
    )
    assert no_id.status_code == 422
    assert "needs trajectory_id" in no_id.json()["detail"]


@pytest.mark.skipif(
    not mdanalysis_available(),
    reason="the optional MDAnalysis wheel is absent",
)
def test_broken_pdb_content_is_the_readers_own_error(client) -> None:
    response = client.post(
        "/api/v1/md/load",
        files={"topology": ("broken.pdb", b"this is not a pdb file\n")},
        headers=auth_headers(),
    )
    assert response.status_code == 422, response.text
    # the reader surfaces MDAnalysis' own refusal (the verbatim-message
    # clause), not a bare 500
    assert "MDAnalysis" in response.json()["detail"] or "refused" in (
        response.json()["detail"]
    )


@pytest.mark.skipif(
    not mdanalysis_available(),
    reason="the optional MDAnalysis wheel is absent — the honest-degrade "
    "lanes above still pin the route's behaviour",
)
def test_load_answer_carries_the_time_axis_and_units(client) -> None:
    """part23 §3.2 — the time axis + unit metadata over the DECODED
    frames: first/last/dt in ps, coordinates in angstrom, and the
    honest shape for whatever the reader actually produced."""
    data = CRN_PDB.read_bytes()
    response = client.post(
        "/api/v1/md/load",
        files={"topology": ("1crn.pdb", data)},
        headers=auth_headers(),
    )
    assert response.status_code == 200, response.text
    body = response.json()
    axis = body["time_axis"]
    assert axis is not None
    assert axis["n"] == body["meta"]["n_frames"]
    assert axis["last"] >= axis["first"]
    if axis["n"] > 1:
        assert axis["dt"] is not None and axis["dt"] > 0
    else:
        # a single-frame topology load has no spacing to report
        assert axis["dt"] is None
    assert axis["units"] == "ps"
    assert body["units"] == {"coordinates": "angstrom", "time": "ps"}


@pytest.mark.skipif(
    not mdanalysis_available(),
    reason="the optional MDAnalysis wheel is absent",
)
def test_load_preserves_the_sources_as_md_source_artifacts(client) -> None:
    """part27 Phase 12 (r672) — the uploaded ORIGINALS register as the
    session's own ``kind="md-source"`` artifacts, linked to the
    trajectory record that owns them (digest-verified, role-tagged)."""
    data = CRN_PDB.read_bytes()
    response = client.post(
        "/api/v1/md/load",
        files={"topology": ("1crn.pdb", data)},
        headers=auth_headers(),
    )
    assert response.status_code == 200, response.text
    body = response.json()
    sources = body["source_artifacts"]
    assert "topology" in sources
    top = sources["topology"]
    assert top["filename"] == "1crn.pdb"
    assert top["content_type"] == "chemical/x-pdb"
    assert top["kind"] == "md-source"
    assert top["meta"]["role"] == "topology"
    assert top["meta"]["size_bytes"] == len(data)
    assert top["meta"]["trajectory_id"] == body["trajectory_id"]
    # the digest the store computes rides the artifact's own view
    assert top["sha256"] is not None and len(top["sha256"]) == 64
    # the artifact listing carries the preserved source (one row here:
    # a self-contained multi-model pdb has no separate trajectory part)
    listing = client.get("/api/v1/artifacts", headers=auth_headers())
    kinds = [row["kind"] for row in listing.json()["artifacts"]]
    assert kinds.count("md-source") == 1
