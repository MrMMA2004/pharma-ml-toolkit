"""MD-3 (the roadmap's row 34) — the collective-variables lane over
``POST /api/v1/md/cv``.

``pharmaml.md.cv`` implements the PLUMED-style CVs (``DISTANCE`` /
``ANGLE`` / ``DIHEDRAL`` / ``COORDINATION`` / ``RMSD`` / ``GYRATION``),
the ``CVTable`` collector and ``parse_plumed_cvs`` (the ``plumed.dat``
mini-parser), tested in-tree (``tests/test_md_cv.py``) — served by no
route until this lane.

The roadmap's own acceptance clauses:

* a distance CV over the synthetic trajectory equals the direct
  pairwise computation on a frame (the fail-first equality);
* malformed PLUMED definition -> the engine's own error surfaced.
"""

from __future__ import annotations

import math

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app
from pharmaml.md.trajectory import synthetic_trajectory

TEST_TOKEN = "test-session-token-0123456789"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


def _cv(client, **body):
    return client.post("/api/v1/md/cv", headers=auth_headers(), json=body)


class TestTheFailFirstEquality:

    def test_distance_cv_equals_the_direct_pairwise_computation(self, client):
        """The roadmap's own clause: the CV the route answers over the
        seeded synthetic trajectory equals the plain pairwise distance
        computed directly on a frame — fail-first (a route that
        re-indexed or re-scaled the atoms would fail it)."""
        r = _cv(
            client,
            source="synthetic",
            n_frames=20,
            seed=0,
            definitions="d: DISTANCE ATOMS=1,4",
        )
        assert r.status_code == 200, r.text
        payload = r.json()
        assert payload["definitions_mode"] == "plumed"
        assert payload["table"]["names"] == ["d"]
        assert payload["n_cvs"] == 1
        # the direct pairwise computation over the SAME trajectory
        traj = synthetic_trajectory(n_frames=20, seed=0)
        frame = traj.coords[7]
        import numpy as np

        direct = float(
            np.linalg.norm(frame[0] - frame[3])
        )  # PLUMED 1,4 -> toolkit 0,3
        answered = payload["table"]["series"][7][0]
        assert answered == pytest.approx(direct, abs=1e-9)
        # the stats row agrees with the series itself
        import numpy as _np

        series = [row[0] for row in payload["table"]["series"]]
        stats = payload["stats"]["d"]
        assert stats["mean"] == pytest.approx(float(_np.mean(series)))
        assert stats["min"] == pytest.approx(min(series))
        assert stats["max"] == pytest.approx(max(series))

    def test_the_colvar_text_is_the_engines_own(self, client):
        """The COLVAR text rides the answer — PLUMED's own ``#! FIELDS``
        header + one row per frame, six decimals, time first."""
        r = _cv(
            client,
            source="synthetic",
            n_frames=4,
            seed=1,
            definitions="d: DISTANCE ATOMS=1,2",
        )
        assert r.status_code == 200, r.text
        colvar = r.json()["colvar"]
        lines = colvar.strip().splitlines()
        assert lines[0] == "#! FIELDS time d"
        assert len(lines) == 5
        first = [float(cell) for cell in lines[1].split()]
        assert first[0] == 0.0
        assert first[1] == pytest.approx(r.json()["table"]["series"][0][0], abs=1e-6)


class TestTheStructuredSpecsLane:

    def test_specs_compute_the_same_cv_zero_based(self, client):
        """The structured lane speaks the toolkit's own 0-based indices
        (the PLUMED paste lane is 1-based — an honest, documented
        difference): the same two atoms answer the same series."""
        frames = [
            [[0.0, 0.0, 0.0], [3.0, 0.0, 0.0], [0.0, 4.0, 0.0]]
            for _ in range(2)
        ]
        r_paste = _cv(
            client,
            source="inline",
            coords=frames,
            definitions="d: DISTANCE ATOMS=1,2",
        )
        r_specs = _cv(
            client,
            source="inline",
            coords=frames,
            specs=[{"name": "d", "action": "DISTANCE", "atoms": [0, 1]}],
        )
        assert r_paste.status_code == 200 and r_specs.status_code == 200
        assert r_specs.json()["definitions_mode"] == "structured"
        assert (
            r_paste.json()["table"]["series"]
            == r_specs.json()["table"]["series"]
        )
        assert r_paste.json()["colvar"] == r_specs.json()["colvar"]

    def test_every_action_computes_over_the_specs_lane(self, client):
        """All six of the engine's own actions ride the structured lane
        over one small trajectory; the engine's own validations run."""
        import numpy as np

        rng = np.random.default_rng(7)
        frames = rng.uniform(0.0, 6.0, size=(6, 10, 3)).tolist()
        specs = [
            {"name": "d", "action": "DISTANCE", "atoms": [0, 1]},
            {"name": "theta", "action": "ANGLE", "atoms": [0, 1, 2]},
            {"name": "phi", "action": "DIHEDRAL", "atoms": [0, 1, 2, 3]},
            {
                "name": "cn", "action": "COORDINATION",
                "group_a": [0, 1], "group_b": [2, 3], "r_0": 4.0,
            },
            {"name": "r", "action": "RMSD", "atoms": [0, 1, 2]},
            {"name": "rg", "action": "GYRATION", "atoms": list(range(10))},
        ]
        r = _cv(client, source="inline", coords=frames, specs=specs)
        assert r.status_code == 200, r.text
        payload = r.json()
        assert payload["n_cvs"] == 6
        assert payload["table"]["names"] == ["d", "theta", "phi", "cn", "r", "rg"]
        # every series is frame-long and finite
        assert all(
            len(row) == 6 and all(math.isfinite(v) for v in row)
            for row in payload["table"]["series"]
        )
        # RMSD against the trajectory's own first frame: frame 0 is 0
        assert payload["table"]["series"][0][4] == pytest.approx(0.0, abs=1e-9)

    def test_coordination_spec_without_r0_is_the_engines_own_422(self, client):
        frames = [
            [[0.0, 0.0, 0.0], [3.0, 0.0, 0.0], [0.0, 4.0, 0.0]]
            for _ in range(2)
        ]
        r = _cv(
            client,
            source="inline",
            coords=frames,
            specs=[{"name": "cn", "action": "COORDINATION", "group_a": [0], "group_b": [1]}],
        )
        assert r.status_code == 422
        assert "COORDINATION needs group_a, group_b and r_0" in r.json()["detail"]

    def test_out_of_range_atom_is_the_engines_own_422(self, client):
        frames = [[[0.0, 0.0, 0.0], [3.0, 0.0, 0.0]]]
        r = _cv(
            client,
            source="inline",
            coords=frames,
            specs=[{"name": "d", "action": "DISTANCE", "atoms": [0, 9]}],
        )
        assert r.status_code == 422
        assert "out of range" in r.json()["detail"]

    def test_duplicate_cv_names_are_the_engines_own_422(self, client):
        frames = [[[0.0, 0.0, 0.0], [3.0, 0.0, 0.0]]]
        r = _cv(
            client,
            source="inline",
            coords=frames,
            specs=[
                {"name": "d", "action": "DISTANCE", "atoms": [0, 1]},
                {"name": "d", "action": "DISTANCE", "atoms": [0, 1]},
            ],
        )
        assert r.status_code == 422
        assert "duplicate CV labels" in r.json()["detail"]


class TestHonestRefusals:

    def test_both_definitions_and_specs_422(self, client):
        frames = [[[0.0, 0.0, 0.0], [3.0, 0.0, 0.0]]]
        r = _cv(
            client,
            source="inline",
            coords=frames,
            definitions="d: DISTANCE ATOMS=1,2",
            specs=[{"name": "d", "action": "DISTANCE", "atoms": [0, 1]}],
        )
        assert r.status_code == 422
        assert "not both" in r.json()["detail"]

    def test_neither_definitions_nor_specs_422(self, client):
        frames = [[[0.0, 0.0, 0.0], [3.0, 0.0, 0.0]]]
        r = _cv(client, source="inline", coords=frames)
        assert r.status_code == 422
        assert "either" in r.json()["detail"]

    def test_malformed_plumed_definition_surfaces_the_engines_own_error(self, client):
        """The roadmap's own clause: the engine's own error rides the
        422 verbatim — never a route-side paraphrase."""
        frames = [[[0.0, 0.0, 0.0], [3.0, 0.0, 0.0]]]
        r = _cv(
            client,
            source="inline",
            coords=frames,
            definitions="d: DISTANCE ATOMS=1",  # one atom, not two
        )
        assert r.status_code == 422
        assert "DISTANCE needs exactly 2 atoms" in r.json()["detail"]

    def test_unsupported_action_surfaces_the_engines_own_vocabulary(self, client):
        frames = [[[0.0, 0.0, 0.0], [3.0, 0.0, 0.0]]]
        r = _cv(
            client,
            source="inline",
            coords=frames,
            definitions="d: MATHEVAL ARG=d FUNC=x",
        )
        assert r.status_code == 422
        assert "unsupported action" in r.json()["detail"]
        assert "COORDINATION" in r.json()["detail"]  # the engine's own list

    def test_synthetic_source_refuses_coords(self, client):
        r = _cv(
            client,
            source="synthetic",
            coords=[[[0.0, 0.0, 0.0], [1.0, 0.0, 0.0]]],
            definitions="d: DISTANCE ATOMS=1,2",
        )
        assert r.status_code == 422
        assert "do not" in r.json()["detail"]

    def test_inline_source_without_coords_422(self, client):
        r = _cv(client, source="inline", definitions="d: DISTANCE ATOMS=1,2")
        assert r.status_code == 422
        assert "coords" in r.json()["detail"]


class TestCatalog:

    def test_catalog_names_the_cv_lane(self, client):
        r = client.get("/api/v1/md/catalog", headers=auth_headers())
        assert r.status_code == 200
        groups = r.json()["groups"]
        cvs = next(g for g in groups if g["group"] == "collective-variables")
        assert "/cv" in cvs["routes"]
        assert "pharmaml.md.cv" in cvs["backend"]
