"""DOCK-1 (the roadmap's row 19) — the ``spacing`` lane of ``POST /api/v1/docking/dock``.

The AutoDock4 grid quantization the engine has ALWAYS carried
(``dock_smiles_array(..., spacing=0.375)``: the box is quantised to
``npts = round(size / spacing) + 1`` per axis) is now a request field,
forwarded verbatim — with **vina ignoring it stated, never silent**
(its box is sized in Å directly).

The honest clauses the roadmap pins:

* the request model accepts the field: a well-formed ``spacing``
  parses — on this host the answer is the engines catalog's OWN
  environmental boundary (the Windows PE engines are not launchable
  on Linux), which fires BEFORE any engine work: the request reached
  the pre-flight, never a schema refusal;
* the bounds mirror the engine's own finite-and-positive validation
  with the route's sanity cap (``gt=0.0, le=2.0``): zero and
  over-cap are honest 422s;
* the documented npts arithmetic, fixture-pinned at the engine's own
  level (no binaries needed — the GridBox fencepost is pure logic):
  the 22.5 Å box at 0.375 quantises to ``npts = 61`` and at 0.75 to
  ``npts = 31`` (the DOCUMENTED difference the roadmap's acceptance
  names), and the (npts - 1) * spacing span round-trips exactly —
  while a non-divisible size (20.0 Å at 0.375) leaves the honest
  quantization gap (19.875 Å, the engine's own docstring warning).
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app
from pharmaml.docking.preparation import GridBox

TEST_TOKEN = "test-session-token-0123456789"

#: the engine's own documented formula (``smiles_docking.py``'s
#: autodock branch): npts = max(4, round(size / spacing) + 1) per axis
def _npts(edge: float, spacing: float) -> int:
    return max(4, round(edge / spacing) + 1)


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


def _dock(client, **overrides) -> object:
    body = {
        "smiles": ["CCO"],
        "receptor_pdbqt": "REMARK 2 ACCEPTED by AutoDock\nROOT\nENDROOT\nTER\nEND",
        "mode": "sync",
    }
    body.update(overrides)
    return client.post(
        "/api/v1/docking/dock", headers=auth_headers(), json=body
    )


def test_the_request_model_accepts_the_spacing_field(client):
    # a well-formed spacing parses: the request REACHES the engine.
    # The honest answer is the host's own boundary: on hosts where the
    # bundled Windows engines cannot launch (the Linux gates), the
    # engines catalog's own environmental 422 -- never a schema
    # refusal; where they CAN launch (the Windows release runner),
    # the request runs the real engine over this route test's
    # placeholder receptor -- a row-level engine failure, the
    # placeholder has no atom records for a real docking
    r = _dock(client, spacing=0.75)
    assert r.status_code in (200, 422), r.text
    if r.status_code == 422:
        assert "docking engine unavailable" in r.json()["detail"]
    else:
        body = r.json()
        assert body["n_ligands"] == 1
        assert body["rows"][0]["ok"] is False
        assert body["rows"][0]["error"]
    # the default lane is unchanged (0.375 = AutoDock's own default)
    r = _dock(client)
    assert r.status_code in (200, 422)
    if r.status_code == 422:
        assert "docking engine unavailable" in r.json()["detail"]
    else:
        assert r.json()["n_ligands"] == 1


def test_the_bounds_mirror_the_engine_own_validation(client):
    # the engine's own validation is finite-and-positive; the route
    # mirrors it with the sanity cap — zero and over-cap are 422s
    r = _dock(client, spacing=0.0)
    assert r.status_code == 422
    r = _dock(client, spacing=-0.5)
    assert r.status_code == 422
    r = _dock(client, spacing=2.5)
    assert r.status_code == 422


def test_the_documented_npts_arithmetic_fixture_pinned():
    # the roadmap's own acceptance: spacing 0.375 vs 0.75 yields the
    # DOCUMENTED different npts on the AutoDock4 campaign path — the
    # engine's own formula, fixture-pinned (no binaries needed)
    assert _npts(22.5, 0.375) == 61
    assert _npts(22.5, 0.75) == 31
    assert _npts(22.5, 0.375) != _npts(22.5, 0.75)

    # the GridBox fencepost round-trips the span exactly: AutoDock's
    # grid box covers (npts - 1) * spacing per axis
    box_375 = GridBox(
        center_x=0.0, center_y=0.0, center_z=0.0,
        npts=(61, 61, 61), spacing=0.375,
    )
    assert box_375.size == (22.5, 22.5, 22.5)
    box_75 = GridBox(
        center_x=0.0, center_y=0.0, center_z=0.0,
        npts=(31, 31, 31), spacing=0.75,
    )
    assert box_75.size == (22.5, 22.5, 22.5)

    # the honest quantization gap the engine's own docstring warns
    # about: a non-divisible size leaves AutoGrid's span ≠ the
    # requested size (20.0 Å at 0.375 -> npts 54 -> span 19.875)
    npts_20 = _npts(20.0, 0.375)
    assert npts_20 == 54
    assert (npts_20 - 1) * 0.375 == pytest.approx(19.875)

    # the minimum-4 rule the engine's own formula carries
    assert _npts(0.5, 0.375) == 4
