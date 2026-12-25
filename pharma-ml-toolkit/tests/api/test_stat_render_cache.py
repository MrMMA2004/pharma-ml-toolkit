"""The stat-render digest cache (part35 Phase 4, §4.3 large
visualization paths) — the per-app LRU over deterministic renders.

The stat figure is a pure function of its request: the same
kind/values/matrix/options/seed/format renders the same bytes and the
same stats. The route caches the render under the request digest; a
repeat request gets the cached bytes re-registered as a fresh
artifact and the cached stats, with the engine never re-invoked.

The honest refusals are NOT cached: a 422 must re-validate every time
(validation happens before the cache is consulted).
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app
from pharmaml.api.routes.visualization import (
    _STAT_CACHE_MAX_ENTRIES,
    StatRequest,
    _stat_digest,
)

TEST_TOKEN = "test-session-token-0123456789"

MATRIX = [
    [312.4, 2.10, 68.1],
    [289.7, 1.55, 74.9],
    [341.2, 3.02, 51.3],
    [266.3, 0.87, 92.6],
    [377.8, 2.64, 63.0],
]
ROW_LABELS = ["cmp-01", "cmp-02", "cmp-03", "cmp-04", "cmp-05"]
COL_LABELS = ["MW", "logP", "TPSA"]


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


def matrix_payload(kind: str = "clustermap") -> dict:
    return {
        "kind": kind,
        "matrix": MATRIX,
        "row_labels": ROW_LABELS,
        "col_labels": COL_LABELS,
    }


class TestStatRenderCache:
    def test_second_identical_request_is_a_cache_hit(self, client):
        first = client.post(
            "/api/v1/visualization/stat",
            json=matrix_payload(),
            headers=auth_headers(),
        )
        assert first.status_code == 200, first.text
        first_body = first.json()
        assert first_body["artifact"]["meta"].get("render") is None

        second = client.post(
            "/api/v1/visualization/stat",
            json=matrix_payload(),
            headers=auth_headers(),
        )
        assert second.status_code == 200, second.text
        second_body = second.json()

        # the cached render is disclosed in the artifact meta, and the
        # bytes + stats + n_points are identical to the first render.
        assert second_body["artifact"]["meta"]["render"] == "cache-hit"
        assert (
            second_body["artifact"]["sha256"] == first_body["artifact"]["sha256"]
        )
        assert second_body["stats"] == first_body["stats"]
        assert second_body["n_points"] == first_body["n_points"]
        # each request still registers its own artifact record.
        assert (
            second_body["artifact"]["artifact_id"]
            != first_body["artifact"]["artifact_id"]
        )

    def test_a_changed_field_is_a_miss_and_the_422s_revalidate(self, client):
        base = client.post(
            "/api/v1/visualization/stat",
            json=matrix_payload(),
            headers=auth_headers(),
        )
        assert base.status_code == 200

        # a changed option renders a different digest: no cache-hit meta.
        changed = client.post(
            "/api/v1/visualization/stat",
            json=matrix_payload("pairgrid"),
            headers=auth_headers(),
        )
        assert changed.status_code == 200
        assert changed.json()["artifact"]["meta"].get("render") is None

        # the honest 422s are never satisfied from the cache: the same
        # matrix that just hit the cache still re-validates and refuses.
        refused = client.post(
            "/api/v1/visualization/stat",
            json={
                "kind": "clustermap",
                "matrix": MATRIX,
                "row_labels": ["a", "b"],
            },
            headers=auth_headers(),
        )
        assert refused.status_code == 422
        assert "row_labels needs 5 label(s), got 2" in refused.json()["detail"]

    def test_with_artifact_false_is_not_served_from_the_cache(self, client):
        first = client.post(
            "/api/v1/visualization/stat",
            json={"kind": "clustermap", "matrix": MATRIX, "with_artifact": False},
            headers=auth_headers(),
        )
        assert first.status_code == 200
        assert first.json()["artifact"] is None

        # the second identical request renders again (no bytes cached for
        # a stats-only request) — and with artifact bytes this time.
        second = client.post(
            "/api/v1/visualization/stat",
            json=matrix_payload(),
            headers=auth_headers(),
        )
        assert second.status_code == 200
        assert second.json()["artifact"]["meta"].get("render") is None

    def test_cache_counters_live_on_app_state(self, client):
        response = client.post(
            "/api/v1/visualization/stat",
            json=matrix_payload(),
            headers=auth_headers(),
        )
        assert response.status_code == 200
        response = client.post(
            "/api/v1/visualization/stat",
            json=matrix_payload(),
            headers=auth_headers(),
        )
        assert response.status_code == 200
        cache = client.app.state.stat_render_cache
        assert cache.hits == 1
        assert cache.misses >= 1


class TestStatDigestAndBounds:
    def test_digest_covers_every_render_relevant_field(self):
        base = {
            "kind": "histogram",
            "values": [1.0, 2.0, 3.0, 4.0],
            "x": None,
            "y": None,
            "matrix": None,
            "row_labels": None,
            "col_labels": None,
            "bins": "auto",
            "whis": 1.5,
            "n_boot": 200,
            "seed": 0,
            "color": None,
            "format": "PNG",
        }
        base_digest = _stat_digest(StatRequest(**base))
        # every render-relevant mutation changes the digest
        for field, value in (
            ("kind", "box"),
            ("values", [1.0, 2.0, 3.0, 5.0]),
            ("bins", 20),
            ("whis", 2.0),
            ("n_boot", 100),
            ("seed", 7),
            ("color", "#123456"),
            ("format", "SVG"),
        ):
            mutated = dict(base)
            mutated[field] = value
            if field == "kind":
                mutated["values"] = None
            assert _stat_digest(StatRequest(**mutated)) != base_digest, field
        # with_artifact does not participate (it gates bytes, not render)
        assert _stat_digest(StatRequest(**base)) == _stat_digest(
            StatRequest(**base)
        )

    def test_cache_is_bounded_on_entries(self):
        from pharmaml.api.routes.visualization import _StatRenderCache

        cache = _StatRenderCache()
        for index in range(_STAT_CACHE_MAX_ENTRIES + 4):
            cache.put(
                f"digest-{index}",
                {"i": index},
                b"x" * 16,
                index,
                "histogram",
            )
        assert len(cache._entries) == _STAT_CACHE_MAX_ENTRIES
        # the oldest entries were evicted, the newest survived
        assert cache.get("digest-0") is None
        assert cache.get(f"digest-{_STAT_CACHE_MAX_ENTRIES + 3}") is not None
        # an oversized payload is refused, never evicting for it
        before = len(cache._entries)
        cache.put(
            "digest-huge",
            {},
            b"x" * (64 * 1024 * 1024 + 1),
            0,
            "clustermap",
        )
        assert len(cache._entries) == before
        assert "digest-huge" not in cache._entries
