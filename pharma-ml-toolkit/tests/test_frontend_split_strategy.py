"""The split-strategy drift guard (DS-1 + ML-3, the roadmap's first rows).

The strategy lane spans three sources that must never drift apart:

* the engine's vocabulary — ``pharmaml.ml.splits.SPLIT_STRATEGIES``;
* the route's request Literals — ``routes/datasets.py:SplitRequest``
  (DS-1) and ``routes/ml.py:TrainSplitSpec`` (ML-3, the train lane's
  ``split`` section);
* the frontend's copies — the generated OpenAPI contract the service
  client types ride, and the page's own selector options / the client
  parser's literal lists.

This guard parses the REAL sources (the house pattern — no fabricated
fixtures): a strategy added to the engine without the route, the
contract, the parser, and the page selector turning red here before
the frontend silently drifts.

Pins (the roadmap's DS-1 acceptance, the drift-guard clause):
* the route Literal set == the engine's ``SPLIT_STRATEGIES``;
* the contract's SplitRequest schema carries the enum + the column
  fields (the generated-types lane);
* the page offers every engine strategy + the group-column gate +
  the shared-groups leakage verdict;
* the client parser's literal list == the engine's set;
* the census response fields (``group_census`` / ``shared_groups`` /
  ``top_groups``) exist on both ends of the JSON boundary.

ML-3 pins (the train lane's own acceptance, same clause):
* ``TrainSplitSpec``'s strategy Literal == the engine's set;
* the contract's TrainRequest.split -> TrainSplitSpec schema carries
  the same enum (the generated-types lane);
* the ML page's Configure Split/CV selector offers every engine
  strategy + the legacy "none" lane + the group-column gate;
* the ml client parser's ``TRAIN_SPLIT_STRATEGY_LITERALS`` == the
  engine's set, and the carve block's census fields narrow on both
  ends of the JSON boundary.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

from pharmaml.ml.splits import SPLIT_STRATEGIES

REPO = Path(__file__).resolve().parent.parent
ROUTES = REPO / "src" / "pharmaml" / "api" / "routes" / "datasets.py"
ML_ROUTES = REPO / "src" / "pharmaml" / "api" / "routes" / "ml.py"
CONTRACT = REPO / "contracts" / "openapi.json"
PAGE = REPO / "frontend" / "src" / "features" / "datasets" / "DatasetsPage.tsx"
CLIENT = REPO / "frontend" / "src" / "services" / "datasets" / "client.ts"
ML_PAGE = REPO / "frontend" / "src" / "features" / "ml" / "MLPage.tsx"
# r765: the preprocess/split-CV stage bodies moved into the extracted
# PreprocessSplitLane module (the part35 Phase-3 continuation, TRUE merge
# c668151d) — the split-strategy selector and the gate-hint lookup live
# there now; the pins read the module the content actually ships in.
ML_SPLIT_LANE = REPO / "frontend" / "src" / "features" / "ml" / "PreprocessSplitLane.tsx"
ML_TRAIN_EVAL = REPO / "frontend" / "src" / "features" / "ml" / "TrainEvaluateLane.tsx"
ML_CLIENT = REPO / "frontend" / "src" / "services" / "ml" / "client.ts"
# r769: the part35 Phase 3 split moved the stage-result builder (and its
# honest-sides readout) out of MLPage.tsx into mlPageStageResult.ts -- the
# readout pins read the module the content actually ships in.
ML_STAGE_RESULT = (
    REPO / "frontend" / "src" / "features" / "ml" / "mlPageStageResult.ts"
)


def _route_strategy_literals() -> set[str]:
    src = ROUTES.read_text(encoding="utf-8")
    m = re.search(
        r"strategy:\s*Literal\[(.*?)]\s*\|\s*None", src, re.DOTALL
    )
    assert m, "SplitRequest no longer declares the strategy Literal"
    return set(re.findall(r'"([a-z_]+)"', m.group(1)))


def _client_strategy_literals() -> set[str]:
    src = CLIENT.read_text(encoding="utf-8")
    m = re.search(
        r"const STRATEGY_LITERALS[^=]*=\s*\[(.*?)];", src, re.DOTALL
    )
    assert m, "client.ts no longer declares STRATEGY_LITERALS"
    return set(re.findall(r'"([a-z_]+)"', m.group(1)))


def _page_option_values() -> set[str]:
    src = PAGE.read_text(encoding="utf-8")
    m = re.search(
        r"value=\{splitStrategy\}(.*?)</select>", src, re.DOTALL
    )
    assert m, "the page's split strategy selector is gone"
    return set(re.findall(r'value="([a-z_]+)"', m.group(1)))


def _ml_route_strategy_literals() -> set[str]:
    src = ML_ROUTES.read_text(encoding="utf-8")
    m = re.search(
        r"class TrainSplitSpec\(BaseModel\):.*?strategy:\s*Literal\[(.*?)]",
        src,
        re.DOTALL,
    )
    assert m, "TrainSplitSpec no longer declares the strategy Literal"
    return set(re.findall(r'"([a-z_]+)"', m.group(1)))


def _ml_client_train_literals() -> set[str]:
    src = ML_CLIENT.read_text(encoding="utf-8")
    m = re.search(
        r"const TRAIN_SPLIT_STRATEGY_LITERALS[^=]*=\s*\[(.*?)];",
        src,
        re.DOTALL,
    )
    assert m, "ml/client.ts no longer declares TRAIN_SPLIT_STRATEGY_LITERALS"
    return set(re.findall(r'"([a-z_]+)"', m.group(1)))


def _ml_split_lane_option_values() -> set[str]:
    # r765 re-point: the selector moved from MLPage.tsx into the
    # PreprocessSplitLane module (the part35 split/CV extraction).
    src = ML_SPLIT_LANE.read_text(encoding="utf-8")
    m = re.search(
        r"value=\{splitStrategy\}(.*?)</select>", src, re.DOTALL
    )
    assert m, "the ML split lane's strategy selector is gone"
    return set(re.findall(r'value="([a-z_]+)"', m.group(1)))


class TestStrategyVocabulary:
    """One engine vocabulary, four carriers — never two sets."""

    def test_route_literal_set_equals_the_engine(self):
        assert _route_strategy_literals() == set(SPLIT_STRATEGIES)

    def test_client_parser_literals_equal_the_engine(self):
        assert _client_strategy_literals() == set(SPLIT_STRATEGIES)

    def test_page_selector_offers_the_engine_set(self):
        options = _page_option_values()
        assert set(SPLIT_STRATEGIES) <= options
        assert "auto" in options  # the legacy stratify-toggle lane


class TestTrainLaneVocabulary:
    """ML-3 — the same engine vocabulary on the train lane's carriers."""

    def test_train_route_literal_set_equals_the_engine(self):
        assert _ml_route_strategy_literals() == set(SPLIT_STRATEGIES)

    def test_train_client_literals_equal_the_engine(self):
        assert _ml_client_train_literals() == set(SPLIT_STRATEGIES)

    def test_train_page_selector_offers_the_engine_set(self):
        options = _ml_split_lane_option_values()
        assert set(SPLIT_STRATEGIES) <= options
        assert "none" in options  # the legacy full-frame lane


class TestContractCarriesTheFields:
    """The generated-types lane: the contract is the single DTO source."""

    def test_split_request_schema_has_the_strategy_fields(self):
        contract = json.loads(CONTRACT.read_text(encoding="utf-8"))
        schema = contract["components"]["schemas"]["SplitRequest"]
        props = schema["properties"]
        values = set()
        for part in props["strategy"]["anyOf"]:
            if "enum" in part:
                values |= set(part["enum"])
        assert values == set(SPLIT_STRATEGIES)
        # Optional[str] rides anyOf(string, null) — both column fields
        assert {"type": "string"} in props["smiles_column"]["anyOf"]
        assert {"type": "string"} in props["group_column"]["anyOf"]

    def test_train_request_split_section_carries_the_enum(self):
        contract = json.loads(CONTRACT.read_text(encoding="utf-8"))
        schemas = contract["components"]["schemas"]
        split_prop = schemas["TrainRequest"]["properties"]["split"]
        refs = {
            part["$ref"]
            for part in split_prop["anyOf"]
            if "$ref" in part
        }
        assert refs == {"#/components/schemas/TrainSplitSpec"}
        spec = schemas["TrainSplitSpec"]
        assert set(spec["properties"]["strategy"]["enum"]) == set(
            SPLIT_STRATEGIES
        )
        assert spec["required"] == ["strategy"]
        assert "smiles_column" in spec["properties"]
        assert "group_column" in spec["properties"]
        assert "test_size" in spec["properties"]


class TestPageAndParserContract:
    """The census verdict and the honest gate stay in the sources."""

    def test_page_pins_the_leakage_verdict_and_the_group_gate(self):
        src = PAGE.read_text(encoding="utf-8")
        # (the r537-541 lane moved the group-strategy verdict lines and
        # the gate hint into the datasetsSplitLeakageAudit branch — the
        # page consumes the splitStrings lookups and the frozen anchors
        # live in en.ts; the r498 truing class, the intent unchanged)
        assert "splitStrings.sharedGroupsZeroLead" in src  # the 0 verdict
        assert "splitStrings.sharedGroupsLeakTemplate" in src  # the verdict
        assert "splitStrings.groupColumnRequiredNote" in src  # the gate hint
        _en = (
            REPO / "frontend" / "src" / "services" / "i18n" / "en.ts"
        ).read_text(encoding="utf-8")
        assert (
            'sharedGroupsZeroLead: "0 shared groups across sides — the '
            'honest holdout",'
        ) in _en
        assert (
            'sharedGroupsLeakTemplate: "{0} shared groups across sides — a '
            'leakage verdict, not a warning.",'
        ) in _en
        assert (
            "groupColumnRequiredNote: \"The group strategy needs an explicit "
            "group column — group labels are never guessed.\","
        ) in _en
        # the run button stays gated without a group column
        assert 'splitStrategy === "group" && splitGroupColumn === ""' in src
        # the census readout renders per-side group counts
        assert "group_census" in src and "n_groups" in src

    def test_route_response_carries_the_census_fields(self):
        src = ROUTES.read_text(encoding="utf-8")
        assert '"group_census"' in src
        assert '"shared_groups"' in src
        assert '"top_groups"' in src

    def test_client_parser_narrows_the_census(self):
        src = CLIENT.read_text(encoding="utf-8")
        assert "parseGroupCensus" in src
        assert "shared_groups" in src
        assert "top_groups" in src

    def test_ml_page_pins_the_leakage_verdict_and_the_group_gate(self):
        src = ML_PAGE.read_text(encoding="utf-8")
        # r765 addendum-3 re-point: the TrainEvaluateLane extraction (d406b51a)
        # moved the carve/verdict strings, the group-gate expression and the
        # census readout out of MLPage.tsx -- the pins follow the lane module
        # (the r765 stale-source-pin precedent, third of the class).
        lane = ML_TRAIN_EVAL.read_text(encoding="utf-8")
        assert "mlTrainStrings.carveZeroSharedLead" in lane  # the honest carve
        assert "mlTrainStrings.sharedGroupsLeakageTemplate" in lane  # the verdict
        # (r501-530 lanes, the r498 truing class: the verdict templates moved
        # to the ``mlTrain`` branch -- the lookup pins, intent unchanged)
        # the r497 lane: the gate hint rides the live locale through the
        # mlSplitCV branch (the page renders the lookup; the i18n guard
        # freezes the English anchor verbatim)
        # r765 re-point: the gate-hint lookup moved into the
        # PreprocessSplitLane module (the part35 split/CV extraction).
        assert "splitStrings.groupColumnRequiredNote" in ML_SPLIT_LANE.read_text(encoding="utf-8")  # the gate hint lookup
        # the train button stays gated without a group column
        assert (
            'splitStrategy === "group" && splitGroupColumn === ""' in lane
        )
        # the carve readout renders the census + per-side group counts
        assert "group_census" in lane and "n_groups" in lane

    def test_train_route_response_carries_the_census_fields(self):
        src = ML_ROUTES.read_text(encoding="utf-8")
        assert '"group_census"' in src
        assert '"shared_groups"' in src
        assert '"top_groups"' in src

    def test_ml_client_parser_narrows_the_carve_block(self):
        src = ML_CLIENT.read_text(encoding="utf-8")
        assert "parseTrainSplitBlock" in src
        assert "shared_groups" in src
        assert "top_groups" in src
        # the honest sides readout: the fit saw the train side only (the
        # readout builder rides the extracted stage-result module)
        assert "n_train_rows" in ML_STAGE_RESULT.read_text(encoding="utf-8")
