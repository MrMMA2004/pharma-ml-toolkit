"""part11 Phase Twelve §12.2 — the OpenAPI contract as the single DTO
source.

The committed ``contracts/openapi.json`` is the machine-readable API
contract the frontend's TypeScript client/types are generated or
validated from (openapi-typescript / Orval per the master prompt; NSwag
was the part10 WinUI artifact and is replaced by part11's §2 rules).
The drift gate keeps it honest: a route/schema change without a
re-export turns the suite red.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

# tools/ is a script folder, not an installed package; the drift helper lives
# there so the workflow can run the same comparison from the command line.
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tools"))
from openapi_diff import compare

TEST_TOKEN = "test-session-token-0123456789"
CONTRACT = (
    Path(__file__).resolve().parent.parent.parent
    / "contracts" / "openapi.json"
)


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


class TestContractDrift:
    def test_committed_contract_matches_the_live_schema(self):
        assert CONTRACT.exists(), (
            "contracts/openapi.json missing — run tools/export_openapi.py"
        )
        app = create_app(token=TEST_TOKEN)
        live = json.loads(json.dumps(app.openapi(), sort_keys=True))
        committed = json.loads(CONTRACT.read_text(encoding="utf-8"))
        # The helper groups the difference by section and names each JSON
        # pointer.  A bare dict comparison hid the cause: a dependency bump
        # and a real route change produced the same wall of text.
        matches, lines = compare(live, committed)
        assert matches, (
            "contracts/openapi.json is stale: re-run tools/export_openapi.py\n"
            + "\n".join(lines)
        )

    def test_served_openapi_matches_the_committed_contract(self, client):
        committed = json.loads(CONTRACT.read_text(encoding="utf-8"))
        served = client.get(
            "/api/openapi.json", headers=auth_headers()
        ).json()
        assert served == committed


class TestDriftGateSelfTest:
    """A gate that cannot fail proves nothing, so mutate the input."""

    def test_a_changed_leaf_is_reported(self):
        committed = json.loads(CONTRACT.read_text(encoding="utf-8"))
        live = json.loads(CONTRACT.read_text(encoding="utf-8"))
        live["info"]["title"] = "some other title"
        matches, lines = compare(live, committed)
        assert not matches, "a changed title was not reported"
        assert any("/info/title" in line for line in lines), lines

    def test_a_removed_route_is_reported(self):
        live = json.loads(CONTRACT.read_text(encoding="utf-8"))
        committed = json.loads(CONTRACT.read_text(encoding="utf-8"))
        committed["paths"].pop("/api/v1/health")
        matches, lines = compare(live, committed)
        assert not matches, "a removed route was not reported"
        assert any("/api/v1/health" in line for line in lines), lines

    def test_integer_and_integral_float_json_numbers_are_equivalent(self):
        live = {"components": {"schemas": {"Example": {"minimum": 50.0}}}}
        committed = {"components": {"schemas": {"Example": {"minimum": 50}}}}
        matches, lines = compare(live, committed)
        assert matches, lines
        assert lines == [], lines

    def test_boolean_and_integer_json_values_remain_distinct(self):
        matches, lines = compare({"required": True}, {"required": 1})
        assert not matches
        assert any("/required" in line for line in lines), lines

    def test_an_identical_pair_has_no_lines(self):
        schema = json.loads(CONTRACT.read_text(encoding="utf-8"))
        matches, lines = compare(schema, schema)
        assert matches, lines
        assert lines == [], lines


class TestContractShape:
    def test_every_path_is_versioned_under_api_v1(self):
        schema = json.loads(CONTRACT.read_text(encoding="utf-8"))
        assert schema["paths"]
        for path in schema["paths"]:
            assert path.startswith("/api/v1/"), (
                f"unversioned route escaped the contract: {path}"
            )

    def test_the_database_surface_is_in_the_contract(self):
        schema = json.loads(CONTRACT.read_text(encoding="utf-8"))
        for path in (
            "/api/v1/database",
            "/api/v1/database/jobs",
            "/api/v1/database/preferences",
            "/api/v1/database/preferences/{key}",
            "/api/v1/database/backup",
            "/api/v1/database/restore",
        ):
            assert path in schema["paths"], f"missing {path}"

    def test_the_nine_workspace_domains_are_represented(self):
        schema = json.loads(CONTRACT.read_text(encoding="utf-8"))
        domains = {
            "datasets": "/api/v1/datasets",
            "chemistry": "/api/v1/chemistry/descriptors",
            "ml": "/api/v1/ml/train",
            "dl": "/api/v1/dl/train",
            "semi-supervised": "/api/v1/semi-supervised/train",
            "generative": "/api/v1/generative/rnn/train",
            "docking": "/api/v1/docking/dock",
            "pkpd": "/api/v1/pkpd/catalog",
            "md": "/api/v1/md/analyze",
            "visualization": "/api/v1/visualization/catalog",
            "biology": "/api/v1/biology/analyze",
            "applicability-domain": "/api/v1/applicability-domain/analyze",
            "jobs": "/api/v1/jobs",
            "artifacts": "/api/v1/artifacts",
            "health": "/api/v1/health",
        }
        missing = [
            f"{name} ({path})"
            for name, path in domains.items()
            if path not in schema["paths"]
        ]
        assert not missing, f"workspace domains missing: {missing}"

    def test_health_schema_is_typed(self):
        schema = json.loads(CONTRACT.read_text(encoding="utf-8"))
        health = schema["paths"]["/api/v1/health"]["get"]
        assert "200" in health["responses"]
        ref = health["responses"]["200"].get(
            "content", {}
        ).get("application/json", {}).get("schema", {})
        assert ref.get("$ref") or ref.get("type"), (
            "the health response is untyped in the contract"
        )
