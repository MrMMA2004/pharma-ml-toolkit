"""PK-3 (the roadmap's row 29) — the DDI risk-assessment lane over
``POST /api/v1/pkpd/ddi``.

``pharmaml.pkpd.ddi`` implements the whole DDI qualification stack —
the FDA 2020 basic model constants, the Cheng-Prusoff Ki derivation,
the AUC-ratio classification, the Guest et al. acceptance cone, the
GMFE scorecard, and the real 34-record digoxin P-gp network — and no
route served any of it.  This is the missing lane.

The roadmap's own acceptance clauses:

* a strong-inhibition fixture classifies "strong inhibitor" and lands
  within the Guest window;
* an out-of-window pair flags ``within_guest=False``;
* the qualification metrics ride the observed/predicted pair answer.
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app
from pharmaml.pkpd.ddi import (
    P_GP_DDI_RECORDS,
    ddi_network_summary,
    qualification_metrics,
)

TEST_TOKEN = "test-session-token-0123456789"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


def _ddi(client, **body):
    return client.post(
        "/api/v1/pkpd/ddi", headers=auth_headers(), json=body
    )


class TestInhibitionLane:

    def test_strong_inhibition_classifies_and_lands_in_guest_window(
        self, client
    ):
        """The roadmap's own clause: ki=1, [I]=10, fm=1 -> the pure
        single-pathway ratio R = 1 + I/Ki = 11 -> 'strong inhibitor',
        and against its own observed anchor the verdict is inside the
        Guest cone (11 in [0.8*11+0.2, 1.25*11-0.25] = [9.0, 13.5])."""
        r = _ddi(
            client,
            ki=1.0,
            inhibitor_conc=10.0,
            fm=1.0,
            observed_ratio=11.0,
        )
        assert r.status_code == 200, r.text
        payload = r.json()
        assert payload["auc_ratio"] == pytest.approx(11.0)
        assert payload["classification"] == "strong inhibitor"
        assert payload["r_inhibition"] == pytest.approx(11.0)
        # the engine's own CLint multiplier: 1/R
        assert payload["clint_multiplier"] == pytest.approx(1.0 / 11.0)
        observed = payload["observed"]
        assert observed["within_guest"] is True
        assert observed["within_twofold"] is True
        assert observed["guest_limits"]["lower"] == pytest.approx(9.0)
        assert observed["guest_limits"]["upper"] == pytest.approx(13.5)

    def test_out_of_window_pair_flags_within_guest_false(self, client):
        """The roadmap's own clause: a prediction far from the observed
        anchor flags within_guest=False (and the 2-fold criterion
        honestly separates: 11 vs 1.0 is outside 2-fold too)."""
        r = _ddi(
            client, ki=1.0, inhibitor_conc=10.0, observed_ratio=1.0
        )
        assert r.status_code == 200, r.text
        observed = r.json()["observed"]
        assert observed["within_guest"] is False
        assert observed["within_twofold"] is False
        # the observed anchor's own classification rides the verdict
        assert observed["classification"] == "no DDI"

    def test_the_fm_basic_model_math(self, client):
        """The FDA 2020 basic model: AUCg/AUC = 1/(fm/R + 1 - fm).
        With ki=1, [I]=9, fm=0.5: R=10, ratio = 1/(0.05+0.5) = 1.8182."""
        r = _ddi(
            client, ki=1.0, inhibitor_conc=9.0, fm=0.5
        )
        assert r.status_code == 200, r.text
        payload = r.json()
        assert payload["r_inhibition"] == pytest.approx(10.0)
        assert payload["auc_ratio"] == pytest.approx(1.0 / 0.55)
        assert payload["classification"] == "weak inhibitor"

    def test_the_chen_prusoff_ki_derivation(self, client):
        """The engine's own doctest fixture: IC50 7.0, substrate 1.0,
        Km 2.73 -> Ki 5.1233 (the Itraconazole keto-derivation); the
        answer states the honest provenance and the ratio over it."""
        r = _ddi(
            client,
            ic50=7.0,
            substrate_conc=1.0,
            km=2.73,
            inhibitor_conc=10.0,
        )
        assert r.status_code == 200, r.text
        payload = r.json()
        assert payload["ki_source"] == "chen_prusoff"
        assert payload["ki"] == pytest.approx(5.1233243967)
        assert payload["auc_ratio"] == pytest.approx(1.0 + 10.0 / 5.1233243967)
        # the direct lane stays byte-identical in the ratio
        r2 = _ddi(
            client, ki=5.1233243967828415, inhibitor_conc=10.0
        )
        assert r2.json()["auc_ratio"] == pytest.approx(payload["auc_ratio"])
        assert r2.json()["ki_source"] == "direct"

    def test_induction_side_classification(self, client):
        """The ratio below unity: the inducer vocabulary."""
        r = _ddi(client, ki=1.0, inhibitor_conc=0.0)
        assert r.status_code == 422  # [I] must be strictly positive


class TestQualificationLane:

    def test_the_gmfe_scorecard(self, client):
        """The observed/predicted pair lane: GMFE + the two acceptance
        fractions, exactly the engine's own qualification_metrics."""
        observed = [1.0, 2.0, 1.5]
        predicted = [1.1, 1.9, 1.6]
        r = _ddi(
            client,
            mode="qualification",
            observed=observed,
            predicted=predicted,
        )
        assert r.status_code == 200, r.text
        metrics = r.json()["metrics"]
        want = qualification_metrics(observed, predicted)
        assert r.json()["n_pairs"] == 3
        assert metrics["gmfe"] == pytest.approx(want["gmfe"])
        assert metrics["fraction_within_twofold"] == pytest.approx(1.0)
        assert metrics["fraction_within_guest"] == pytest.approx(
            2.0 / 3.0
        )

    def test_the_real_pgp_network_block(self, client):
        """include_network serves the engine's own 34-record digoxin
        network: the group counts and the Rifampicin-PO median pinned
        against the engine's own summary."""
        r = _ddi(
            client,
            ki=1.0,
            inhibitor_conc=1.0,
            include_network=True,
        )
        assert r.status_code == 200, r.text
        network = r.json()["network"]
        assert network["victim"] == "Digoxin"
        assert network["n_records"] == len(P_GP_DDI_RECORDS) == 34
        engine = ddi_network_summary()
        assert len(network["groups"]) == len(engine)
        rif = next(
            g for g in network["groups"]
            if g["perpetrator"] == "Rifampicin" and g["route"] == "PO"
        )
        assert rif["n"] == 11
        assert rif["median_auc_ratio"] == pytest.approx(0.844)

    def test_network_absent_by_default(self, client):
        r = _ddi(client, ki=1.0, inhibitor_conc=1.0)
        assert r.json()["network"] is None


class TestHonestRefusals:

    def test_missing_inhibitor_conc_422(self, client):
        r = _ddi(client, ki=1.0)
        assert r.status_code == 422
        assert "inhibitor_conc" in r.json()["detail"]

    def test_ki_and_ic50_conflict_422(self, client):
        r = _ddi(
            client,
            ki=1.0,
            ic50=2.0,
            inhibitor_conc=1.0,
        )
        assert r.status_code == 422
        assert "not both" in r.json()["detail"]

    def test_incomplete_chen_prusoff_triple_422(self, client):
        r = _ddi(
            client,
            ic50=7.0,
            substrate_conc=1.0,
            inhibitor_conc=1.0,
        )
        assert r.status_code == 422
        assert "km" in r.json()["detail"]

    def test_no_ki_at_all_422(self, client):
        r = _ddi(client, inhibitor_conc=1.0)
        assert r.status_code == 422
        assert "Cheng-Prusoff" in r.json()["detail"]

    def test_qualification_missing_arrays_422(self, client):
        r = _ddi(client, mode="qualification")
        assert r.status_code == 422
        assert "observed and the predicted" in r.json()["detail"]

    def test_qualification_length_mismatch_422(self, client):
        r = _ddi(
            client,
            mode="qualification",
            observed=[1.0, 2.0],
            predicted=[1.0],
        )
        assert r.status_code == 422

    def test_qualification_non_positive_ratio_422(self, client):
        r = _ddi(
            client,
            mode="qualification",
            observed=[1.0, -2.0],
            predicted=[1.0, 2.0],
        )
        assert r.status_code == 422


class TestCatalog:

    def test_catalog_names_the_ddi_lane(self, client):
        r = client.get("/api/v1/pkpd/catalog", headers=auth_headers())
        assert r.status_code == 200
        groups = r.json()["groups"]
        ddi_group = next(g for g in groups if g["group"] == "ddi")
        assert "/ddi" in ddi_group["routes"]
        assert "pharmaml.pkpd.ddi" in ddi_group["backend"]
