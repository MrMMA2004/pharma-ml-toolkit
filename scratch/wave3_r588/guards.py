# part27 Phase 6 (r588 — the aria-label long tail, the thirty-rounds
# firing r562-r591 continuing) — the guards for the ML page's five small
# annex lanes' aria tails (``mlDistributions``: familyKindAria,
# evaluationPointsAria, quantileProbabilitiesAria, sampleSizeAria,
# randomSeedAria; ``mlFeatureSelection``: selectionMethodAria, topKAria,
# cvFoldsAria, frequencyTableAria; ``mlAlgorithmCatalog``:
# laneSectionAria, searchInputAria; ``mlCleaningSampling``:
# laneSectionAria; ``mlExplainability``: maxRowsAria,
# figureArtifactsAria). Staged for tests/test_frontend_i18n.py — the
# module constants _read, _ts_branch, SRC, I18N, FRONTEND,
# DISTRIBUTIONS_LANE, FEATURE_SELECTION_LANE, ALGORITHM_CATALOG_LANE,
# CLEANING_SAMPLING_LANE already exist there (reused, never redefined);
# RESULT_EXPLAINABILITY_LANE is defined fresh below (grep confirmed the
# name does not exist in the file yet). Grep confirmed none of the
# three function names exists in the file yet.
#
# NOTE for the splice: the flight guards
# ``test_the_ml_distributions_lane_consumes_the_dictionary`` (~8549-
# 8553), ``test_the_ml_cleaning_sampling_lane_consumes_the_dictionary``
# (~8852), ``test_the_ml_algorithm_catalog_lane_consumes_the_dictionary``
# (~9074-9075), and ``test_the_ml_feature_selection_lane_consumes_the_
# dictionary`` (~9304-9307) still pin the twelve aria literals as
# machine POSITIVELY — those asserts go stale with this ride and need
# truing (the arias now ride the branches); the five branch count pins
# (30 / 24 / 26 / 49 / 58) become 35 / 28 / 28 / 50 / 60.

RESULT_EXPLAINABILITY_LANE = (
    SRC / "features" / "ml" / "ResultExplainabilityLane.tsx"
)


def test_the_ml_lanes_tails_aria_lane_consumes_the_dictionary() -> None:
    """The ML page's five small annex lanes ride their aria tails through
    each lane's own branch — the Distributions card's five inputs, the
    Feature Selection lane's four controls, the Algorithm Catalog lane's
    section + search input, the Cleaning/Sampling lane's section, and
    the train result card's two SHAP controls — while every machine VALUE
    (the kind option tokens, the per-parameter aria template with the
    backend's own kind and parameter-key vocabulary, the category keys
    riding ?category=, the design ids, the max-rows default, the SHAP
    engine/badge prose) stays machine — a re-frozen English aria literal
    in any of the five lanes is a red test."""
    distributions = _read(DISTRIBUTIONS_LANE)
    feature_selection = _read(FEATURE_SELECTION_LANE)
    catalog = _read(ALGORITHM_CATALOG_LANE)
    cleaning = _read(CLEANING_SAMPLING_LANE)
    explain = _read(RESULT_EXPLAINABILITY_LANE)

    # the lookup render sites — one pin per new aria key per lane
    for pin in (
        "distributionStrings.familyKindAria",
        "distributionStrings.evaluationPointsAria",
        "distributionStrings.quantileProbabilitiesAria",
        "distributionStrings.sampleSizeAria",
        "distributionStrings.randomSeedAria",
    ):
        assert pin in distributions, f"the aria lookup left the lane: {pin}"
    for pin in (
        "featureSelectionStrings.selectionMethodAria",
        "featureSelectionStrings.topKAria",
        "featureSelectionStrings.cvFoldsAria",
        "featureSelectionStrings.frequencyTableAria",
    ):
        assert pin in feature_selection, f"the aria lookup left the lane: {pin}"
    for pin in (
        "algorithmCatalogStrings.laneSectionAria",
        "algorithmCatalogStrings.searchInputAria",
    ):
        assert pin in catalog, f"the aria lookup left the lane: {pin}"
    for pin in ("cleaningSamplingStrings.laneSectionAria",):
        assert pin in cleaning, f"the aria lookup left the lane: {pin}"
    for pin in (
        "explainabilityStrings.maxRowsAria",
        "explainabilityStrings.figureArtifactsAria",
    ):
        assert pin in explain, f"the aria lookup left the lane: {pin}"

    # the re-frozen-literal refusals (the pre-flight aria literals that
    # moved into the dictionaries)
    for refusal in (
        'aria-label="Distribution kind"',
        'aria-label="Evaluation points"',
        'aria-label="Quantile probabilities"',
        'aria-label="Sample size"',
        'aria-label="Random seed"',
    ):
        assert refusal not in distributions, f"the aria literal re-froze: {refusal}"
    for refusal in (
        'aria-label="The selection method"',
        'aria-label="The top-k bound"',
        'aria-label="The cross-validation fold count"',
        'aria-label="The selection frequency table"',
    ):
        assert refusal not in feature_selection, f"the aria literal re-froze: {refusal}"
    for refusal in (
        'aria-label="Algorithm catalog (part25 Phase 15)"',
        'aria-label="Search algorithms"',
    ):
        assert refusal not in catalog, f"the aria literal re-froze: {refusal}"
    for refusal in (
        'aria-label="Data cleaning and sampling (part25 Phase 14)"',
    ):
        assert refusal not in cleaning, f"the aria literal re-froze: {refusal}"
    for refusal in (
        'aria-label="SHAP max rows"',
        'aria-label="SHAP figure artifacts"',
    ):
        assert refusal not in explain, f"the aria literal re-froze: {refusal}"

    # the machine VALUE pins stay machine: the distributions lane's
    # per-parameter aria template rides the backend's own kind and
    # parameter-key vocabulary; the result card's SHAP badge prose and
    # the max-rows bound stay the engine's own words
    assert "aria-label={`${kind} parameter ${key}`}" in distributions
    assert "explainer: shap.TreeExplainer (shap_summary)" in explain
    assert "EXPLAIN_MAX_ROWS" in explain
    # the two lanes that bound nothing before this round now carry the
    # hook (the Cleaning/Sampling lane component and the result card)
    assert "useTranslation" in cleaning
    assert "t.mlCleaningSampling" in cleaning
    assert "useTranslation" in explain
    assert "t.mlExplainability" in explain


def test_the_ml_lanes_tails_aria_branch_is_bilingual() -> None:
    """Both dictionaries carry the five lanes' branches with the
    identical flat key inventories after the r588 append (mlDistributions
    35, mlFeatureSelection 28, mlAlgorithmCatalog 28, mlCleaningSampling
    50, mlExplainability 60); the fourteen new English values are the
    lanes' pre-flight aria literals verbatim; the Persian is a real
    translation with the top-k / fold / cross-validation / part25 / SHAP
    machine tokens kept Latin inside the Persian prose."""
    fa_distributions = _ts_branch(I18N / "fa.ts", "mlDistributions")
    fa_feature_selection = _ts_branch(I18N / "fa.ts", "mlFeatureSelection")
    fa_catalog = _ts_branch(I18N / "fa.ts", "mlAlgorithmCatalog")
    fa_cleaning = _ts_branch(I18N / "fa.ts", "mlCleaningSampling")
    fa_explainability = _ts_branch(I18N / "fa.ts", "mlExplainability")

    assert (
        sorted(_ts_branch(I18N / "en.ts", "mlDistributions"))
        == sorted(fa_distributions)
        and len(fa_distributions) == 35
    )
    assert (
        sorted(_ts_branch(I18N / "en.ts", "mlFeatureSelection"))
        == sorted(fa_feature_selection)
        and len(fa_feature_selection) == 28
    )
    assert (
        sorted(_ts_branch(I18N / "en.ts", "mlAlgorithmCatalog"))
        == sorted(fa_catalog)
        and len(fa_catalog) == 28
    )
    assert (
        sorted(_ts_branch(I18N / "en.ts", "mlCleaningSampling"))
        == sorted(fa_cleaning)
        and len(fa_cleaning) == 50
    )
    assert (
        sorted(_ts_branch(I18N / "en.ts", "mlExplainability"))
        == sorted(fa_explainability)
        and len(fa_explainability) == 60
    )

    # the frozen English aria anchors (the pre-flight literals verbatim)
    en_distributions = _ts_branch(I18N / "en.ts", "mlDistributions")
    en_feature_selection = _ts_branch(I18N / "en.ts", "mlFeatureSelection")
    en_catalog = _ts_branch(I18N / "en.ts", "mlAlgorithmCatalog")
    en_cleaning = _ts_branch(I18N / "en.ts", "mlCleaningSampling")
    en_explainability = _ts_branch(I18N / "en.ts", "mlExplainability")
    assert en_distributions["familyKindAria"] == "Distribution kind"
    assert en_distributions["evaluationPointsAria"] == "Evaluation points"
    assert en_distributions["quantileProbabilitiesAria"] == "Quantile probabilities"
    assert en_distributions["sampleSizeAria"] == "Sample size"
    assert en_distributions["randomSeedAria"] == "Random seed"
    assert en_feature_selection["selectionMethodAria"] == "The selection method"
    assert en_feature_selection["topKAria"] == "The top-k bound"
    assert en_feature_selection["cvFoldsAria"] == (
        "The cross-validation fold count"
    )
    assert en_feature_selection["frequencyTableAria"] == (
        "The selection frequency table"
    )
    assert en_catalog["laneSectionAria"] == "Algorithm catalog (part25 Phase 15)"
    assert en_catalog["searchInputAria"] == "Search algorithms"
    assert en_cleaning["laneSectionAria"] == (
        "Data cleaning and sampling (part25 Phase 14)"
    )
    assert en_explainability["maxRowsAria"] == "SHAP max rows"
    assert en_explainability["figureArtifactsAria"] == "SHAP figure artifacts"

    # the machine tokens stay Latin inside the Persian aria prose
    assert "top-k" in fa_feature_selection["topKAria"]
    assert "fold" in fa_feature_selection["cvFoldsAria"]
    assert "cross-validation" in fa_feature_selection["cvFoldsAria"]
    assert "part25" in fa_catalog["laneSectionAria"]
    assert "part25" in fa_cleaning["laneSectionAria"]
    assert "SHAP" in fa_explainability["maxRowsAria"]
    assert "SHAP" in fa_explainability["figureArtifactsAria"]

    # the new Persian arias are real Persian (Arabic-script characters)
    for branch, keys in (
        (fa_distributions, ("familyKindAria", "evaluationPointsAria", "quantileProbabilitiesAria", "sampleSizeAria", "randomSeedAria")),
        (fa_feature_selection, ("selectionMethodAria", "topKAria", "cvFoldsAria", "frequencyTableAria")),
        (fa_catalog, ("laneSectionAria", "searchInputAria")),
        (fa_cleaning, ("laneSectionAria",)),
        (fa_explainability, ("maxRowsAria", "figureArtifactsAria")),
    ):
        for key in keys:
            assert any("\u0600" <= ch <= "\u06FF" for ch in branch[key]), key


def test_the_ml_lanes_tails_aria_ride_is_pinned() -> None:
    """The r588 aria lane's vitest twin carries the five-lane
    dictionary-aria, machine-row (the kind option tokens, the machine
    per-parameter aria template under BOTH locales, the design ids, the
    SHAP badge), request-vocabulary (f_classif/k/cv and the machine
    category key), runtime-switch, and data-guard assertions so the ride
    cannot silently regress to component-local aria literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "ml"
        / "__tests__"
        / "MLLanesTailsAria.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    for pin in (
        "en.mlDistributions.familyKindAria",
        "en.mlDistributions.randomSeedAria",
        "fa.mlDistributions.sampleSizeAria",
        "en.mlFeatureSelection.selectionMethodAria",
        "en.mlFeatureSelection.frequencyTableAria",
        "fa.mlFeatureSelection.cvFoldsAria",
        "en.mlAlgorithmCatalog.laneSectionAria",
        "en.mlAlgorithmCatalog.searchInputAria",
        "fa.mlAlgorithmCatalog.laneSectionAria",
        "en.mlCleaningSampling.laneSectionAria",
        "fa.mlCleaningSampling.laneSectionAria",
        "en.mlExplainability.maxRowsAria",
        "en.mlExplainability.figureArtifactsAria",
        "fa.mlExplainability.maxRowsAria",
        'getByLabelText("normal parameter mu")',
        "Object.keys(fa.mlDistributions)",
        "Object.keys(fa.mlExplainability)",
        "method: \"f_classif\"",
        '"The top-k bound"',
        '"Algorithm catalog (part25 Phase 15)"',
        '"Data cleaning and sampling (part25 Phase 14)"',
        '"SHAP max rows"',
        '"SHAP figure artifacts"',
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
