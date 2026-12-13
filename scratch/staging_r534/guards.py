# ---------------------------------------------------------------------------
# part27 Phase 6 (r534 — the ML page's Algorithm Catalog annex lane, the
# thirty-rounds firing r532-561 continuing) — the lane rides the live locale
# through the new ``mlAlgorithmCatalog`` branch (the FeatureChips
# precedent: the component itself binds the dictionary, so the MLPage
# mount at the ``algorithm-catalog`` stage needs no change): the title
# template, the policy note, the nine category chip labels, the search
# chrome with its busy labels, the failure banner lead, the empty-query
# pointer, and the eight model-card field labels localize; the catalog's
# own VALUES (the entry names, the status vocabulary, the tags, the
# hyperparameters, the whole card prose, the machine category keys, the
# typed query) stay machine.
#
# (Staged for the tests/test_frontend_i18n.py merge — the constants
# _read/_ts_branch/SRC/I18N/FRONTEND/ML_PAGE are the main file's own,
# defined near the top; the guard names below do not collide with the
# r500 ``mlAlgorithm`` trio — these are the catalog-lane guards.)
# ---------------------------------------------------------------------------

ALGORITHM_CATALOG_LANE = SRC / "features" / "ml" / "AlgorithmCatalogLane.tsx"


def test_the_ml_algorithm_catalog_lane_consumes_the_dictionary() -> None:
    """The ML page's Algorithm Catalog lane — the estimator-family
    catalog over ``/api/v1/algorithms`` — rides the live dictionary
    through the component's OWN ``mlAlgorithmCatalog`` binding (the
    FeatureChips precedent): the title template, the policy note, the
    nine category chips' display labels, the search chrome with its
    busy labels, the catalog-failure banner lead, the empty-query
    pointer, and the eight model-card field labels localize while the
    catalog's own VALUES (the entry names, the status vocabulary, the
    tags, the hyperparameters, the whole card prose, the machine
    category keys, the typed query) stay machine — a re-frozen
    English literal in the component is a red test."""
    src = _read(ALGORITHM_CATALOG_LANE)
    page = _read(ML_PAGE)

    assert "useTranslation" in src, "the component left the binding"
    assert "t.mlAlgorithmCatalog" in src
    assert "algorithmCatalogStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that moved)
    assert "Algorithm catalog ({nEntries} cards)" not in src, (
        "the title template re-froze"
    )
    assert "Every requested algorithm categorised and carded" not in src, (
        "the policy note re-froze"
    )
    assert '"catalog failed: "' not in src, "the failure lead re-froze"
    assert "Supervised classification" not in src, "the family label re-froze"
    assert "Clustering (unsupervised)" not in src, "the family label re-froze"
    assert "Neural architectures" not in src, "the family label re-froze"
    assert '"Frameworks"' not in src, "the family label re-froze"
    assert "search name, task, engine, limitations" not in src, (
        "the placeholder re-froze"
    )
    assert "the search query must not be empty" not in src, (
        "the gating pointer re-froze"
    )
    assert '"searching…"' not in src, "the search busy label re-froze"
    assert '"Search"' not in src, "the search button re-froze"
    assert '"Clear"' not in src, "the clear button re-froze"
    assert '"loading the category…"' not in src, "the busy label re-froze"
    for frozen in (
        '"Task:"',
        '"Schema:"',
        '"Hyperparameters"',
        '"Validation:"',
        '"Resources:"',
        '"Limitations:"',
        '"Persistence:"',
        '"Engine:"',
    ):
        assert frozen not in src, f"the field label re-froze: {frozen}"
    # the lookup render sites (the title, the chips, the search, the fields)
    for pin in (
        "algorithmCatalogStrings.titleTemplate",
        "algorithmCatalogStrings.headerNote",
        "algorithmCatalogStrings.catalogFailedTemplate",
        "algorithmCatalogStrings.categorySupervisedClassification",
        "algorithmCatalogStrings.categorySupervisedRegression",
        "algorithmCatalogStrings.categoryClustering",
        "algorithmCatalogStrings.categoryDimensionalityReduction",
        "algorithmCatalogStrings.categoryAnomalyDetection",
        "algorithmCatalogStrings.categoryReinforcementLearning",
        "algorithmCatalogStrings.categoryEvolutionaryOptimization",
        "algorithmCatalogStrings.categoryNeuralArchitecture",
        "algorithmCatalogStrings.categoryFramework",
        "algorithmCatalogStrings.searchPlaceholder",
        "algorithmCatalogStrings.searchButton",
        "algorithmCatalogStrings.searchingLabel",
        "algorithmCatalogStrings.clearButton",
        "algorithmCatalogStrings.needQuery",
        "algorithmCatalogStrings.loadingCategoryLabel",
        "algorithmCatalogStrings.fieldTask",
        "algorithmCatalogStrings.fieldSchema",
        "algorithmCatalogStrings.fieldHyperparameters",
        "algorithmCatalogStrings.fieldValidation",
        "algorithmCatalogStrings.fieldResources",
        "algorithmCatalogStrings.fieldLimitations",
        "algorithmCatalogStrings.fieldPersistence",
        "algorithmCatalogStrings.fieldEngine",
    ):
        assert pin in src, f"the lane lookup left the component: {pin}"
    # the ML page still mounts the lane at its own stage (the component
    # itself owns the dictionary ride — the page needs no wiring)
    assert "<AlgorithmCatalogLane />" in page
    assert 'stage === "algorithm-catalog"' in page
    # the machine rows stay machine — the entry names, the status
    # vocabulary, the tags, the hyperparameters, the card prose, the
    # aria-labels, the request vocabulary, and the host's own errors
    assert 'aria-label="Algorithm catalog (part25 Phase 15)"' in src
    assert 'aria-label="Search algorithms"' in src
    assert "supervised_classification" in src
    assert "dimensionality_reduction" in src
    assert 'busy === "search"' in src
    assert 'busy === "category"' in src
    for machine in (
        "{card.task}",
        "{card.schema}",
        "{card.name}",
        "{card.engine}",
        "{card.status}",
        "{card.tags.map(",
        "{entry.category}",
        "{entry.nAlgorithms}",
        "describeError",
        "algorithmsApi",
        ".catalog(name)",
        ".search(trimmed)",
    ):
        assert machine in src, f"the machine row left the component: {machine}"
    # the machine slots ride fmtN (the VALUES stay machine)
    assert "fmtN(algorithmCatalogStrings.titleTemplate" in src
    assert "fmtN(algorithmCatalogStrings.catalogFailedTemplate" in src


def test_the_ml_algorithm_catalog_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlAlgorithmCatalog`` branch with the
    identical flat key inventory; the English values are the pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine tokens (native / external / reference,
    name / task / engine / limitations, visualization, mode collapse)
    kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "mlAlgorithmCatalog")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlAlgorithmCatalog")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 26

    # the English frozen anchors (the pre-flight literals verbatim —
    # the JSX entities normalized to the rendered characters)
    assert en_branch["titleTemplate"] == "Algorithm catalog ({0} cards)"
    assert en_branch["headerNote"] == (
        "Every requested algorithm categorised and carded — the seven "
        "model-card fields plus the engine audit (native / external / "
        "reference: a reference card ships no engine and says so)."
    )
    assert en_branch["catalogFailedTemplate"] == "catalog failed: {0}"
    assert en_branch["categoryClustering"] == "Clustering (unsupervised)"
    assert en_branch["categoryNeuralArchitecture"] == "Neural architectures"
    assert en_branch["categoryFramework"] == "Frameworks"
    assert en_branch["searchPlaceholder"] == (
        "search name, task, engine, limitations — e.g. visualization, "
        "mode collapse"
    )
    assert en_branch["searchButton"] == "Search"
    assert en_branch["searchingLabel"] == "searching…"
    assert en_branch["clearButton"] == "Clear"
    assert en_branch["needQuery"] == "the search query must not be empty"
    assert en_branch["loadingCategoryLabel"] == "loading the category…"
    assert en_branch["fieldTask"] == "Task:"
    assert en_branch["fieldSchema"] == "Schema:"
    assert en_branch["fieldHyperparameters"] == "Hyperparameters"
    assert en_branch["fieldEngine"] == "Engine:"

    # the machine tokens stay Latin inside the Persian prose
    assert "native / external / reference" in fa_branch["headerNote"]
    for token in ("visualization", "mode collapse"):
        assert token in fa_branch["searchPlaceholder"], token
    assert "{0}" in fa_branch["titleTemplate"]
    assert "{0}" in fa_branch["catalogFailedTemplate"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_ml_algorithm_catalog_ride_is_pinned() -> None:
    """The Algorithm Catalog lane's vitest twin carries the
    frozen-anchor, the runtime-switch, the machine-row, the search
    drive, the category drive, and the data-guard assertions so the
    ride cannot silently regress to component-local literals."""
    twin = _read(
        SRC
        / "features"
        / "ml"
        / "__tests__"
        / "MLAlgorithmCatalog.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # machine rows, the runtime switch, the drives, the data guards)
    for pin in (
        "en.mlAlgorithmCatalog.titleTemplate",
        "en.mlAlgorithmCatalog.headerNote",
        "en.mlAlgorithmCatalog.needQuery",
        "fa.mlAlgorithmCatalog.searchButton",
        "fa.mlAlgorithmCatalog.loadingCategoryLabel",
        "Object.keys(fa.mlAlgorithmCatalog)",
        "Algorithm catalog (13 cards)",
        "DBSCAN",
        "none (reference entry — ships no engine)",
        "visualization",
        "framework",
        "کاتالوگ شکست خورد",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
