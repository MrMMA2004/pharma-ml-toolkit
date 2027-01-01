"""GEN-4 (the roadmap's row 18) — ``POST /api/v1/generative/mcts-optimize``.

The MCTS molecule designer over the REAL engine
(``pharmaml.generative.mcts.run_mcts_optimization`` — the
ChemTSv2-style one-player game: UCB1/PUCT over SMILES prefixes, the
expansion threshold's adaptive branching, the dedup cache scoring
every distinct canonical molecule once): a managed job with per-cycle
telemetry (the RL lane's event pattern) and cancellation BETWEEN
cycles (the engine's own ``on_iteration`` hook), or sync.

The roadmap's own acceptance drives the file:

* seeded determinism — the same seed answers the same top molecule,
  and the node budget is honored (one history record per cycle, the
  engine's own iteration count echoed in the metadata);
* the extension mode (ChemTSv2's ``--input_smiles``) roots the tree at
  a chosen partial SMILES — the engine's own metadata echo is the pin;
* cancellation mid-run lands CANCELLED (between cycles);
* the honest refusals: an unknown prior (404), a feature-space prior
  (the molecular lane's own pointer), prior_id + corpus both, a
  too-small corpus, an unknown objective kind (the shared builder's
  own 422), a prefix with no room to grow (the DL-1 rule — a doomed
  request is a client error, never an asynchronous job failure);
* a session prior rides the lane as the tree POLICY with its own view
  in the answer.
"""

from __future__ import annotations

import time

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "test-session-token-0123456789"

#: the seeded fixture: 6 cycles, prior_epochs 4, seed 42 —
#: deterministic under the engine's own seeding (the same seed answers
#: the same ranked leaderboard, best molecule first)
MCTS_BODY = {
    "objective": {"kind": "qed"},
    "iterations": 6,
    "prior_epochs": 4,
    "seed": 42,
    "mode": "sync",
}


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


def _mcts(client, **overrides) -> object:
    body = dict(MCTS_BODY)
    body.update(overrides)
    return client.post(
        "/api/v1/generative/mcts-optimize",
        headers=auth_headers(),
        json=body,
    )


def test_seeded_determinism_and_the_node_budget(client):
    r1 = _mcts(client)
    assert r1.status_code == 200, r1.text
    r2 = _mcts(client)
    assert r2.status_code == 200, r2.text

    o1 = r1.json()["optimization"]
    o2 = r2.json()["optimization"]
    # the roadmap's own acceptance clause: same seed, same top molecule
    assert o1["top"][0]["smiles"] == o2["top"][0]["smiles"]
    assert o1["best"] == o2["best"]
    assert o1["best_score"] == pytest.approx(o2["best_score"])

    # the node budget honored: one history record per search cycle, the
    # engine's own iteration count echoed in the metadata
    assert len(o1["history"]) == MCTS_BODY["iterations"]
    assert o1["metadata"]["iterations"] == MCTS_BODY["iterations"]
    assert o1["metadata"]["seed"] == 42
    assert o1["metadata"]["method"] == "mcts"

    # every history record carries the engine's own introspection
    for row in o1["history"]:
        for key in (
            "cycle", "best_score", "best_smiles", "mean_score",
            "n_unique", "n_nodes", "cache_hits",
        ):
            assert key in row, f"the history lost its {key}"

    # the tree's own statistics ride the metadata (never re-derived)
    for key in ("n_nodes", "n_rollouts", "n_cache_hits", "max_depth"):
        assert key in o1["metadata"], f"the metadata lost its {key}"

    # the leaderboard is ranked best-first and carries the best row
    top = o1["top"]
    assert len(top) > 0
    assert [row["score"] for row in top] == sorted(
        [row["score"] for row in top], reverse=True
    )
    assert o1["best_score"] == pytest.approx(top[0]["score"])
    assert "tree search" in r1.json()["note"]


def test_the_extension_mode_roots_the_tree_at_the_prefix(client):
    # ChemTSv2's --input_smiles: root the tree at aspirin's ester head
    # (the engine doc's own example) — the engine's own metadata echo is
    # the pin, the search only explores continuations of the prefix
    r = _mcts(client, prefix="CC(=O)O")
    assert r.status_code == 200, r.text
    o = r.json()["optimization"]
    assert o["metadata"]["prefix"] == "CC(=O)O"
    assert len(o["history"]) == MCTS_BODY["iterations"]
    assert o["metadata"]["method"] == "mcts"


def test_a_session_prior_rides_the_lane_as_the_tree_policy(client):
    # a small molecular prior over the prior-train lane
    r = client.post(
        "/api/v1/generative/rnn/train",
        headers=auth_headers(),
        json={
            "smiles": [
                "CCO", "CCN", "CCC", "CCCO", "CCCN",
                "c1ccccc1", "Cc1ccccc1", "CC(=O)O", "CCN(CC)CC", "CCCC",
            ],
            "epochs": 4,
            "mode": "sync",
        },
    )
    assert r.status_code == 200, r.text
    prior = r.json()["prior"]

    # the session prior's own next-token distribution IS the tree
    # policy the search rides (the engine's own policy protocol)
    r = _mcts(client, prior_id=prior["prior_id"], iterations=5)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["prior"]["prior_id"] == prior["prior_id"]
    assert body["prior"]["n_train_smiles"] == 10
    optimization = body["optimization"]
    assert len(optimization["history"]) == 5
    assert optimization["metadata"]["method"] == "mcts"
    # the engine's own policy vocabulary: an injected callable is
    # "custom" (the default RNN prior would read "smiles-rnn") — the
    # session prior's identity rides the answer's own prior view
    assert optimization["metadata"]["policy"] == "custom"


def test_the_honest_refusal_lanes(client):
    # an unknown prior is a 404
    r = _mcts(client, prior_id="prior-does-not-exist")
    assert r.status_code == 404

    # prior_id AND an inline corpus is a 422 (never silently ignored)
    r = _mcts(
        client, prior_id="prior-x",
        smiles=["CCO", "CCN", "CCC", "CCCC", "CCCO"],
    )
    assert r.status_code == 422
    assert "not both" in r.json()["detail"]

    # a too-small corpus is a 422 (the prior-train lane's own minimum)
    r = _mcts(client, smiles=["CCO", "CCN"])
    assert r.status_code == 422
    assert "at least 5" in r.json()["detail"]

    # an unknown objective kind is a 422 up front (the shared
    # builder's own vocabulary — never an async job failure)
    r = _mcts(client, objective={"kind": "not-a-real-objective"})
    assert r.status_code == 422
    assert "objective" in r.json()["detail"]

    # a prefix with no room to grow is a 422 UP FRONT (the DL-1 rule:
    # the engine's own bound mirrored in the route — a doomed request
    # is a client error, never an asynchronous job failure)
    r = _mcts(client, prefix="C" * 80, max_len=80)
    assert r.status_code == 422
    assert "no room to grow" in r.json()["detail"]

    # a doomed tree_policy literal is a 422 (the engine's own
    # vocabulary pinned by the request model)
    r = _mcts(client, tree_policy="neither")
    assert r.status_code == 422

    # a feature-space prior is refused with the molecular pointer:
    # train a feature prior over the GAN lane first (a 2-feature
    # dataset uploaded through the standard datasets route)

    import pandas as pd

    feature_csv = pd.DataFrame(
        {"x1": [0.1 * i for i in range(40)],
         "x2": [0.05 * i for i in range(40)],
         "y": [i % 2 for i in range(40)]}
    ).to_csv(index=False).encode("utf-8")
    r = client.post(
        "/api/v1/datasets",
        headers=auth_headers(),
        files={"file": ("mcts-feat.csv", feature_csv, "text/csv")},
        data={"target": "y", "mode": "sync"},
    )
    assert r.status_code == 200, r.text
    feature_dataset_id = r.json()["dataset"]["dataset_id"]
    r = client.post(
        "/api/v1/generative/gan/train",
        headers=auth_headers(),
        json={
            "dataset_id": feature_dataset_id,
            "epochs": 3,
            "mode": "sync",
        },
    )
    assert r.status_code == 200, r.text
    feature_prior_id = r.json()["prior"]["prior_id"]
    r = _mcts(client, prior_id=feature_prior_id)
    assert r.status_code == 422
    assert "MOLECULAR prior" in r.json()["detail"]


def test_cancellation_lands_between_cycles(client):
    r = _mcts(client, mode="job", iterations=400)
    assert r.status_code == 200, r.text
    job_id = r.json()["job"]["job_id"]
    cancel = client.post(
        f"/api/v1/jobs/{job_id}/cancel", headers=auth_headers()
    )
    assert cancel.status_code in (200, 202), cancel.text
    state = None
    for _ in range(240):
        state = client.get(
            f"/api/v1/jobs/{job_id}", headers=auth_headers()
        ).json()["state"]
        if state in ("COMPLETED", "FAILED", "CANCELLED"):
            break
        time.sleep(0.25)
    assert state == "CANCELLED", (
        "cancellation between MCTS cycles must land CANCELLED (the "
        f"RL lane's own precedent); got {state}"
    )
