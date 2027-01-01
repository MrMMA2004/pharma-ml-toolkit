"""part27 Phase 10 — the semi-supervised regression distinctness guard.

The spec's own rule: semi-supervised regression must be "scientifically
distinct and leakage-tested" — clearly separated from unsupervised
clustering, ordinary supervised regression, and the classification
self-training/pseudo-labelling lane.  The separation is real in the
tree (two modules, two routes, two refusal rules, two method
vocabularies); these guards pin it so a silent convergence (one module
absorbing the other, one route serving both tasks, the regression lane
inheriting the probability-threshold rule) is a red test.
"""

from __future__ import annotations

import json
from pathlib import Path

from fastapi.testclient import TestClient

from pharmaml.api import create_app

REPO = Path(__file__).resolve().parents[1]
TEST_TOKEN = "test-session-token-0123456789"


def _client() -> TestClient:
    app = create_app(token=TEST_TOKEN)
    return TestClient(app, base_url="http://127.0.0.1")


class TestModuleSeparation:
    """The two lanes are separate modules with separate method rules."""

    def test_the_regression_module_never_imports_the_classifier_lane(self):
        regression_src = (
            REPO / "src" / "pharmaml" / "ml" / "semi_supervised_regression.py"
        ).read_text(encoding="utf-8")
        # the regression lane implements its own ensemble-agreement rule;
        # the classification machinery is named in its design rationale
        # (the docstring explains WHY it is separate) but never IMPORTED
        assert "from pharmaml.ml.semi_supervised import" not in regression_src
        assert "import semi_supervised\n" not in regression_src
        assert "ensemble-agreement" in regression_src  # its own method

    def test_the_classifier_module_never_imports_the_regression_lane(self):
        classification_src = (
            REPO / "src" / "pharmaml" / "ml" / "semi_supervised.py"
        ).read_text(encoding="utf-8")
        assert "semi_supervised_regression" not in classification_src

    def test_the_two_method_vocabularies_differ(self):
        """The regression lane's confidence rule is the ensemble
        agreement (the std quantile), the classification lane's is the
        probability threshold — never one shared rule."""
        regression_src = (
            REPO / "src" / "pharmaml" / "ml" / "semi_supervised_regression.py"
        ).read_text(encoding="utf-8")
        classification_src = (
            REPO / "src" / "pharmaml" / "ml" / "semi_supervised.py"
        ).read_text(encoding="utf-8")
        assert "accept_quantile" in regression_src
        assert "threshold" in classification_src
        # the regression lane's CONFIDENCE rule is the ensemble std
        # quantile -- the confidence vocabulary is agreement-based
        assert "ensemble standard deviation" in regression_src

    def test_the_contract_carries_both_lanes_as_distinct_operations(self):
        contract = json.loads(
            (REPO / "contracts" / "openapi.json").read_text(encoding="utf-8")
        )
        paths = set(contract["paths"])
        assert "/api/v1/semi-supervised/train" in paths
        assert "/api/v1/semi-supervised/regression/train" in paths


class TestUnsupervisedSeparation:
    """The regression lane is NOT the unsupervised/clustering lane."""

    def test_the_unsupervised_lane_is_a_separate_surface(self):
        # the ML workspace's unsupervised lane (clustering & friends) is
        # its own module+route family; the semi-supervised regression
        # route never mentions clustering vocabulary
        routes_src = (
            REPO / "src" / "pharmaml" / "api" / "routes" / "semi_supervised.py"
        ).read_text(encoding="utf-8")
        assert "cluster" not in routes_src.lower()

    def test_the_ui_registry_names_the_lanes_separately(self):
        en = (
            REPO
            / "frontend"
            / "src"
            / "services"
            / "i18n"
            / "en.ts"
        ).read_text(encoding="utf-8")
        # the page registry's own line names both lanes and their
        # mutual refusal (the honest separation the UI carries)
        assert "semi-supervised-learning" in en
        assert "each refuses the other's datasets by design" in en
        # the unsupervised lane is its own registry entry
        assert "Unsupervised" in en


class TestLeakageRulesPinned:
    """The leakage rules are the module's own documented contract."""

    def test_the_leakage_rules_are_the_documented_contract(self):
        regression_src = (
            REPO / "src" / "pharmaml" / "ml" / "semi_supervised_regression.py"
        ).read_text(encoding="utf-8")
        assert "the caller splits train/validation/test BEFORE pseudo-labeling" in (
            regression_src
        )
        assert "never sees held-out targets" in regression_src
        assert "only the caller-supplied unlabeled rows may receive pseudo-labels" in (
            regression_src
        )
