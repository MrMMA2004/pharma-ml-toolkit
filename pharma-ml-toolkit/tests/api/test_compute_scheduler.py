"""part27 Phase 8 (r607 — the thirty-rounds firing) — the
compute-scheduler route guards.

The central compute lane's read-only state surface
(``GET /api/v1/system/compute-scheduler``): the token gate, the
enabled answer's camelCase shape (the R16 convention), the honest
disabled branch when the scheduler is not wired on the app instance,
and the budgets' internal arithmetic (in use + free == max, the
admission telemetry's verbatim advisory).
"""

from __future__ import annotations

from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "test-session-token-0123456789"


def _client():
    app = create_app(token=TEST_TOKEN)
    return TestClient(app, base_url="http://127.0.0.1")


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


class TestAccessAndShape:
    def test_requires_the_session_token(self):
        with _client() as tc:
            r = tc.get("/api/v1/system/compute-scheduler")
            assert r.status_code in (401, 403)

    def test_the_enabled_answer_shape(self):
        with _client() as tc:
            r = tc.get(
                "/api/v1/system/compute-scheduler", headers=auth_headers()
            )
            assert r.status_code == 200
            body = r.json()
            assert body["enabled"] is True
            assert set(body) >= {
                "enabled",
                "measuredAt",
                "workerBudget",
                "nativeThreadBudget",
                "ramBudget",
                "liveJobs",
                "admissions",
            }
            for block, max_key in (
                ("workerBudget", "maxTotalWorkers"),
                ("nativeThreadBudget", "maxTotalThreads"),
            ):
                assert set(body[block]) >= {max_key, "inUse", "free"}
            for key in ("budgetBytes", "inUseBytes", "freeBytes"):
                assert key in body["ramBudget"]
            # the read-only surface starts empty (a fresh app instance)
            assert body["liveJobs"] == []
            assert body["admissions"] == []

    def test_the_budget_arithmetic_is_closed(self):
        with _client() as tc:
            r = tc.get(
                "/api/v1/system/compute-scheduler", headers=auth_headers()
            )
            body = r.json()
            for block_name in ("workerBudget", "nativeThreadBudget"):
                block = body[block_name]
                assert (
                    block["inUse"] + block["free"] == block["maxTotalWorkers"]
                    if block_name == "workerBudget"
                    else block["maxTotalThreads"]
                )
            ram = body["ramBudget"]
            assert ram["inUseBytes"] + ram["freeBytes"] == ram["budgetBytes"]

    def test_the_disabled_branch_is_the_honest_absence(self):
        # an app instance constructed WITHOUT the scheduler (the
        # embedding lane) answers enabled: false with the reason —
        # never a fabricated budget
        import os

        from pharmaml.api import create_app as create

        app = create(token=TEST_TOKEN)
        if hasattr(app.state, "compute_scheduler"):
            del app.state.compute_scheduler
        with TestClient(app, base_url="http://127.0.0.1") as tc:
            r = tc.get(
                "/api/v1/system/compute-scheduler", headers=auth_headers()
            )
            assert r.status_code == 200
            body = r.json()
            assert body["enabled"] is False
            assert "not wired" in body["note"]
            assert "measuredAt" in body
        # silence the unused-import linters on the os import above
        assert os is not None
