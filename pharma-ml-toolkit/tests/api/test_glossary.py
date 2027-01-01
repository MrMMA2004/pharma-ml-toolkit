"""INT-3 (the roadmap's row 21) — the ``GET /api/v1/glossary`` lane.

The contextual-help layer over the REAL studio glossary engine: the
~45-entry ``GLOSSARY`` dict the Qt Studio has always applied via
``apply_help``, projected as ``{term, short, long}`` rows so the web
frontend's ``HelpTerm`` popover and the Qt tooltips can never drift
apart (one engine, two renderers).

The honest clauses the roadmap pins:

* ``>= 40`` rows, each carrying exactly the three fields, every one a
  non-empty string — a blank explanation would be a tooltip that
  renders nothing;
* the terms are the engine's OWN keys, verbatim — the route never
  re-declares a term, so a missing/extra term is a projection bug this
  test catches by comparing against the live engine import;
* the keys stay UNIQUE (the drift guard's acceptance) — a duplicate
  slug would make ``apply_help`` and the web lookup disagree about
  which entry wins;
* the route is read-only and needs no auth-free surface: the standard
  session guard applies (401 without the token).
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app
from pharmaml.studio.glossary import GLOSSARY

TEST_TOKEN = "test-session-token-0123456789"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


def test_the_route_serves_the_engine_verbatim(client):
    response = client.get("/api/v1/glossary", headers=auth_headers())
    assert response.status_code == 200
    body = response.json()
    assert body["total"] == len(GLOSSARY) >= 40
    rows = body["terms"]
    assert len(rows) == len(GLOSSARY)
    # the projection is the engine's own keys in the engine's own order
    assert [row["term"] for row in rows] == list(GLOSSARY)


def test_every_row_carries_the_three_fields_nonempty(client):
    response = client.get("/api/v1/glossary", headers=auth_headers())
    assert response.status_code == 200
    for row in response.json()["terms"]:
        assert set(row) == {"term", "short", "long"}, row
        for field in ("term", "short", "long"):
            value = row[field]
            assert isinstance(value, str) and value.strip(), (field, row)


def test_the_terms_are_unique(client):
    response = client.get("/api/v1/glossary", headers=auth_headers())
    assert response.status_code == 200
    terms = [row["term"] for row in response.json()["terms"]]
    assert len(terms) == len(set(terms))


def test_the_short_and_long_match_the_engine_entries(client):
    response = client.get("/api/v1/glossary", headers=auth_headers())
    assert response.status_code == 200
    for row in response.json()["terms"]:
        short, explanation = GLOSSARY[row["term"]]
        assert row["short"] == short
        assert row["long"] == explanation


def test_the_lane_sits_behind_the_session_guard():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        response = tc.get("/api/v1/glossary")
        assert response.status_code == 401
