"""API contract and validation tests for inferential group analysis."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "inferential-session-token-0123456789"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as test_client:
        yield test_client


def _headers() -> dict[str, str]:
    return {"X-Session-Token": TEST_TOKEN}


def _analyze(client: TestClient, groups: list[dict]):
    return client.post(
        "/api/v1/inferential/analyze",
        headers=_headers(),
        json={"groups": groups},
    )


def _groups() -> list[dict]:
    return [
        {"label": "Control", "values": [1.0, 2.0, 3.0, 4.0]},
        {"label": "Dose A", "values": [3.0, 4.0, 5.0, 6.0]},
        {"label": "Dose B", "values": [6.0, 7.0, 8.0, 9.0]},
    ]


def test_welch_anova_and_both_post_hoc_tables_return_named_groups(client):
    response = _analyze(client, _groups())
    assert response.status_code == 200, response.text
    body = response.json()

    assert body["n_groups"] == 3
    assert body["n_observations"] == 12
    assert [group["label"] for group in body["groups"]] == [
        "Control", "Dose A", "Dose B"
    ]
    assert [group["n"] for group in body["groups"]] == [4, 4, 4]
    assert body["anova"]["method"] == "Welch ANOVA"
    assert body["anova"]["F"] > 0
    assert 0 <= body["anova"]["p_value"] <= 1
    assert len(body["tukey"]) == 3
    assert len(body["games_howell"]) == 3

    valid_pairs = {
        ("Control", "Dose A"),
        ("Control", "Dose B"),
        ("Dose A", "Dose B"),
    }
    assert {
        (row["group_a"], row["group_b"]) for row in body["tukey"]
    } == valid_pairs
    assert {
        (row["group_a"], row["group_b"]) for row in body["games_howell"]
    } == valid_pairs
    assert all(0 <= row["p_adjusted"] <= 1 for row in body["tukey"])
    assert all(0 <= row["p_adjusted"] <= 1 for row in body["games_howell"])


def test_duplicate_labels_are_rejected_case_insensitively(client):
    groups = _groups()
    groups[1]["label"] = "control"
    response = _analyze(client, groups)
    assert response.status_code == 422
    assert "labels must be unique" in response.json()["detail"]


def test_blank_group_label_is_rejected(client):
    groups = _groups()
    groups[0]["label"] = "   "
    response = _analyze(client, groups)
    assert response.status_code == 422
    assert "must not be blank" in response.json()["detail"]


def test_constant_group_is_rejected_before_welch_weights_are_calculated(client):
    groups = _groups()
    groups[1]["values"] = [5.0, 5.0, 5.0]
    response = _analyze(client, groups)
    assert response.status_code == 422
    assert "non-zero within-group variance" in response.json()["detail"]


def test_at_least_two_groups_and_two_values_per_group_are_required(client):
    one_group = _analyze(client, _groups()[:1])
    assert one_group.status_code == 422

    too_short = _groups()
    too_short[0]["values"] = [1.0]
    response = _analyze(client, too_short)
    assert response.status_code == 422


def test_total_observation_limit_is_enforced(client):
    groups = [
        {"label": f"Group {index}", "values": [0.0, 1.0] * 5_000}
        for index in range(11)
    ]
    response = _analyze(client, groups)
    assert response.status_code == 422
    assert "total observations exceed" in response.json()["detail"]


def test_inferential_route_requires_session_token(client):
    response = client.post(
        "/api/v1/inferential/analyze",
        json={"groups": _groups()},
    )
    assert response.status_code == 401
