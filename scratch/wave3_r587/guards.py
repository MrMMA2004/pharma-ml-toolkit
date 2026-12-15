# part27 Phase 6 (r587 — the aria-label long tail, the thirty-rounds
# firing r562-r591 continuing) — the guards for the ML page's
# Unsupervised Learning lane's seven aria rides (``mlUnsupervised``:
# clusteringMethodAria, kmeansKAria, gmmComponentsAria,
# gmmCovarianceTypeAria, gmmCriterionAria, hierarchicalLinkageAria,
# pcaComponentsAria). Staged for tests/test_frontend_i18n.py — the
# module constants _read, _ts_branch, SRC, I18N, FRONTEND and
# UNSUPERVISED_LANE already exist there (reused, never redefined);
# the twin path below is spelled from FRONTEND. Grep confirmed none
# of the three function names exists in the file yet.
#
# NOTE for the splice: the flight-46 guard
# ``test_the_ml_unsupervised_lane_consumes_the_dictionary`` still pins
# 'aria-label="the clustering method"' and 'aria-label="the PCA
# components"' as machine POSITIVELY (its lines ~6813-6814) — those two
# asserts go stale with this ride and need truing (the arias now ride
# the branch); the ``test_the_ml_unsupervised_branch_is_bilingual``
# count pin (43) becomes 50.


def test_the_ml_unsupervised_aria_lane_consumes_the_dictionary() -> None:
    """The ML page's Unsupervised Learning lane rides its seven
    aria-labelled controls — the clustering method select, the k-means k
    input, the GMM components/covariance/criterion trio, the
    hierarchical linkage select, and the PCA components input — through
    the lane's own ``mlUnsupervised`` branch, while every machine VALUE
    (the method/covariance/criterion/linkage option tokens and the six
    numeric inputs' fallback placeholders: "auto" the route's own auto
    word, "scan"/"sweep" the route's own policy words) stays machine —
    a re-frozen English aria literal in the lane is a red test."""
    src = _read(UNSUPERVISED_LANE)
    assert "useTranslation" in src, "the component left the binding"
    assert "t.mlUnsupervised" in src
    assert "unsupervisedStrings" in src, "the lane var left the component"

    # the lookup render sites — one pin per new aria key
    for pin in (
        "unsupervisedStrings.clusteringMethodAria",
        "unsupervisedStrings.kmeansKAria",
        "unsupervisedStrings.gmmComponentsAria",
        "unsupervisedStrings.gmmCovarianceTypeAria",
        "unsupervisedStrings.gmmCriterionAria",
        "unsupervisedStrings.hierarchicalLinkageAria",
        "unsupervisedStrings.pcaComponentsAria",
    ):
        assert pin in src, f"the aria lookup left the lane: {pin}"

    # the re-frozen-literal refusals (the pre-flight aria literals that
    # moved into the dictionary)
    for refusal in (
        'aria-label="the clustering method"',
        'aria-label="the k-means k"',
        'aria-label="the GMM components"',
        'aria-label="the GMM covariance type"',
        'aria-label="the GMM criterion"',
        'aria-label="the hierarchical linkage"',
        'aria-label="the PCA components"',
    ):
        assert refusal not in src, f"the aria literal re-froze: {refusal}"

    # the machine VALUE pins stay machine: the six fallback placeholders
    # are the route's own auto/scan/sweep vocabulary (never localized),
    # and the selects' option tokens ride the request verbatim
    for machine_pin in (
        'placeholder="auto"',
        'placeholder="scan"',
        'placeholder="sweep"',
        '<option value="kmeans">k-means</option>',
        '<option value="full">full</option>',
        '<option value="bic">bic</option>',
        '<option value="ward">ward</option>',
    ):
        assert machine_pin in src, f"the machine pin left: {machine_pin}"


def test_the_ml_unsupervised_aria_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlUnsupervised`` branch with the
    identical flat key inventory (50 keys after the r587 append); the
    seven new English values are the pre-flight aria literals verbatim;
    the Persian is a real translation with the k-means / GMM / PCA
    machine tokens kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "mlUnsupervised")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlUnsupervised")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 50

    # the frozen English aria anchors (the pre-flight literals verbatim)
    assert en_branch["clusteringMethodAria"] == "the clustering method"
    assert en_branch["kmeansKAria"] == "the k-means k"
    assert en_branch["gmmComponentsAria"] == "the GMM components"
    assert en_branch["gmmCovarianceTypeAria"] == "the GMM covariance type"
    assert en_branch["gmmCriterionAria"] == "the GMM criterion"
    assert en_branch["hierarchicalLinkageAria"] == "the hierarchical linkage"
    assert en_branch["pcaComponentsAria"] == "the PCA components"

    # the machine tokens stay Latin inside the Persian aria prose
    assert "k-means" in fa_branch["kmeansKAria"]
    assert "GMM" in fa_branch["gmmComponentsAria"]
    assert "GMM" in fa_branch["gmmCovarianceTypeAria"]
    assert "GMM" in fa_branch["gmmCriterionAria"]
    assert "PCA" in fa_branch["pcaComponentsAria"]

    # the new Persian arias are real Persian (Arabic-script characters)
    for key in (
        "clusteringMethodAria",
        "kmeansKAria",
        "gmmComponentsAria",
        "gmmCovarianceTypeAria",
        "gmmCriterionAria",
        "hierarchicalLinkageAria",
        "pcaComponentsAria",
    ):
        assert any("\u0600" <= ch <= "\u06FF" for ch in fa_branch[key]), key


def test_the_ml_unsupervised_aria_ride_is_pinned() -> None:
    """The r587 aria lane's vitest twin carries the dictionary-aria,
    machine-row (the option tokens and the auto/scan/sweep placeholders
    under BOTH locales), request-vocabulary (the blank k riding null),
    runtime-switch, and data-guard assertions so the ride cannot
    silently regress to component-local aria literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "ml"
        / "__tests__"
        / "MLUnsupervisedAria.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    for pin in (
        "en.mlUnsupervised.clusteringMethodAria",
        "en.mlUnsupervised.kmeansKAria",
        "en.mlUnsupervised.gmmCovarianceTypeAria",
        "en.mlUnsupervised.hierarchicalLinkageAria",
        "en.mlUnsupervised.pcaComponentsAria",
        "fa.mlUnsupervised.clusteringMethodAria",
        "fa.mlUnsupervised.gmmComponentsAria",
        "fa.mlUnsupervised.gmmCriterionAria",
        "fa.mlUnsupervised.hierarchicalLinkageAria",
        "fa.mlUnsupervised.pcaComponentsAria",
        "Object.keys(fa.mlUnsupervised)",
        'getByPlaceholderText("scan")',
        'getByPlaceholderText("sweep")',
        'getAllByPlaceholderText("auto")',
        "k: null",
        '"the k-means k"',
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
