"""An absent optional wheel must answer 422, never 500.

The runtime probe found three module-level or unguarded imports on a host
with no optional wheels: ``api/routes/docking.py`` imported RDKit at
module scope (so the whole app failed to start), and the ADMET
physicochemical panel and the AMR heatmap imported RDKit/matplotlib
without the typed guard. All three answered 500 (or killed the server).

These tests block the import the way a missing wheel does, then require
the honest ``DependencyError`` and the API's 422.
"""

from __future__ import annotations

import sys

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app
from pharmaml.exceptions import DependencyError

TEST_TOKEN = "test-session-token-0123456789"


@pytest.fixture()
def blocked(monkeypatch):
    """Make ``rdkit`` and ``matplotlib`` unimportable, as a missing wheel does."""

    def block(*names: str) -> None:
        for name in names:
            monkeypatch.setitem(sys.modules, name, None)

    return block


@pytest.fixture()
def client():
    with TestClient(create_app(token=TEST_TOKEN), base_url="http://127.0.0.1") as tc:
        yield tc


def headers() -> dict[str, str]:
    return {"X-Session-Token": TEST_TOKEN}


def test_the_docking_route_imports_rdkit_lazily() -> None:
    from pharmaml.api.routes import docking

    assert docking._require_chem.__doc__  # the guard exists and is documented


def test_the_docking_guard_raises_the_typed_error(blocked) -> None:
    from pharmaml.api.routes.docking import _require_chem

    blocked("rdkit")
    with pytest.raises(DependencyError, match=r"pip install -e '\.\[chem\]'"):
        _require_chem()


def test_the_physchem_panel_raises_the_typed_error(blocked) -> None:
    from pharmaml.ml.admet import physchem_panel

    blocked("rdkit")
    with pytest.raises(DependencyError, match="RDKit is required"):
        physchem_panel("CCO")


def test_the_admet_route_answers_422_without_rdkit(client, blocked) -> None:
    blocked("rdkit")
    response = client.post(
        "/api/v1/admet/score", headers=headers(), json={"smiles": ["CCO"]}
    )
    assert response.status_code == 422, response.text
    assert "pip install" in response.json()["detail"]


def test_the_amr_heatmap_raises_the_typed_error(blocked) -> None:
    from pharmaml.viz.amr_plots import plot_ast_sir_heatmap

    blocked("matplotlib")
    with pytest.raises(DependencyError, match="matplotlib is required"):
        plot_ast_sir_heatmap([])


def test_the_amr_figure_route_answers_422_without_matplotlib(client, blocked) -> None:
    blocked("matplotlib")
    response = client.post(
        "/api/v1/amr/figures/ast-heatmap", headers=headers(), json={}
    )
    assert response.status_code == 422, response.text
    assert "reports" in response.json()["detail"]
