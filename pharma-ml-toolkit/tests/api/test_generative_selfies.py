"""GEN-5 (the roadmap's row 39) — the SELFIES representation mode.

The ``representation: "smiles"|"selfies"`` switch on the prior-train
and optimize requests: the corpus is encoded through the REAL codec
(``chem/selfies_codec.py``) before training, samples decoded for the
working set, the GA's mutation/crossover ride the codec's own
symbol-level operators, and the metrics card (GEN-2) reports validity
1.0 over the admitted working set.

The roadmap's own acceptance drives the file:

* **10k random token edits of encoded strings -> zero decode failures**
  (the codec's own guarantee, pinned at the GRAMMAR level the guarantee
  actually covers -- every edit decodes; the honest RDKit accounting
  rides beside it: default SELFIES semantic constraints admit valence
  states RDKit's model rejects, so decodes RDKit refuses are COUNTED
  and listed, never silently dropped, and the working-set admission is
  decode + RDKit -- 100% valid by construction);
* the prior-train encode accounting (batch report in the corpus
  source, the 5-encodable minimum enforced on the ENCODED set);
* the sample round-trip: the working set is the decoded canonical
  SMILES, every entry RDKit-sanitisable, ``n_raw == n_decoded +
  n_rejected`` (the honest rejected lane);
* the metrics validity 1.0 over the admitted working set;
* the GA round trip: the ranked working set decoded, deterministic
  under the engine's own seeding, the answer carrying the
  representation + the encode report;
* the honest refusals: the structural operators need the SMILES
  grammar (422 with the pointer), a mostly-unencodable corpus is a
  client error on the ENCODED set, the absent optional wheel is the
  honest 422 with the pip hint (never a bare 500);
* the smiles lane unchanged: the default representation answers
  ``"smiles"`` and samples raw strings (the byte-identity regression
  pin).
"""

from __future__ import annotations

import random

import pytest
from fastapi.testclient import TestClient
from rdkit import Chem, RDLogger

from pharmaml.api import create_app
from pharmaml.api.routes import generative
from pharmaml.chem.selfies_codec import (
    SelfiesBatchConversion,
    selfies_to_smiles,
    selfies_tokens,
    semantic_robust_alphabet,
    smiles_to_selfies,
)
from pharmaml.exceptions import DataValidationError

RDLogger.DisableLog("rdApp.*")

TEST_TOKEN = "test-session-token-0123456789"

#: the seeded robustness corpus: 8 drug-like molecules spanning the
#: organic vocabulary (the same corpus the 10k-edit probe corrupts)
ROBUSTNESS_CORPUS = [
    "CCO",
    "c1ccccc1",
    "CC(=O)Oc1ccccc1C(=O)O",
    "CCN",
    "CC(C)Cc1ccc(cc1)C(C)C(=O)O",
    "c1ccc2c(c1)ccc(c2)O",
    "CN1C=NC2=C1C(=O)N(C)C(=O)N2C",
    "CC(=O)Nc1ccc(O)cc1",
]

#: the tiny prior corpus (the 5-encodable minimum comfortably met)
PRIOR_CORPUS = ROBUSTNESS_CORPUS[:6]


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


def _train_selfies_prior(client: TestClient) -> dict:
    """Train + return the sync prior view (the shared fixture body)."""
    response = client.post(
        "/api/v1/generative/rnn/train",
        headers=auth_headers(),
        json={
            "smiles": PRIOR_CORPUS,
            "name": "selfies-prior-test",
            "epochs": 2,
            "embedding_dim": 16,
            "hidden_dim": 24,
            "seed": 42,
            "mode": "sync",
            "representation": "selfies",
        },
    )
    assert response.status_code == 200, response.text
    return response.json()["prior"]


# ---------------------------------------------------------------------------
# the 10k token-edit guarantee (the codec's own, pinned at its level)
# ---------------------------------------------------------------------------
def test_10k_token_edits_zero_grammar_failures() -> None:
    """The roadmap's own acceptance, honestly scoped.

    10,000 random two-symbol edits of the encoded corpus: EVERY edit
    decodes (the grammar-level guarantee SELFIES actually makes -- zero
    ``DecoderError``), and the honest RDKit accounting rides beside it
    (the valence-model gap is counted, never hidden; the working-set
    admission -- decode + RDKit -- is 100% valid by construction).
    """
    alphabet = semantic_robust_alphabet()
    rng = random.Random(42)
    n_edits = 0
    n_grammar_fail = 0
    n_rdkit_refused = 0
    n_admitted = 0
    for smiles in ROBUSTNESS_CORPUS:
        tokens = selfies_tokens(smiles_to_selfies(smiles))
        for _ in range(1250):  # 8 molecules x 1250 = 10,000 edits
            mutant = list(tokens)
            for position in rng.sample(range(len(mutant)), 2):
                mutant[position] = rng.choice(alphabet)
            n_edits += 1
            try:
                decoded = selfies_to_smiles("".join(mutant))
            except DataValidationError:
                n_grammar_fail += 1
                continue
            if Chem.MolFromSmiles(decoded) is None:
                n_rdkit_refused += 1
            else:
                n_admitted += 1
    assert n_edits == 10_000
    # the codec's own guarantee: the grammar never rejects an edit
    assert n_grammar_fail == 0, (
        f"the SELFIES grammar rejected {n_grammar_fail}/10000 edits -- "
        "the robustness guarantee is broken"
    )
    # the honest accounting: every decode RDKit refuses is COUNTED
    # (the known valence-model gap -- never a silent drop), and the
    # working-set admission yields 100% valid molecules
    assert n_admitted + n_rdkit_refused == n_edits
    assert n_admitted > 0


# ---------------------------------------------------------------------------
# the prior-train lane
# ---------------------------------------------------------------------------
def test_selfies_prior_train_carries_the_encode_accounting(client: TestClient) -> None:
    prior = _train_selfies_prior(client)
    assert prior["representation"] == "selfies"
    source = prior["corpus_source"]
    assert source["representation"] == "selfies"
    encode = source["selfies_encode"]
    assert encode["n_input"] == len(PRIOR_CORPUS)
    assert encode["n_encoded"] == len(PRIOR_CORPUS)
    assert encode["n_failed"] == 0
    assert prior["n_train_smiles"] == len(PRIOR_CORPUS)


def test_mostly_unencodable_corpus_is_a_client_error(
    client: TestClient, monkeypatch
) -> None:
    """The 5-encodable minimum enforced on the ENCODED set.

    The encode result is stubbed, so the gate is pinned with or without
    the optional ``selfies`` wheel (the codec itself is tested below).
    """
    monkeypatch.setattr(
        generative,
        "batch_smiles_to_selfies",
        lambda corpus: SelfiesBatchConversion(
            ["[C][C][O]", "[C][C][N]", "[C][c][c][c][c][c][1]", None, None],
            [(3, "not-a-smiles", "unparsable"), (4, "###", "unparsable")],
        ),
    )
    response = client.post(
        "/api/v1/generative/rnn/train",
        headers=auth_headers(),
        json={
            "smiles": ["CCO", "c1ccccc1", "CCN", "not-a-smiles", "###"],
            "mode": "sync",
            "representation": "selfies",
        },
    )
    assert response.status_code == 422
    assert "encoded" in response.json()["detail"]


# ---------------------------------------------------------------------------
# the sample round-trip
# ---------------------------------------------------------------------------
def test_selfies_prior_sample_decodes_the_working_set(client: TestClient) -> None:
    prior = _train_selfies_prior(client)
    response = client.post(
        "/api/v1/generative/rnn/sample",
        headers=auth_headers(),
        json={"prior_id": prior["prior_id"], "n": 24, "seed": 7},
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["representation"] == "selfies"
    assert body["n_sampled"] == len(body["samples"])
    # the working set is 100% RDKit-sanitisable (the admission)
    for smiles in body["samples"]:
        assert Chem.MolFromSmiles(smiles) is not None
    # the honest round-trip accounting: raw == decoded + rejected
    trip = body["roundtrip"]
    assert trip["n_raw"] == trip["n_decoded"] + trip["n_rejected"]
    assert trip["n_decoded"] == body["n_sampled"]
    assert len(trip["rejected"]) <= 20  # the listed prefix cap


def test_metrics_validity_is_one_over_the_selfies_working_set(
    client: TestClient,
) -> None:
    """The GEN-2 metrics card over the admitted working set: 1.0."""
    prior = _train_selfies_prior(client)
    sampled = client.post(
        "/api/v1/generative/rnn/sample",
        headers=auth_headers(),
        json={"prior_id": prior["prior_id"], "n": 24, "seed": 7},
    ).json()
    assert sampled["samples"], "the seeded fixture must decode samples"
    metrics = client.post(
        "/api/v1/generative/metrics",
        headers=auth_headers(),
        json={"generated": sampled["samples"]},
    )
    assert metrics.status_code == 200, metrics.text
    body = metrics.json()
    assert body["valid_fraction"] == 1.0
    assert body["n_valid"] == body["n_generated"]


# ---------------------------------------------------------------------------
# the GA lane
# ---------------------------------------------------------------------------
def test_selfies_optimize_round_trips_the_working_set(client: TestClient) -> None:
    body = {
        "objective": {"kind": "qed"},
        "seed_smiles": ROBUSTNESS_CORPUS[:6],
        "population_size": 8,
        "generations": 3,
        "seed": 42,
        "top_n": 6,
        "mode": "sync",
        "representation": "selfies",
    }
    response = client.post(
        "/api/v1/generative/optimize",
        headers=auth_headers(),
        json=body,
    )
    assert response.status_code == 200, response.text
    optimization = response.json()["optimization"]
    assert optimization["representation"] == "selfies"
    assert optimization["selfies_encode"]["n_encoded"] == 6
    # the ranked working set is decoded canonical SMILES -- every
    # entry RDKit-sanitisable, best first
    for row in optimization["top"]:
        assert Chem.MolFromSmiles(row["smiles"]) is not None
    # deterministic under the engine's own seeding
    again = client.post(
        "/api/v1/generative/optimize", headers=auth_headers(), json=body
    ).json()["optimization"]
    assert again["best"] == optimization["best"]
    assert again["best_score"] == optimization["best_score"]


def test_structural_operators_need_the_smiles_grammar(client: TestClient) -> None:
    for mutation in ("scaffold", "topology", "bioisostere"):
        response = client.post(
            "/api/v1/generative/optimize",
            headers=auth_headers(),
            json={
                "objective": {"kind": "qed"},
                "seed_smiles": ROBUSTNESS_CORPUS[:6],
                "generations": 2,
                "mode": "sync",
                "representation": "selfies",
                "mutation": mutation,
            },
        )
        assert response.status_code == 422
        assert "SMILES grammar" in response.json()["detail"]
    response = client.post(
        "/api/v1/generative/optimize",
        headers=auth_headers(),
        json={
            "objective": {"kind": "qed"},
            "seed_smiles": ROBUSTNESS_CORPUS[:6],
            "generations": 2,
            "mode": "sync",
            "representation": "selfies",
            "crossover": "scaffold_hop",
        },
    )
    assert response.status_code == 422
    assert "SMILES grammar" in response.json()["detail"]


def test_absent_codec_is_the_honest_422(client: TestClient, monkeypatch) -> None:
    """The optional-wheel degrade lane: never a bare 500."""
    from pharmaml.api.routes import generative as route_module
    from pharmaml.exceptions import DependencyError

    def _boom(_corpus):
        raise DependencyError(
            "the optional selfies wheel is not installed -- "
            "pip install 'pharmaml[selfies]'"
        )

    monkeypatch.setattr(route_module, "batch_smiles_to_selfies", _boom)
    response = client.post(
        "/api/v1/generative/rnn/train",
        headers=auth_headers(),
        json={
            "smiles": PRIOR_CORPUS,
            "mode": "sync",
            "representation": "selfies",
        },
    )
    assert response.status_code == 422
    assert "selfies" in response.json()["detail"]
    response = client.post(
        "/api/v1/generative/optimize",
        headers=auth_headers(),
        json={
            "objective": {"kind": "qed"},
            "seed_smiles": PRIOR_CORPUS,
            "generations": 2,
            "mode": "sync",
            "representation": "selfies",
        },
    )
    assert response.status_code == 422
    assert "selfies" in response.json()["detail"]


# ---------------------------------------------------------------------------
# the smiles lane unchanged (the byte-identity regression pin)
# ---------------------------------------------------------------------------
def test_smiles_lane_unchanged(client: TestClient) -> None:
    response = client.post(
        "/api/v1/generative/rnn/train",
        headers=auth_headers(),
        json={
            "smiles": PRIOR_CORPUS,
            "epochs": 1,
            "embedding_dim": 16,
            "hidden_dim": 24,
            "seed": 42,
            "mode": "sync",
        },
    )
    assert response.status_code == 200, response.text
    prior = response.json()["prior"]
    assert prior["representation"] == "smiles"
    assert "selfies_encode" not in prior["corpus_source"]
    sampled = client.post(
        "/api/v1/generative/rnn/sample",
        headers=auth_headers(),
        json={"prior_id": prior["prior_id"], "n": 8, "seed": 7},
    )
    assert sampled.status_code == 200
    body = sampled.json()
    assert body["representation"] == "smiles"
    assert "roundtrip" not in body
