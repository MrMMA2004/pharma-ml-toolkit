"""MD-2 (the roadmap's row 33) — the protein-ligand interaction
fingerprint lane over ``POST /api/v1/md/plif``.

``pharmaml.md.plif`` implements the ProLIF-style typed-geometry
fingerprint (hydrophobic, H-bond both directions, ionic, pi-stacking)
over typed atom selections, tested in-tree — served by no route until
this lane.  The trajectory answer runs the engine per frame and
censuses which selection-row pair interacted for how many frames.

The roadmap's own acceptance clauses:

* a fixture with a persistent H-bond + one aromatic stacking yields
  the expected fingerprint codes (the fail-first fixture);
* degenerate ligand selection 422s.
"""

from __future__ import annotations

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


def _plif(client, **body):
    return client.post("/api/v1/md/plif", headers=auth_headers(), json=body)


def _frame(*, hbond: bool, stack: bool) -> list[list[float]]:
    """One fail-first-fixture frame (eight atoms on the x axis).

    The persistent H-bond is atoms 0 (HBD ligand) / 2 (HBA protein) at
    2 A — under the engine's 3.5 A cutoff — and the pi stack is atoms 1
    (PI ligand) / 3 (PI protein) at 5.0 A — under the 5.5 A centroid
    criterion (no normals supplied: the honest distance-only test).
    Broken frames move the acceptor to 9 A / the ring to 8 A.
    The ionic control pair is atoms 4 (POS) / 5 (NEG) at 3 A — under
    the 4.0 A ionic cutoff — and the far control is atom 6 (HYD
    ligand) vs atom 7 (HYD protein) at 10 A (no interaction ever).
    """
    return [
        [0.0, 0.0, 0.0],  # 0: ligand HBD (the persistent donor)
        [1.0, 0.0, 0.0],  # 1: ligand PI (the stacker)
        [2.0 if hbond else 9.0, 0.0, 0.0],  # 2: protein HBA
        [6.0 if stack else 8.5, 0.0, 0.0],  # 3: protein PI
        [3.0, 0.0, 0.0],  # 4: ligand POS
        [6.0, 0.0, 0.0],  # 5: protein NEG (3 A apart -> ionic)
        [0.0, 10.0, 0.0],  # 6: ligand HYD (the far control)
        [10.0, 10.0, 0.0],  # 7: protein HYD (10 A away -> never)
    ]


LIGAND = [
    {"index": 0, "type": "HBD"},
    {"index": 1, "type": "PI"},
    {"index": 4, "type": "POS"},
    {"index": 6, "type": "HYD"},
]
PROTEIN = [
    {"index": 2, "type": "HBA"},
    {"index": 3, "type": "PI"},
    {"index": 5, "type": "NEG"},
    {"index": 7, "type": "HYD"},
]


class TestTheFailFirstFixture:

    def test_persistent_hbond_and_stack_yield_the_codes(self, client):
        """The roadmap's own clause: six frames — the H-bond and the
        stack present in the first three, both broken after.  The
        per-frame fingerprint codes are [0,1,0,1,1] then [0,0,0,1,0]
        (the ionic pair never breaks), the census carries the
        full-occupancy rows worst-first, and the totals count
        frames-with-any."""
        frames = (
            [_frame(hbond=True, stack=True) for _ in range(3)]
            + [_frame(hbond=False, stack=False) for _ in range(3)]
        )
        r = _plif(
            client,
            source="inline",
            coords=frames,
            ligand=LIGAND,
            protein=PROTEIN,
        )
        assert r.status_code == 200, r.text
        payload = r.json()
        # INTERACTION_ORDER rides the answer verbatim
        assert payload["interaction_order"] == [
            "hydrophobic", "hbond_donor", "hbond_acceptor", "ionic", "pi_stack"
        ]
        # the fingerprint codes: rows 0-2 carry H-bond + ionic + stack
        assert payload["matrix"][:3] == [[0, 1, 0, 1, 1]] * 3
        # rows 3-5 lose the H-bond and the stack, keep the ionic pair
        assert payload["matrix"][3:] == [[0, 0, 0, 1, 0]] * 3
        # the per-frame pair counts agree with the codes
        assert payload["counts"][0] == [0, 1, 0, 1, 1]
        assert payload["counts"][5] == [0, 0, 0, 1, 0]
        # the census: the ionic row at full occupancy leads (sorted
        # worst-first: frames desc, then the pair key) — ligand row 2
        # = atom 4 (POS), protein row 2 = atom 5 (NEG)
        assert payload["census"][0] == {
            "ligand": 2, "protein": 2, "interaction": "ionic",
            "frames": 6, "occupancy": 1.0,
        }
        by_key = {
            (row["ligand"], row["protein"], row["interaction"]): row
            for row in payload["census"]
        }
        # the selection-row numbering: ligand row 0 = atom 0, protein
        # row 0 = atom 2 (the persistent H-bond)
        assert by_key[(0, 0, "hbond_donor")]["frames"] == 3
        assert by_key[(0, 0, "hbond_donor")]["occupancy"] == 0.5
        # the stack: ligand row 1 = atom 1, protein row 1 = atom 3
        assert by_key[(1, 1, "pi_stack")]["frames"] == 3
        # the far control never interacts: no census row for it
        assert (3, 3, "hydrophobic") not in by_key
        # the totals: three frames carry the H-bond, all six the ionic
        assert payload["totals"] == {
            "hydrophobic": 0, "hbond_donor": 3, "hbond_acceptor": 0,
            "ionic": 6, "pi_stack": 3,
        }
        assert payload["n_frames"] == 6
        assert payload["n_atoms"] == 8
        assert payload["n_ligand"] == 4
        assert payload["n_protein"] == 4

    def test_engine_geometry_rides_the_codes_not_a_guess(self, client):
        """The stack is a real centroid-distance verdict: at 5.0 A it
        counts (under 5.5), the doctest's own boundary; the broken
        frame moved the ring to 8.5 A and honestly loses it."""
        frames = [_frame(hbond=False, stack=True) for _ in range(2)]
        r = _plif(
            client, source="inline", coords=frames,
            ligand=LIGAND, protein=PROTEIN,
        )
        assert r.status_code == 200, r.text
        assert r.json()["matrix"] == [[0, 0, 0, 1, 1]] * 2


class TestTheSyntheticSource:

    def test_synthetic_source_answers_honestly(self, client):
        """The seeded demo trajectory runs the same engine over the
        user's typed selections (the CA-ish backbone's honest verdict
        rides the codes, never an error)."""
        r = _plif(
            client,
            source="synthetic",
            n_frames=12,
            seed=0,
            ligand=[{"index": 0, "type": "HYD"}],
            protein=[{"index": 5, "type": "HYD"}],
        )
        assert r.status_code == 200, r.text
        payload = r.json()
        assert payload["source"] == "synthetic"
        assert payload["n_frames"] == 12
        assert len(payload["matrix"]) == 12
        # every row is a 5-wide 0/1 code
        assert all(
            len(row) == 5 and set(row) <= {0, 1} for row in payload["matrix"]
        )
        assert set(payload["totals"]) == {
            "hydrophobic", "hbond_donor", "hbond_acceptor", "ionic",
            "pi_stack",
        }

    def test_synthetic_source_refuses_coords(self, client):
        r = _plif(
            client,
            source="synthetic",
            coords=[[[0.0, 0.0, 0.0], [1.0, 0.0, 0.0]]],
            ligand=[{"index": 0, "type": "HYD"}],
            protein=[{"index": 1, "type": "HYD"}],
        )
        assert r.status_code == 422
        assert "do not" in r.json()["detail"]


class TestDegenerateSelections:

    def test_repeated_ligand_atom_422(self, client):
        frames = [_frame(hbond=True, stack=True)]
        r = _plif(
            client,
            source="inline",
            coords=frames,
            ligand=[
                {"index": 0, "type": "HBD"},
                {"index": 0, "type": "HYD"},
            ],
            protein=[{"index": 2, "type": "HBA"}],
        )
        assert r.status_code == 422
        assert "repeats an atom" in r.json()["detail"]

    def test_ligand_protein_overlap_422(self, client):
        """The roadmap's own degenerate-selection clause: an atom
        selected as BOTH ligand and protein is the route's own
        honest 422 (an atom is one or the other, never both)."""
        frames = [_frame(hbond=True, stack=True)]
        r = _plif(
            client,
            source="inline",
            coords=frames,
            ligand=[{"index": 0, "type": "HBD"}],
            protein=[{"index": 0, "type": "HBA"}],
        )
        assert r.status_code == 422
        assert "disjoint" in r.json()["detail"]

    def test_unknown_type_422_is_the_dto_vocabulary(self, client):
        """The typed vocabulary is pinned at the DTO (the engine's own
        ``INTERACTION_TYPES`` mirrored in the Literal) — an unknown
        type is pydantic's own honest 422 naming the vocabulary."""
        frames = [_frame(hbond=True, stack=True)]
        r = _plif(
            client,
            source="inline",
            coords=frames,
            ligand=[{"index": 0, "type": "HBD"}],
            protein=[{"index": 2, "type": "XXX"}],
        )
        assert r.status_code == 422
        detail = str(r.json()["detail"])
        assert "XXX" in detail and "HBD" in detail

    def test_index_out_of_range_422(self, client):
        frames = [_frame(hbond=True, stack=True)]
        r = _plif(
            client,
            source="inline",
            coords=frames,
            ligand=[{"index": 0, "type": "HBD"}],
            protein=[{"index": 99, "type": "HBA"}],
        )
        assert r.status_code == 422
        assert "out of range" in r.json()["detail"]

    def test_empty_selection_422(self):
        """A degenerate empty ligand selection is pydantic's own
        honest 422 (min_length=1)."""
        app = create_app(token=TEST_TOKEN)
        with TestClient(app, base_url="http://127.0.0.1") as tc:
            r = tc.post(
                "/api/v1/md/plif",
                headers=auth_headers(),
                json={
                    "source": "inline",
                    "coords": [_frame(hbond=True, stack=True)],
                    "ligand": [],
                    "protein": [{"index": 2, "type": "HBA"}],
                },
            )
            assert r.status_code == 422

    def test_wrong_coords_shape_422(self, client):
        r = _plif(
            client,
            source="inline",
            coords=[[[0.0, 0.0]]],  # frames x atoms x 2, not x 3
            ligand=[{"index": 0, "type": "HBD"}],
            protein=[{"index": 1, "type": "HBA"}],
        )
        assert r.status_code == 422
        assert "frames x atoms x 3" in r.json()["detail"]

    def test_inline_source_without_coords_422(self, client):
        r = _plif(
            client,
            source="inline",
            ligand=[{"index": 0, "type": "HBD"}],
            protein=[{"index": 2, "type": "HBA"}],
        )
        assert r.status_code == 422
        assert "coords" in r.json()["detail"]


class TestCatalog:

    def test_catalog_names_the_plif_lane(self, client):
        r = client.get("/api/v1/md/catalog", headers=auth_headers())
        assert r.status_code == 200
        groups = r.json()["groups"]
        interactions = next(g for g in groups if g["group"] == "interactions")
        assert "/plif" in interactions["routes"]
        assert "pharmaml.md.plif" in interactions["backend"]
        cvs = next(g for g in groups if g["group"] == "collective-variables")
        assert cvs["routes"] == ["/cv"]
        assert "pharmaml.md.cv" in cvs["backend"]
