"""MD-4 (the roadmap's row 35) — the RDF and dihedral distribution
lanes over ``POST /api/v1/md/analyze`` (and the study job's own
``include`` selection).

``md/metrics.py`` exports ``radial_distribution_function`` (g(r) with
the ideal-gas normalization) and ``dihedral`` in its ``__all__`` —
both unreachable from the served bundle until the ``include`` lane.
Absent/None include keeps the answer byte-identical to the pre-MD-4
bundle (the roadmap's own regression clause).

The roadmap's own acceptance clauses:

* uniform random coordinates -> flat g(r) within tolerance
  (fail-first);
* include-flag absent -> byte-identical response today (regression).
"""

from __future__ import annotations

import numpy as np
import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "test-session-token-0123456789"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


def _analyze(client, **body):
    return client.post("/api/v1/md/analyze", headers=auth_headers(), json=body)


def _uniform_frames(*, n_frames=24, n_atoms=300, side=3.0, seed=3):
    """Uniform random coordinates in a 3 A-side box — the flat-g(r)
    fixture.  The engine's own finite-system convention normalizes by
    the ideal-gas expectation at the density n_b / (4/3*pi*r_max^3)
    (the r_max reference sphere, no periodic box), so a uniform box
    answers g ~ V_sphere / V_box with the gentle no-PBC boundary
    decay at larger r — flat within the documented tolerance."""
    rng = np.random.default_rng(seed)
    return rng.uniform(0.0, side, size=(n_frames, n_atoms, 3)).tolist()


class TestTheFailFirstFlatGofR:

    def test_uniform_random_coordinates_answer_flat_g_of_r(self, client):
        """The roadmap's own clause: two DISJOINT uniform groups answer a
        flat g(r) within tolerance — the level rides the engine's own
        sphere-reference convention (V_sphere/V_box) and the shape stays
        flat across the core bins (fail-first: a mis-normalized shell,
        a wrong density or an index swap breaks both assertions)."""
        frames = _uniform_frames()
        n_atoms = len(frames[0])
        r = _analyze(
            client,
            coords=frames,
            include=["rdf"],
            rdf_a=list(range(n_atoms // 2)),
            rdf_b=list(range(n_atoms // 2, n_atoms)),
            rdf_r_max=1.0,
            rdf_bins=10,
        )
        assert r.status_code == 200, r.text
        block = r.json()["rdf"]
        assert block["r_max"] == 1.0 and block["bins"] == 10
        assert block["n_frames_averaged"] == 24
        assert block["n_a"] == n_atoms // 2
        assert block["n_b"] == n_atoms - n_atoms // 2
        assert len(block["r"]) == 10 and len(block["g"]) == 10
        # the r grid is the engine's own bin centers
        expected_centers = [0.05 + 0.1 * i for i in range(10)]
        assert block["r"] == pytest.approx(expected_centers, abs=1e-9)
        # the level: V_sphere / V_box for the 3 A box (4.19/27 ~ 0.155)
        level = (4.0 / 3.0) * np.pi * 1.0**3 / 3.0**3
        # flat within tolerance: every core bin (r = 0.15..0.65) within
        # [0.55, 1.35] x the ideal-gas level
        core = block["g"][1:7]
        assert all(0.55 * level < g < 1.35 * level for g in core), core
        # the early trio is flat tight: +-12% of its own mean
        trio = block["g"][1:4]
        mean = sum(trio) / 3.0
        assert all(abs(g - mean) <= 0.12 * mean for g in trio), trio

    def test_self_g_of_r_carries_the_honest_first_bin_signature(self, client):
        """A self g(r) (both groups the same atoms) honestly includes
        the zero-distance self pairs — the first bin spikes; the
        engine counts every a-to-b pair, same atom included.  That
        first-bin signature is the verdict, never an error."""
        frames = _uniform_frames(n_frames=24, n_atoms=30, seed=11)
        r = _analyze(
            client,
            coords=frames,
            include=["rdf"],
            rdf_a=list(range(30)),
            rdf_b=list(range(30)),
            rdf_r_max=1.0,
            rdf_bins=10,
        )
        assert r.status_code == 200, r.text
        block = r.json()["rdf"]
        # the self pairs concentrate in bin 0 -> the spike
        assert block["g"][0] > 10.0
        # the rest of the curve stays the flat pair story (the same
        # 0.155-level band, boundary decay included)
        level = (4.0 / 3.0) * np.pi * 1.0**3 / 3.0**3
        assert all(0.5 * level < g < 1.4 * level for g in block["g"][1:]), block["g"]

    def test_the_engines_own_doctest_fixture_pins_the_curve(self, client):
        """The engine's own doctest: a at the origin, b at 3 A,
        r_max=5, bins=5 — argmax at bin 3, the first three bins
        exactly zero.  A third atom moves between the two frames so
        the trajectory clears the metric bundle's own PCA
        zero-variance refusal; the g(r) groups only read atoms 0/1,
        so the averaged curve stays the doctest's exactly."""
        one = [[0.0, 0.0, 0.0], [3.0, 0.0, 0.0]]
        # a third atom moves between the frames so the trajectory
        # clears the PCA leg's own zero-variance refusal — the g(r)
        # groups only read atoms 0/1, so the averaged curve stays the
        # doctest's exactly
        coords = [
            [one[0], one[1], [9.0, 9.0, 9.0]],
            [one[0], one[1], [9.0, 9.0, 8.5]],
        ]
        r = _analyze(
            client,
            coords=coords,
            include=["rdf"],
            rdf_a=[0],
            rdf_b=[1],
            rdf_r_max=5.0,
            rdf_bins=5,
        )
        assert r.status_code == 200, r.text
        block = r.json()["rdf"]
        g = block["g"]
        assert int(np.argmax(g)) == 3
        assert all(v == 0.0 for v in g[:3])


class TestTheDihedralLane:

    def _torsion_frames(self):
        """A fixed-geometry trajectory: the engine's own doctest
        construction (p0 = [0,1,0], p1 = origin, p2 = [1,0,0], the
        fourth atom rotated about the p1-p2 bond): frame 0 eclipsed
        (0 deg), frame 1 trans (180 deg), frames 2-3 at +60/-120."""
        p0, p1, p2 = [0.0, 1.0, 0.0], [0.0, 0.0, 0.0], [1.0, 0.0, 0.0]

        def at(theta_deg):
            t = np.radians(theta_deg)
            # rotated 1 A from p2 about the x axis: the engine's own
            # torsion answers exactly theta for this construction
            return [1.0, float(np.cos(t)), float(np.sin(t))]

        return [
            [list(p0), list(p1), list(p2), at(t)]
            for t in (0.0, 180.0, 60.0, -120.0)
        ]

    def test_the_dihedral_series_and_histogram_are_pinned(self, client):
        frames = self._torsion_frames()
        r = _analyze(
            client,
            coords=frames,
            include=["dihedrals"],
            dihedrals=[{"atoms": [0, 1, 2, 3]}],
            dihedral_bins=12,
        )
        assert r.status_code == 200, r.text
        rows = r.json()["dihedrals"]
        assert len(rows) == 1
        row = rows[0]
        assert row["atoms"] == [0, 1, 2, 3]
        # the per-frame series: the engine's own canonical angles
        series = row["series"]
        assert series[0] == pytest.approx(0.0, abs=1e-9)
        assert series[1] == pytest.approx(180.0, abs=1e-9)
        assert series[2] == pytest.approx(60.0, abs=1e-9)
        assert series[3] == pytest.approx(-120.0, abs=1e-9)
        # the histogram: 12 bins over [-180, 180], counts honest
        # against numpy's own edges over the series
        counts = row["histogram"]["counts"]
        centers = row["histogram"]["bin_centers"]
        assert len(counts) == 12 and len(centers) == 12
        assert centers[0] == pytest.approx(-165.0, abs=1e-9)
        assert centers[-1] == pytest.approx(165.0, abs=1e-9)
        assert sum(counts) == 4
        expected, _ = np.histogram(series, bins=12, range=(-180.0, 180.0))
        assert counts == expected.tolist()

    def test_two_dihedrals_answer_two_rows(self, client):
        frames = self._torsion_frames() * 2  # 8 frames
        # a second quad over the same atoms reversed (same torsion)
        r = _analyze(
            client,
            coords=frames,
            include=["dihedrals", "rdf"],
            dihedrals=[{"atoms": [0, 1, 2, 3]}, {"atoms": [3, 2, 1, 0]}],
            rdf_a=[0, 1],
            rdf_b=[2, 3],
            dihedral_bins=12,
        )
        assert r.status_code == 200, r.text
        payload = r.json()
        assert len(payload["dihedrals"]) == 2
        # the reversed quad measures the same torsion at its own sign
        b = payload["dihedrals"][1]["series"]
        assert b[0] == pytest.approx(0.0, abs=1e-6)
        # both lanes rode one request
        assert payload["rdf"]["bins"] == 50  # the engine default bins


class TestTheRegressionClause:

    def test_include_absent_answers_byte_identical_response(self, client):
        """The roadmap's own clause: with include absent the answer is
        the pre-MD-4 bundle exactly — no rdf/dihedrals keys, the whole
        payload equal to the baseline request's."""
        frames = _uniform_frames(n_frames=6, n_atoms=20, seed=5)
        baseline = _analyze(client, coords=frames)
        assert baseline.status_code == 200, baseline.text
        payload = baseline.json()
        assert "rdf" not in payload and "dihedrals" not in payload
        # the exact key set the pre-MD-4 bundle carried
        assert set(payload) == {
            "source", "n_frames", "n_atoms", "rmsd", "rmsf",
            "radius_of_gyration", "native_contact_fraction",
            "contact_map", "pca",
        }
        # a second identical request answers the identical payload
        again = _analyze(client, coords=frames)
        assert again.json() == payload

    def test_study_without_include_keeps_the_body_shape(self, client):
        r = client.post(
            "/api/v1/md/study",
            headers=auth_headers(),
            json={"mode": "sync", "n_frames": 6, "seed": 0, "title": "t"},
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert set(body) == {"mode", "title", "seed", "metrics", "artifacts"}
        assert set(body["metrics"]) == {
            "n_frames", "n_atoms", "rmsd_first", "rmsd_last", "rmsf_max",
            "rg_first", "rg_last", "native_contact_fraction_last",
            "pca_explained_variance_ratio",
        }

    def test_study_with_include_answers_the_extras(self, client):
        r = client.post(
            "/api/v1/md/study",
            headers=auth_headers(),
            json={
                "mode": "sync", "n_frames": 6, "seed": 0, "title": "t",
                "include": ["rdf", "dihedrals"],
                "rdf_a": [0, 1], "rdf_b": [2, 3],
                "dihedrals": [{"atoms": [0, 1, 2, 3]}],
            },
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert "rdf" in body and "dihedrals" in body
        assert body["rdf"]["n_frames_averaged"] == 6
        assert len(body["dihedrals"]) == 1
        # the base body rides unchanged alongside the extras
        assert body["metrics"]["n_frames"] == 6


class TestHonestRefusals:

    def test_include_rdf_without_groups_422(self, client):
        frames = _uniform_frames(n_frames=3, n_atoms=8, seed=9)
        r = _analyze(client, coords=frames, include=["rdf"])
        assert r.status_code == 422
        assert "rdf_a and rdf_b" in r.json()["detail"]

    def test_include_dihedrals_without_list_422(self, client):
        frames = _uniform_frames(n_frames=3, n_atoms=8, seed=9)
        r = _analyze(client, coords=frames, include=["dihedrals"])
        assert r.status_code == 422
        assert "dihedrals list" in r.json()["detail"]

    def test_rdf_index_out_of_range_422(self, client):
        frames = _uniform_frames(n_frames=3, n_atoms=8, seed=9)
        r = _analyze(
            client,
            coords=frames,
            include=["rdf"],
            rdf_a=[0, 1],
            rdf_b=[99],
        )
        assert r.status_code == 422
        assert "rdf_b atom index 99" in r.json()["detail"]

    def test_dihedral_out_of_range_422(self, client):
        frames = _uniform_frames(n_frames=3, n_atoms=8, seed=9)
        r = _analyze(
            client,
            coords=frames,
            include=["dihedrals"],
            dihedrals=[{"atoms": [0, 1, 2, 99]}],
        )
        assert r.status_code == 422
        assert "out of range" in r.json()["detail"]

    def test_dihedral_repeated_atom_422(self, client):
        frames = _uniform_frames(n_frames=3, n_atoms=8, seed=9)
        r = _analyze(
            client,
            coords=frames,
            include=["dihedrals"],
            dihedrals=[{"atoms": [0, 1, 2, 0]}],
        )
        assert r.status_code == 422
        assert "four distinct atoms" in r.json()["detail"]
