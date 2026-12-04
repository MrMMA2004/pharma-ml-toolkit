"""part25 Phase-15 — the algorithm taxonomy, tested.

Every requested algorithm present and categorised; the semantic
corrections stated in the cards (MDP a framework, clustering
unsupervised, t-SNE visualization, GAN/Diffusion generative); every
native card's engine audited against the LIVE modules it names; the
seven model-card fields non-empty on every entry.
"""

from __future__ import annotations

import importlib

import pytest

from pharmaml.exceptions import DataValidationError
from pharmaml.ml.algorithm_catalog import (
    ALGORITHM_CATALOG,
    CATEGORIES,
    REQUESTED_ALGORITHMS,
    algorithm_card_markdown,
    algorithm_categories,
    catalog_audit,
    get_algorithm,
    list_algorithms,
    search_algorithms,
)

#: The part25 Phase-15 requested list (31 family names; the
#: Linear/Ridge/Lasso/ElasticNet line rides linear_regression here --
#: ridge/lasso/elastic_net exist as cards beyond the literal list).
REQUESTED = {
    "logistic_regression", "linear_regression", "decision_tree",
    "random_forest", "svm", "xgboost", "adaboost", "gradient_boosting",
    "naive_bayes", "knn", "k_means", "hierarchical", "dbscan",
    "meanshift", "spectral", "pca", "t_sne", "isolation_forest", "mlp",
    "cnn", "rnn", "lstm", "transformer", "autoencoder", "gan",
    "diffusion", "gnn", "q_learning", "sarsa", "dqn", "policy_gradient",
    "actor_critic", "genetic_algorithm", "mdp",
}


class TestCoverage:
    def test_every_requested_algorithm_present(self):
        missing = REQUESTED - set(ALGORITHM_CATALOG)
        assert not missing, f"the taxonomy is incomplete: {sorted(missing)}"

    def test_thirty_seven_entries(self):
        # 34 requested + ridge/lasso/elastic_net carried as cards
        assert len(ALGORITHM_CATALOG) == 37
        audit = catalog_audit()
        assert sorted(audit["beyond_the_requested_list"]) == [
            "elastic_net", "lasso", "ridge",
        ]

    def test_audit_reports_statuses(self):
        audit = catalog_audit()
        assert audit["statuses"]["reference"] == ["diffusion", "gan"]
        assert audit["statuses"]["external"] == ["xgboost"]
        assert len(audit["statuses"]["native"]) == 34
        assert audit["requested_missing"] == []


class TestCategories:
    def test_category_counts(self):
        cats = algorithm_categories()
        assert cats["clustering"]["n_algorithms"] == 5
        assert cats["reinforcement_learning"]["n_algorithms"] == 5
        assert cats["dimensionality_reduction"]["n_algorithms"] == 3  # pca, t_sne + autoencoder (the embedding lane)
        assert cats["framework"]["n_algorithms"] == 1
        assert cats["anomaly_detection"]["n_algorithms"] == 2
        assert cats["evolutionary_optimization"]["n_algorithms"] == 1

    def test_supervised_families_hold_the_requested_members(self):
        cats = algorithm_categories()
        assert {
            "logistic_regression", "decision_tree", "random_forest",
            "svm", "xgboost", "adaboost", "gradient_boosting",
            "naive_bayes", "knn", "mlp",
        } <= set(cats["supervised_classification"]["algorithms"])
        assert {
            "linear_regression", "ridge", "lasso", "elastic_net",
            "decision_tree", "random_forest", "svm", "xgboost",
            "adaboost", "gradient_boosting", "knn", "mlp",
        } <= set(cats["supervised_regression"]["algorithms"])

    def test_every_category_valid(self):
        for spec in ALGORITHM_CATALOG.values():
            assert spec.categories, f"{spec.name} has no category"
            for category in spec.categories:
                assert category in CATEGORIES

    def test_filter_by_category(self):
        clustering = list_algorithms("clustering")
        assert {c["name"] for c in clustering} == {
            "k_means", "hierarchical", "dbscan", "meanshift", "spectral",
        }

    def test_unknown_category_lists_known(self):
        with pytest.raises(DataValidationError, match="unknown category"):
            list_algorithms("nonsense")


class TestSemanticCorrections:
    def test_mdp_is_a_framework_not_an_algorithm(self):
        mdp = get_algorithm("mdp")
        assert mdp.categories == ("framework",)
        assert "FRAMEWORK" in mdp.limitations
        assert "not an algorithm" in mdp.limitations

    def test_clustering_entries_are_unsupervised(self):
        for name in ("k_means", "hierarchical", "dbscan", "meanshift",
                     "spectral"):
            spec = get_algorithm(name)
            assert "clustering" in spec.categories
            assert "unsupervised" in spec.tags
            assert "-> y" not in spec.schema  # no target in the schema

    def test_t_sne_is_visualization_not_a_classifier(self):
        tsne = get_algorithm("t_sne")
        assert "visualization" in tsne.tags
        assert "VISUALIZATION" in tsne.task
        assert "not a prediction classifier" in tsne.limitations
        assert "supervised_classification" not in tsne.categories

    def test_gan_and_diffusion_are_generative_reference_only(self):
        for name in ("gan", "diffusion"):
            spec = get_algorithm(name)
            assert "generative" in spec.tags
            assert spec.status == "reference"
            assert "no engine is shipped" in spec.limitations
            assert spec.engine.startswith("none")

    def test_xgboost_is_external_with_thread_policy(self):
        spec = get_algorithm("xgboost")
        assert spec.status == "external"
        assert "thread" in spec.hyperparameters["n_jobs"].lower()

    def test_rl_entries_name_the_experimental_lane(self):
        for name in ("q_learning", "sarsa", "dqn", "policy_gradient",
                     "actor_critic"):
            assert "experimental" in get_algorithm(name).tags


class TestModelCardFields:
    def test_every_card_has_the_seven_fields(self):
        fields = (
            "task", "schema", "hyperparameters", "validation", "resources",
            "limitations", "persistence",
        )
        for spec in ALGORITHM_CATALOG.values():
            for field_name in fields:
                value = getattr(spec, field_name)
                assert value, f"{spec.name}.{field_name} is empty"
            assert spec.hyperparameters, f"{spec.name} has no hyperparameters"

    def test_card_dict_shape(self):
        card = get_algorithm("pca").card()
        assert set(card) == {
            "name", "categories", "task", "schema", "hyperparameters",
            "validation", "resources", "limitations", "persistence",
            "engine", "status", "tags",
        }

    def test_markdown_card_renders(self):
        md = algorithm_card_markdown("isolation_forest")
        assert md.startswith("## isolation_forest")
        for section in ("### Hyperparameters", "### Validation",
                        "### Resources", "### Limitations",
                        "### Persistence"):
            assert section in md
        assert "contamination" in md


class TestEnginesAreReal:
    """The audit clause: native cards name modules that exist."""

    @pytest.mark.parametrize("name,module", [
        ("logistic_regression", "pharmaml.ml.models"),
        ("random_forest", "pharmaml.ml.models"),
        ("k_means", "pharmaml.ml.unsupervised"),
        ("pca", "pharmaml.ml.unsupervised"),
        ("hierarchical", "pharmaml.ml.hierarchical"),
        ("dbscan", "pharmaml.ml.clustering"),
        ("meanshift", "pharmaml.ml.clustering"),
        ("spectral", "pharmaml.ml.clustering"),
        ("t_sne", "pharmaml.ml.manifold"),
        ("isolation_forest", "pharmaml.ml.anomaly"),
        ("q_learning", "pharmaml.ml.reinforce"),
        ("sarsa", "pharmaml.ml.reinforce"),
        ("dqn", "pharmaml.ml.reinforce"),
        ("policy_gradient", "pharmaml.ml.reinforce"),
        ("actor_critic", "pharmaml.ml.reinforce"),
        ("cnn", "pharmaml.ml.cnn"),
        ("rnn", "pharmaml.ml.sequences"),
        ("lstm", "pharmaml.ml.sequences"),
        ("transformer", "pharmaml.ml.transformer"),
        ("gnn", "pharmaml.ml.gnn"),
        ("autoencoder", "pharmaml.ml.autoencoder"),
        ("genetic_algorithm", "pharmaml.ml.multiobjective"),
    ])
    def test_native_engine_module_importable(self, name, module):
        spec = get_algorithm(name)
        assert module in spec.engine, f"{name} does not name {module}"
        importlib.import_module(module)  # the audit: it really exists

    def test_every_native_engine_names_a_pharmaml_module(self):
        for spec in ALGORITHM_CATALOG.values():
            if spec.status == "native":
                assert "pharmaml.ml." in spec.engine, (
                    f"{spec.name} (native) names no pharmaml module"
                )

    def test_reference_cards_promise_no_engine(self):
        for name in ("gan", "diffusion"):
            assert get_algorithm(name).engine.startswith("none")

    def test_the_registry_engine_is_the_33_family_registry(self):
        from pharmaml.ml.models import MODEL_REGISTRY

        assert len(MODEL_REGISTRY) == 33
        logistic = get_algorithm("logistic_regression")
        assert "33-family registry" in logistic.engine
        assert "logistic_regression" in MODEL_REGISTRY


class TestQueries:
    def test_unknown_algorithm_error_counts(self):
        with pytest.raises(DataValidationError, match="36 algorithms"):
            get_algorithm("perceptron_v9")

    def test_search_by_task(self):
        hits = search_algorithms("isolation-based")
        assert [s.name for s in hits] == ["isolation_forest"]

    def test_search_empty_query_rejected(self):
        with pytest.raises(DataValidationError, match="empty"):
            search_algorithms("   ")

    def test_search_over_limitations(self):
        # the honest search: a limitation phrase finds its card
        hits = search_algorithms("mode collapse")
        assert [s.name for s in hits] == ["gan"]

    def test_list_is_alphabetical(self):
        names = [c["name"] for c in list_algorithms()]
        assert names == sorted(names)


class TestTheRequestedListConstant:
    def test_the_module_constant_matches_the_phase_list(self):
        assert set(REQUESTED_ALGORITHMS) == REQUESTED
        assert len(REQUESTED_ALGORITHMS) == 34
