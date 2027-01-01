"""PK-4 (the roadmap's row 30) — the sensitivity /
standard-PK-parameter lane over ``POST /api/v1/pkpd/sensitivity``.

``pharmaml.pkpd.sensitivity`` implements the OSP-Suite sensitivity
workflow (the elasticity convention ``d ln(PK)/d ln(p)``, the
``sa.csv`` schema, the cumulative ``totalSensitivityThreshold`` filter,
the 31-entry ``OSPSuite.PKParameters.xml`` registry) with no route and
no UI.  This lane measures how the closed-form models' own PK
parameters move when their own parameters vary.

The roadmap's own acceptance clauses:

* a monotone parameter yields the monotone sensitivity row on a
  seeded fixture (the one-compartment IV AUC: elasticity to CL exactly
  -1, to V exactly 0 — the engine's own doctest);
* the parameter frame enumerates the registry verbatim;
* the tornado ranking rides the response.
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app
from pharmaml.pkpd.sensitivity import PK_PARAMETER_REGISTRY

TEST_TOKEN = "test-session-token-0123456789"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


def _sens(client, **body):
    return client.post(
        "/api/v1/pkpd/sensitivity", headers=auth_headers(), json=body
    )


class TestIvBolusLane:

    def test_monotone_parameter_monotone_sensitivity_row(self, client):
        """The roadmap's own clause, on the engine's own doctest
        fixture: AUC_inf = D/CL, so the elasticity to CL is exactly
        -1.0 (a +10 % clearance clears exactly -10 % exposure) and to
        V exactly 0.0 — the registry convention pinned."""
        r = _sens(
            client,
            model="iv-bolus",
            params={"CL": 5.0, "V": 20.0},
            pk_parameter="AUC_inf",
        )
        assert r.status_code == 200, r.text
        rows = {row["Parameter"]: row["Value"] for row in r.json()["rows"]}
        assert rows["CL"] == pytest.approx(-1.0, abs=1e-9)
        assert rows["V"] == pytest.approx(0.0, abs=1e-9)
        # the sa.csv schema rides every row
        for row in r.json()["rows"]:
            assert set(row) == {
                "QuantityPath", "Parameter", "PKParameter", "Value"
            }
            assert row["PKParameter"] == "AUC_inf"

    def test_cmax_monotone_row(self, client):
        """C_max = D/V for the IV bolus: the elasticity to V is
        exactly -1.0 and to CL exactly 0.0 — the monotone row the
        roadmap's acceptance names."""
        r = _sens(
            client,
            model="iv-bolus",
            params={"CL": 5.0, "V": 20.0},
            pk_parameter="C_max",
        )
        assert r.status_code == 200, r.text
        rows = {row["Parameter"]: row["Value"] for row in r.json()["rows"]}
        assert rows["V"] == pytest.approx(-1.0, abs=1e-9)
        assert rows["CL"] == pytest.approx(0.0, abs=1e-9)

    def test_the_thresholded_tornado_ranking(self, client):
        """The engine's own cumulative-0.9 filter: with V's sensitivity
        at 0, only CL carries any share — the thresholded frame keeps
        exactly CL (the doctest's own pin)."""
        r = _sens(
            client,
            model="iv-bolus",
            params={"CL": 5.0, "V": 20.0},
            pk_parameter="AUC_inf",
        )
        thresholded = r.json()["thresholded_rows"]
        assert [row["Parameter"] for row in thresholded] == ["CL"]

    def test_the_engine_echoes_its_own_knobs(self, client):
        """The OSP defaults ride the answer (steps 2, range 0.1 — the
        90/95/105/110 % runs), and the output path is the engine's
        own default."""
        r = _sens(
            client,
            model="iv-bolus",
            params={"CL": 5.0, "V": 20.0},
            pk_parameter="AUC_inf",
        )
        payload = r.json()
        assert payload["number_of_steps"] == 2
        assert payload["variation_range"] == pytest.approx(0.1)
        assert payload["output_path"] == "Organism|PeripheralVenousBlood|Drug"
        assert payload["params"] == {"CL": 5.0, "V": 20.0}
        assert payload["dose"] == 100.0


class TestBatemanLane:

    def test_bateman_auc_inf_elasticities(self, client):
        """The oral lane over the REAL bateman engine: AUC_inf =
        F*D/CL, so the elasticity to CL is exactly -1.0 and to F
        exactly +1.0 (bioavailability moves exposure one-for-one)."""
        r = _sens(
            client,
            model="bateman",
            params={"CL": 5.0, "V": 20.0, "ka": 1.2, "F": 0.8},
            pk_parameter="AUC_inf",
        )
        assert r.status_code == 200, r.text
        rows = {row["Parameter"]: row["Value"] for row in r.json()["rows"]}
        assert rows["CL"] == pytest.approx(-1.0, abs=1e-9)
        assert rows["F"] == pytest.approx(1.0, abs=1e-9)

    def test_bateman_cmax_f_elasticity(self, client):
        """C_max is linear in F*D: the elasticity to F is exactly
        +1.0; ka and V move it through the peak geometry (honest
        in-range values, not pinned)."""
        r = _sens(
            client,
            model="bateman",
            params={"CL": 5.0, "V": 20.0, "ka": 1.2, "F": 0.8},
            pk_parameter="C_max",
        )
        assert r.status_code == 200, r.text
        rows = {row["Parameter"]: row["Value"] for row in r.json()["rows"]}
        assert rows["F"] == pytest.approx(1.0, abs=1e-9)
        assert -1.5 < rows["V"] < 0.0
        assert 0.0 < rows["ka"] < 1.5
        assert -1.5 < rows["CL"] < 1.5

    def test_bateman_t_max_supported(self, client):
        r = _sens(
            client,
            model="bateman",
            params={"CL": 5.0, "V": 20.0, "ka": 1.2},
            pk_parameter="t_max",
        )
        assert r.status_code == 200, r.text
        rows = {row["Parameter"]: row["Value"] for row in r.json()["rows"]}
        # the peak moves EARLIER with faster absorption (ka) and with
        # faster elimination (CL) — and later with a larger V
        assert rows["ka"] < 0.0
        assert rows["CL"] < 0.0
        assert rows["V"] > 0.0


class TestRegistry:

    def test_the_parameter_frame_enumerates_the_registry_verbatim(
        self, client
    ):
        """The roadmap's own clause: the registry block carries all 31
        entries with the engine's own name / displayName / mode /
        dimension fields — compared entry-for-entry against the live
        import."""
        r = _sens(
            client,
            model="iv-bolus",
            params={"CL": 5.0, "V": 20.0},
            pk_parameter="AUC_inf",
        )
        assert r.status_code == 200, r.text
        registry = r.json()["registry"]
        assert len(registry) == len(PK_PARAMETER_REGISTRY) == 31
        by_name = {row["name"]: row for row in registry}
        for name, entry in PK_PARAMETER_REGISTRY.items():
            row = by_name[name]
            assert row["displayName"] == entry.display_name
            assert row["mode"] == entry.mode
            assert row["dimension"] == entry.dimension
        # spot pins the engine's own doctest rows
        assert by_name["AUC_inf"]["mode"] == "Single"
        assert by_name["C_max"]["mode"] == "Always"
        assert by_name["Thalf"]["dimension"] == "Time"
        assert any(n.startswith("C_max_tD") for n in by_name)


class TestHonestRefusals:

    def test_unknown_pk_parameter_422(self, client):
        r = _sens(
            client,
            model="iv-bolus",
            params={"CL": 5.0, "V": 20.0},
            pk_parameter="bogus",
        )
        assert r.status_code == 422
        detail = r.json()["detail"]
        assert "bogus" in detail and "registry" in detail

    def test_unsupported_pk_parameter_for_model_422(self, client):
        """t_max is a registry entry the iv-bolus model does not serve
        (the peak is t=0 for an IV bolus): the refusal names both
        vocabularies."""
        r = _sens(
            client,
            model="iv-bolus",
            params={"CL": 5.0, "V": 20.0},
            pk_parameter="t_max",
        )
        assert r.status_code == 422
        detail = r.json()["detail"]
        assert "iv-bolus" in detail and "AUC_inf" in detail

    def test_unknown_model_parameter_422(self, client):
        r = _sens(
            client,
            model="iv-bolus",
            params={"CL": 5.0, "V": 20.0, "ka": 1.0},
            pk_parameter="AUC_inf",
        )
        assert r.status_code == 422
        assert "ka" in r.json()["detail"]

    def test_missing_required_bateman_params_422(self, client):
        r = _sens(
            client,
            model="bateman",
            params={"CL": 5.0, "V": 20.0},
            pk_parameter="AUC_inf",
        )
        assert r.status_code == 422
        assert "ka" in r.json()["detail"]

    def test_non_positive_reference_value_422(self, client):
        """The engine's own refusal (the variation is multiplicative)."""
        r = _sens(
            client,
            model="iv-bolus",
            params={"CL": -5.0, "V": 20.0},
            pk_parameter="AUC_inf",
        )
        assert r.status_code == 422
        assert "must be > 0" in r.json()["detail"]


class TestCatalog:

    def test_catalog_names_the_sensitivity_lane(self, client):
        r = client.get("/api/v1/pkpd/catalog", headers=auth_headers())
        assert r.status_code == 200
        groups = r.json()["groups"]
        group = next(g for g in groups if g["group"] == "sensitivity")
        assert "/sensitivity" in group["routes"]
        assert "pharmaml.pkpd.sensitivity" in group["backend"]
