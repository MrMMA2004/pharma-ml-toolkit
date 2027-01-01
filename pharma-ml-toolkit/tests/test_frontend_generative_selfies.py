"""The GEN-5 SELFIES-representation drift guard (the roadmap's row 39).

The lane spans four sources that must never drift apart:

* the engine -- ``generative/genetic.py``'s ``representation`` parameter
  (the SELFIES genome vocabulary: decode + RDKit admission, the
  symbol-level mutation over the codec's own semantic-robust alphabet,
  the token-level splice, the decoded working set) and
  ``generative/rnn.py``'s ``tokenizer`` parameter (the symbol
  vocabulary a SELFIES prior trains over);
* the route -- ``routes/generative.py``'s ``representation`` switch on
  the prior-train + optimize requests (the codec's batch encode with
  the honest per-row accounting, the 5-encodable minimum on the
  ENCODED set, the sample decode with the round-trip accounting, the
  structural-operator 422, the absent-wheel honest 422);
* the client + the generated contract -- ``services/generative/
  client.ts``'s representation passthrough on train/optimize, the
  PriorView/SampleResponse mirrors, and the regenerated ``api.d.ts``
  carrying the representation fields;
* the page -- ``GenerativePage.tsx``'s shared representation chips on
  BOTH configure cards (the prior lane's and the evolution lane's),
  the visible structural-operator reset, and the sample card's honest
  round-trip line;

plus the lane's own API suite -- ``tests/api/test_generative_selfies.py``
(the 10k token-edit guarantee, the encode accounting, the round trip,
the metrics validity 1.0, the GA round trip, the refusals) and the
vitest pair -- ``SelfiesLane.test.tsx``.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
PAGE = REPO / "frontend" / "src" / "features" / "generative" / "GenerativePage.tsx"
CLIENT = REPO / "frontend" / "src" / "services" / "generative" / "client.ts"
VITEST = (
    REPO / "frontend" / "src" / "features" / "generative" / "__tests__"
    / "SelfiesLane.test.tsx"
)
API_SUITE = REPO / "tests" / "api" / "test_generative_selfies.py"
ROUTE = REPO / "src" / "pharmaml" / "api" / "routes" / "generative.py"
ENGINE = REPO / "src" / "pharmaml" / "generative" / "genetic.py"
# (r474) the engine module split along the GeneticOptimizer class boundary
# into the hub + _genetic_scaffold.py (the Murcko split / decoration pool /
# scaffold mutation / operator book) + _genetic_optimizer.py (the class,
# the runner, _validated_score); the source-text assertions below must
# span the whole surface, exactly as they spanned the one file before.
ENGINE_SURFACE = [
    REPO / "src" / "pharmaml" / "generative" / "genetic.py",
    REPO / "src" / "pharmaml" / "generative" / "_genetic_scaffold.py",
    REPO / "src" / "pharmaml" / "generative" / "_genetic_optimizer.py",
]
RNN = REPO / "src" / "pharmaml" / "generative" / "rnn.py"
CODEC = REPO / "src" / "pharmaml" / "chem" / "selfies_codec.py"
CONTRACT = REPO / "contracts" / "openapi.json"
GENERATED = REPO / "frontend" / "src" / "types" / "api.d.ts"
STORES = REPO / "src" / "pharmaml" / "runtime" / "stores.py"


def _route() -> str:
    return ROUTE.read_text(encoding="utf-8")


def _client() -> str:
    return CLIENT.read_text(encoding="utf-8")


def _page() -> str:
    return PAGE.read_text(encoding="utf-8")


def test_the_engine_serves_the_selfies_genome_vocabulary() -> None:
    """The GA's representation parameter over the codec's own pieces."""
    src = "\n".join(p.read_text(encoding="utf-8") for p in ENGINE_SURFACE)
    # the switch itself + the honest guards
    assert 'representation: str = "smiles"' in src
    assert "the SELFIES representation needs the optional" in src
    assert "need the SMILES grammar" in src
    # the codec's own operators, never a second grammar authority
    assert "from pharmaml.chem.selfies_codec import (" in src
    assert "semantic_robust_alphabet" in src
    assert "selfies_to_smiles" in src
    assert "selfies_tokens" in src
    # the decode + RDKit admission (the valence-gap honesty)
    assert "_decode_genome" in src
    assert "RDKit stays the final arbiter" in "\n".join(p.read_text(encoding="utf-8") for p in ENGINE_SURFACE)
    # the decoded working set in the result + the history
    assert "smiles_list = [self._working(smiles) for smiles, _ in ranked_all]" in src
    # the smiles lane stays byte-identical (the default + the same
    # canonical_smiles call in _canonical)
    assert 'return canonical_smiles(candidate)' in src


def test_the_rnn_trains_over_the_symbol_vocabulary() -> None:
    """The SELFIES prior's tokenizer: symbols, not characters."""
    src = RNN.read_text(encoding="utf-8")
    assert 'tokenizer: str = "char"' in src
    assert "selfies_tokens" in src
    # the char lane stays the historical one (byte-identical split)
    assert "return [char for char in str(text)]" in src
    # the copy carries the tokenizer (the RL/frozen-prior pattern)
    assert "tokenizer=self.tokenizer" in src


def test_the_route_carries_the_switch_and_the_honest_lanes() -> None:
    src = _route()
    # the request models carry the switch
    assert 'representation: Literal["smiles", "selfies"] = "smiles"' in src
    assert src.count('representation: Literal["smiles", "selfies"] = "smiles"') == 2
    # the encode lane: the codec's batch report + the ENCODED-set minimum
    assert "_encode_corpus" in src
    assert "corpus rows encoded" in src
    # the sample decode lane: the round-trip accounting
    assert '"representation": "selfies"' in src
    assert '"roundtrip"' in src
    assert "n_raw" in src and "n_rejected" in src
    # the structural-operator refusal + the absent-wheel 422
    assert "SMILES grammar" in src
    assert "except (DataValidationError, DependencyError)" in src
    # the GA's genome-length scaling (the honest knob note)
    assert "SELFIES genomes run longer" in src


def test_the_prior_record_carries_the_representation() -> None:
    src = STORES.read_text(encoding="utf-8")
    assert 'representation: str = "smiles"' in src
    assert '"representation": self.representation,' in src


def test_the_codec_exposes_the_robust_alphabet() -> None:
    """The public helper the engine's symbol mutation draws from."""
    src = CODEC.read_text(encoding="utf-8")
    assert "def semantic_robust_alphabet() -> list[str]:" in src
    assert "get_semantic_robust_alphabet" in src


def test_the_contract_and_generated_types_carry_the_switch() -> None:
    contract = json.loads(CONTRACT.read_text(encoding="utf-8"))
    for schema in ("PriorTrainRequest", "OptimizeRequest"):
        props = contract["components"]["schemas"][schema]["properties"]
        assert props["representation"]["enum"] == ["smiles", "selfies"], (
            f"{schema}.representation drifted from the two-lane switch"
        )
    generated = GENERATED.read_text(encoding="utf-8")
    assert generated.count('representation: "smiles" | "selfies";') >= 2, (
        "the generated api.d.ts lost the representation fields -- "
        "re-run `npm run generate:types`"
    )


def test_the_client_mirrors_the_lane() -> None:
    src = _client()
    # the passthrough on both requests
    assert src.count('representation: options.representation ?? "smiles"') == 2
    # the view + sample mirrors
    assert "readonly representation: string;" in src
    assert "SampleRoundtrip" in src
    assert "n_raw" in src and "n_decoded" in src and "n_rejected" in src
    # the parser defaults the smiles lane honestly (no implied selfies)
    assert 'typeof r["representation"] === "string" ? r["representation"] : "smiles"' in src


def test_the_page_renders_the_switch_on_both_cards() -> None:
    src = _page()
    # ONE shared state, TWO chip rows (the prior card + the evolution
    # card -- one .map literal per card)
    assert src.count('aria-pressed={representation === mode}') == 2
    assert src.count('setRepresentation(mode);') == 2
    # the visible structural-operator reset (never a silent coercion)
    assert src.count('setGaMutationMode("uniform");') >= 2
    assert src.count('setGaCrossoverMode("splice");') >= 2
    # the honest hints ride both cards
    # (the r550-552 lane moved the two cards' SELFIES hints into the
    # generativeConstraints branch — the page consumes the
    # constraintStrings lookups and the frozen anchors live in en.ts;
    # the r498 truing class, the intent unchanged)
    assert "constraintStrings.selfiesPriorHint" in src
    assert "constraintStrings.selfiesEvolutionHint" in src
    _en = (REPO / "frontend" / "src" / "services" / "i18n" / "en.ts").read_text(
        encoding="utf-8"
    )
    assert "encoded through the SELFIES codec" in _en
    assert "the evolution runs over SELFIES genomes" in _en
    # the sample card's round-trip line
    # (the r550-552 lane moved the round-trip accounting into the
    # generativeGenerate branch's roundtripTemplate — the page consumes
    # the lookup and the frozen anchor lives in en.ts; the r498 truing
    # class, the intent unchanged)
    assert "generateStrings.roundtripTemplate" in src
    assert 'roundtripTemplate: "round-trip: {0}/{1} genomes decoded' in _en
    assert "never silently dropped" in src
    # the wire passthrough on both calls
    assert src.count("        representation,\n") >= 2


def test_the_vitest_pair_pins_the_flow() -> None:
    src = VITEST.read_text(encoding="utf-8")
    # the visible reset + the wire passthrough
    assert "resets the structural operators visibly" in src
    assert 'options.representation).toBe("selfies")' in src
    # the round-trip rendering clause (the regex escapes the slash)
    assert "round-trip: 18\\/24 genomes decoded" in src


def test_the_api_suite_pins_the_roadmaps_acceptance() -> None:
    src = API_SUITE.read_text(encoding="utf-8")
    # the 10k token-edit guarantee (the codec's own, honestly scoped)
    assert "n_edits == 10_000" in src
    assert "n_grammar_fail == 0" in src
    # the valence-gap honesty (counted, never hidden)
    assert "n_rdkit_refused" in src
    # the metrics validity 1.0 over the admitted working set
    assert 'body["valid_fraction"] == 1.0' in src
    # the refusals
    assert "SMILES grammar" in src
    assert "honest_422" in src


def test_the_roadmap_row_is_scoped() -> None:
    """The row's own text names the lane this guard pins."""
    roadmap = (REPO / "docs" / "QA" / "WORKFLOW_ENHANCEMENT_ROADMAP.md").read_text(
        encoding="utf-8"
    )
    assert "GEN-5 — A SELFIES representation mode for the generators" in roadmap
    assert re.search(r"representation: \"smiles\"\|\"selfies\"", roadmap)
