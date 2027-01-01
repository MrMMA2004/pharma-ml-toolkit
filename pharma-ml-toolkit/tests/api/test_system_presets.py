"""INT-4 (the roadmap's row 22) — the ``GET /api/v1/system/presets`` lane.

The memory-aware execution presets, evidenced: the table is the
``pharmaml.utils.resources`` engine's OWN ``PRESETS`` tuple projected
verbatim (no preset re-declared here), the recommendation is the
engine's ``preset_for_low_memory`` verdict made against the LIVE
``snapshot()``, and the threshold the rule uses is reported as the
engine's own default constant (``2 << 30`` bytes = 2 GiB).

The honest clauses the roadmap pins:

* the preset table matches ``PRESETS`` verbatim — key, label, n_jobs,
  chunk_rows and the trades sentence, compared against the live
  engine import, never literals;
* the recommendation obeys the engine's own rule: ``eco`` only when the
  snapshot's ``memory_bytes`` is not None AND under the threshold;
  otherwise ``balanced`` — an unknown memory size is never a
  low-memory signal (§17 E honesty), and this test pins it by
  monkeypatching the snapshot the route reads;
* the threshold constant is the engine's own default (2 GiB);
* ``stored_preset`` echoes the session env override and is read-only
  (a GET never mutates it);
* the lane sits behind the session guard.
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app
from pharmaml.utils import resources as res

TEST_TOKEN = "test-session-token-0123456789"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


def _get(client):
    response = client.get("/api/v1/system/presets", headers=auth_headers())
    assert response.status_code == 200
    return response.json()


def test_the_table_matches_the_engine_verbatim(client):
    body = _get(client)
    rows = body["presets"]
    assert [row["key"] for row in rows] == [p.key for p in res.PRESETS]
    for row, preset in zip(rows, res.PRESETS):
        assert set(row) == {"key", "label", "n_jobs", "chunk_rows", "trades"}
        assert row["label"] == preset.label
        assert row["n_jobs"] == preset.n_jobs
        assert row["chunk_rows"] == preset.chunk_rows
        assert row["trades"] == preset.trades
    # the two policies the engine ships today, by key
    assert {row["key"] for row in rows} == {"balanced", "eco"}


def test_the_recommendation_is_the_engine_rule_on_the_live_snapshot(client):
    body = _get(client)
    recommendation = body["recommendation"]
    assert recommendation["preset"] in {p.key for p in res.PRESETS}
    snap = body["snapshot"]
    assert set(snap) == {"cpu_count", "memory_bytes", "memory_source"}
    assert isinstance(snap["cpu_count"], int) and snap["cpu_count"] >= 1
    if snap["memory_bytes"] is not None:
        expected = (
            "eco" if snap["memory_bytes"] < recommendation["threshold_bytes"]
            else "balanced"
        )
        assert recommendation["preset"] == expected


def test_the_threshold_is_the_engine_own_constant(client):
    body = _get(client)
    assert body["recommendation"]["threshold_bytes"] == 2 << 30
    # and it is the engine function's own default, not a copy that can
    # drift: the signature default and the route report must agree.
    import inspect

    signature = inspect.signature(res.preset_for_low_memory)
    assert signature.parameters["threshold_bytes"].default == 2 << 30


def test_eco_only_when_memory_evidenced_under_the_threshold(client, monkeypatch):
    # under the threshold with evidence -> eco
    monkeypatch.setattr(
        res, "snapshot",
        lambda: res.ResourceSnapshot(cpu_count=2, memory_bytes=1 << 30,
                                     memory_source="meminfo"),
    )
    body = _get(client)
    assert body["recommendation"]["preset"] == "eco"

    # unknown memory -> balanced (never a low-memory signal)
    monkeypatch.setattr(
        res, "snapshot",
        lambda: res.ResourceSnapshot(cpu_count=2, memory_bytes=None,
                                     memory_source="unknown"),
    )
    body = _get(client)
    assert body["recommendation"]["preset"] == "balanced"

    # evidenced but OVER the threshold -> balanced
    monkeypatch.setattr(
        res, "snapshot",
        lambda: res.ResourceSnapshot(cpu_count=2, memory_bytes=8 << 30,
                                     memory_source="meminfo"),
    )
    body = _get(client)
    assert body["recommendation"]["preset"] == "balanced"


def test_stored_preset_is_a_read_only_echo(client, monkeypatch):
    monkeypatch.delenv(res._SETTINGS_ENV, raising=False)
    body = _get(client)
    assert body["stored_preset"] == "balanced"
    monkeypatch.setenv(res._SETTINGS_ENV, "eco")
    body = _get(client)
    assert body["stored_preset"] == "eco"
    # the GET never mutates the session state: the echo follows the env
    monkeypatch.setenv(res._SETTINGS_ENV, "balanced")
    body = _get(client)
    assert body["stored_preset"] == "balanced"


def test_the_lane_sits_behind_the_session_guard():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        response = tc.get("/api/v1/system/presets")
        assert response.status_code == 401
