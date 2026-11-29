"""MD-1 (the roadmap's row 31) — the hydrogen-bond / salt-bridge
timeline lane over ``POST /api/v1/md/hbond``.

``pharmaml.md.hbond`` implements the ``gmx hbond`` geometric criterion
(heavy-atom distance + the donor-H-acceptor angle) and the charged-pair
salt bridges, tested in-tree (``tests/test_md_analysis.py``) — while
``routes/md.py`` served only rmsd/rmsf/Rg/contacts/native-fraction.
This route is the lane the engine was always missing.

The roadmap's own acceptance clauses:

* a synthetic trajectory with a persistent geometric H-bond yields a
  full-occupancy pair and a broken one decays (the fail-first
  fixture);
* donor/acceptor validation 422s.
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app
from pharmaml.md.hbond import HBOND_ANGLE_CUTOFF, HBOND_DISTANCE_CUTOFF

TEST_TOKEN = "test-session-token-0123456789"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


def _hbond(client, **body):
    return client.post(
        "/api/v1/md/hbond", headers=auth_headers(), json=body
    )


def _frame(*, bond_b: bool, salt: bool = True) -> list[list[float]]:
    """One fail-first-fixture frame.

    The persistent triple is atoms 0/1/2 (donor 0, hydrogen 1,
    acceptor 2) laid out on the x axis: distance 2 A (under the 3.5 A
    cutoff) with the H pointing straight at the acceptor (a 180 deg
    angle at the hydrogen).  The decaying triple is atoms 3/4/5 (donor
    3, hydrogen 4, acceptor 5): bonded at ``bond_b=True``, broken by
    moving the acceptor to 7 A when False.  The salt-bridge pair is
    atoms 6/7 at 3 A (under the 4 A cutoff), or 8 A when broken.
    """
    frame = [
        [0.0, 0.0, 0.0],  # 0: donor (persistent)
        [1.0, 0.0, 0.0],  # 1: hydrogen
        [2.0, 0.0, 0.0],  # 2: acceptor (persistent)
        [10.0, 0.0, 0.0],  # 3: donor (decaying)
        [11.0, 0.0, 0.0],  # 4: hydrogen
        [12.0 if bond_b else 17.0, 0.0, 0.0],  # 5: acceptor (decaying)
        [0.0, 10.0, 0.0],  # 6: positive charge
        [3.0 if salt else 8.0, 10.0, 0.0],  # 7: negative charge
    ]
    return frame


class TestTheFailFirstFixture:

    def test_persistent_pair_full_occupancy_broken_one_decays(self, client):
        """The roadmap's own clause: six frames — the persistent triple
        bonded in all six, the decaying triple bonded in the first
        three only.  The pair table carries the full-occupancy row, the
        timeline shows 2 -> 1 bonds at the decay point."""
        frames = [_frame(bond_b=True) for _ in range(3)] + [
            _frame(bond_b=False) for _ in range(3)
        ]
        r = _hbond(
            client,
            source="inline",
            coords=frames,
            donors=[{"donor": 0, "hydrogen": 1}, {"donor": 3, "hydrogen": 4}],
            acceptors=[2, 5],
            positive=[6],
            negative=[7],
        )
        assert r.status_code == 200, r.text
        payload = r.json()
        # the timeline: 2 bonds in frames 0-2, 1 bond in frames 3-5
        assert payload["hbond"]["timeline"] == [2.0, 2.0, 2.0, 1.0, 1.0, 1.0]
        assert payload["hbond"]["max"] == 2.0
        # the residue-pair table: the persistent row at full occupancy,
        # the decaying row at exactly half — sorted worst-first
        pairs = payload["pairs"]
        assert pairs[0] == {
            "donor": 0, "acceptor": 2, "frames": 6, "occupancy": 1.0
        }
        assert pairs[1] == {
            "donor": 3, "acceptor": 5, "frames": 3, "occupancy": 0.5
        }
        # the salt-bridge timeline: 1 throughout (the pair stays near)
        assert payload["salt_bridges"]["timeline"] == [1.0] * 6
        # the cutoffs ride the answer verbatim (the engine's own defaults)
        assert payload["distance_cutoff"] == HBOND_DISTANCE_CUTOFF
        assert payload["angle_cutoff"] == HBOND_ANGLE_CUTOFF
        assert payload["n_frames"] == 6 and payload["n_atoms"] == 8

    def test_broken_salt_bridge_decays_too(self, client):
        frames = [_frame(bond_b=True, salt=True) for _ in range(2)] + [
            _frame(bond_b=True, salt=False) for _ in range(2)
        ]
        r = _hbond(
            client,
            source="inline",
            coords=frames,
            donors=[{"donor": 0, "hydrogen": 1}],
            acceptors=[2],
            positive=[6],
            negative=[7],
        )
        assert r.status_code == 200, r.text
        salt = r.json()["salt_bridges"]
        assert salt["timeline"] == [1.0, 1.0, 0.0, 0.0]

    def test_tighter_distance_cutoff_kills_the_bond(self, client):
        """The cutoffs are live inputs, not decoration: at 1.5 A the
        2 A bond is gone (the engine's own doctest lane)."""
        frames = [_frame(bond_b=True) for _ in range(2)]
        r = _hbond(
            client,
            source="inline",
            coords=frames,
            donors=[{"donor": 0, "hydrogen": 1}],
            acceptors=[2],
            distance_cutoff=1.5,
        )
        assert r.status_code == 200, r.text
        payload = r.json()
        assert payload["hbond"]["timeline"] == [0.0, 0.0]
        assert payload["pairs"] == []
        assert payload["salt_bridges"] is None


class TestTheSyntheticSource:

    def test_synthetic_source_answers_honestly(self, client):
        """The seeded demo trajectory runs the same engine; the CA-ish
        backbone honestly carries no geometric H-bond at the default
        criterion (a zero timeline is the engine's own verdict, never
        an error), and the cutoff knobs ride the answer."""
        r = _hbond(
            client,
            source="synthetic",
            n_frames=20,
            seed=0,
            donors=[{"donor": 1, "hydrogen": 2}],
            acceptors=[4, 7],
        )
        assert r.status_code == 200, r.text
        payload = r.json()
        assert payload["source"] == "synthetic"
        assert payload["n_frames"] == 20
        assert len(payload["hbond"]["timeline"]) == 20
        assert all(v == 0.0 for v in payload["hbond"]["timeline"])

    def test_synthetic_source_refuses_coords(self, client):
        r = _hbond(
            client,
            source="synthetic",
            coords=[[[0.0, 0.0, 0.0], [1.0, 0.0, 0.0], [2.0, 0.0, 0.0]]],
            donors=[{"donor": 0, "hydrogen": 1}],
            acceptors=[2],
        )
        assert r.status_code == 422
        assert "do not" in r.json()["detail"]


class TestHonestRefusals:

    def test_inline_source_without_coords_422(self, client):
        r = _hbond(
            client,
            source="inline",
            donors=[{"donor": 0, "hydrogen": 1}],
            acceptors=[2],
        )
        assert r.status_code == 422
        assert "coords" in r.json()["detail"]

    def test_donor_index_out_of_range_422(self, client):
        frames = [_frame(bond_b=True)]
        r = _hbond(
            client,
            source="inline",
            coords=frames,
            donors=[{"donor": 99, "hydrogen": 1}],
            acceptors=[2],
        )
        assert r.status_code == 422
        assert "out of range" in r.json()["detail"]

    def test_acceptor_index_out_of_range_422(self, client):
        frames = [_frame(bond_b=True)]
        r = _hbond(
            client,
            source="inline",
            coords=frames,
            donors=[{"donor": 0, "hydrogen": 1}],
            acceptors=[42],
        )
        assert r.status_code == 422
        assert "acceptor index 42" in r.json()["detail"]

    def test_donor_equals_hydrogen_422(self, client):
        frames = [_frame(bond_b=True)]
        r = _hbond(
            client,
            source="inline",
            coords=frames,
            donors=[{"donor": 0, "hydrogen": 0}],
            acceptors=[2],
        )
        assert r.status_code == 422
        assert "must differ" in r.json()["detail"]

    def test_wrong_coords_shape_422(self, client):
        r = _hbond(
            client,
            source="inline",
            coords=[[[0.0, 0.0]]],  # frames x atoms x 2, not x 3
            donors=[{"donor": 0, "hydrogen": 1}],
            acceptors=[2],
        )
        assert r.status_code == 422
        assert "frames x atoms x 3" in r.json()["detail"]

    def test_one_sided_salt_bridge_422(self, client):
        frames = [_frame(bond_b=True)]
        r = _hbond(
            client,
            source="inline",
            coords=frames,
            donors=[{"donor": 0, "hydrogen": 1}],
            acceptors=[2],
            positive=[6],
        )
        assert r.status_code == 422
        assert "both positive and negative" in r.json()["detail"]

    def test_salt_index_out_of_range_422(self, client):
        frames = [_frame(bond_b=True)]
        r = _hbond(
            client,
            source="inline",
            coords=frames,
            donors=[{"donor": 0, "hydrogen": 1}],
            acceptors=[2],
            positive=[6],
            negative=[77],
        )
        assert r.status_code == 422
        assert "charged-atom index 77" in r.json()["detail"]


class TestCatalog:

    def test_catalog_names_the_hbond_lane(self, client):
        r = client.get("/api/v1/md/catalog", headers=auth_headers())
        assert r.status_code == 200
        groups = r.json()["groups"]
        group = next(g for g in groups if g["group"] == "interactions")
        assert "/hbond" in group["routes"]
        assert "pharmaml.md.hbond" in group["backend"]
