# ---------------------------------------------------------------------------
# part27 Phase 6 (r535 — the ML page's Feature Selection annex lane, the
# thirty-rounds firing continuing) — the lane rides the live locale through
# the ``mlFeatureSelection`` branch (the mlUnsupervised precedent: the
# component itself binds the dictionary, so the MLPage mount at the
# ``feature-selection`` stage needs no change).
# (Staged for the tests/test_frontend_i18n.py merge — the constants
# _read/_ts_branch/SRC/I18N/ML_PAGE/FRONTEND are the main file's own,
# defined near the top.)
# ---------------------------------------------------------------------------

FEATURE_SELECTION_LANE = SRC / "features" / "ml" / "FeatureSelectionLane.tsx"


def test_the_ml_feature_selection_lane_consumes_the_dictionary() -> None:
    """The ML page's Feature Selection lane — the leakage-safe Top-K
    selection card — rides the live dictionary through the component's
    OWN ``mlFeatureSelection`` binding (the mlUnsupervised precedent):
    the card title with its policy note, the method options' prose
    halves, the cv control's prose half, the run button with its busy
    label, the client-side gating pointers, the report lead's template
    with its two scope phrases, the frequency table's headers, the
    never-fallback, and the no-predictive-relevance honesty claim
    localize while the feature family names, the request vocabulary
    (k, cv, the — method · k · cv · engine echo tail), the aria-labels,
    and every backend VALUE (the selected column names, the per-fold
    sets, the scores, the host's own selection note and fewer-than-k
    reason) stay machine — a re-frozen English literal in the component
    is a red test."""
    src = _read(FEATURE_SELECTION_LANE)
    page = _read(ML_PAGE)

    assert "useTranslation" in src, "the component left the binding"
    assert "t.mlFeatureSelection" in src
    assert "featureSelectionStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that moved)
    assert "Feature selection — the leakage-safe Top-K lane" not in src, (
        "the lane title re-froze"
    )
    assert "part25 Phase 3 over the registered dataset" not in src, (
        "the header note re-froze"
    )
    assert "f_classif (supervised, fold-aware)" not in src, (
        "the f_classif option label re-froze"
    )
    assert "mutual_info (supervised, fold-aware)" not in src, (
        "the mutual_info option label re-froze"
    )
    assert '"variance (unsupervised)"' not in src, (
        "the variance option label re-froze"
    )
    assert "redundancy (unsupervised, |r| pruning)" not in src, (
        "the redundancy option label re-froze"
    )
    assert "cv (supervised only)" not in src, "the cv label re-froze"
    assert "Run the selection (sync)" not in src, "the run button re-froze"
    assert "Selecting…" not in src, "the busy label re-froze"
    assert (
        "select a dataset first — the selection runs over the registered frame"
        not in src
    ), "the gating pointer re-froze"
    assert "Select a dataset first — the selection runs over the registered" not in src, (
        "the empty state re-froze"
    )
    assert "k must be a positive integer" not in src, "the k bound re-froze"
    assert "cv must be an integer in [2, 10]" not in src, "the cv bound re-froze"
    assert "column(s) selected in" not in src, "the report lead re-froze"
    assert '"every fold"' not in src, "the every-fold scope re-froze"
    assert '"the full-frame pass"' not in src, "the full-frame scope re-froze"
    assert "No column survived every fold" not in src, (
        "the no-survivor note re-froze"
    )
    assert ">Feature</th>" not in src, "the feature header re-froze"
    assert '"Folds selected"' not in src, "the folds header re-froze"
    assert '"Variance score"' not in src, "the variance header re-froze"
    assert "Per-fold sets" not in src, "the per-fold header re-froze"
    assert '"never"' not in src, "the never-fallback re-froze"
    assert "No predictive relevance is claimed" not in src, (
        "the honesty claim re-froze"
    )
    # the lookup render sites (the title, the options, the pointers, the
    # templates, the headers, the honesty claim)
    for pin in (
        "featureSelectionStrings.title",
        "featureSelectionStrings.headerNote",
        "featureSelectionStrings.methodLabel",
        "featureSelectionStrings.methodOptionFClassif",
        "featureSelectionStrings.methodOptionMutualInfo",
        "featureSelectionStrings.methodOptionVariance",
        "featureSelectionStrings.methodOptionRedundancy",
        "featureSelectionStrings.cvLabel",
        "featureSelectionStrings.runButton",
        "featureSelectionStrings.selectingLabel",
        "featureSelectionStrings.emptyState",
        "featureSelectionStrings.needDataset",
        "featureSelectionStrings.kInvalid",
        "featureSelectionStrings.cvInvalid",
        "featureSelectionStrings.selectedCountTemplate",
        "featureSelectionStrings.selectedInEveryFold",
        "featureSelectionStrings.selectedInFullFrame",
        "featureSelectionStrings.noColumnSurvived",
        "featureSelectionStrings.headerFeature",
        "featureSelectionStrings.headerFoldsSelected",
        "featureSelectionStrings.headerVarianceScore",
        "featureSelectionStrings.headerPerFoldSets",
        "featureSelectionStrings.neverSelected",
        "featureSelectionStrings.noPredictiveRelevance",
    ):
        assert pin in src, f"the lane lookup left the component: {pin}"
    # the ML page still mounts the lane at its own stage (the component
    # itself owns the dictionary ride — the page needs no wiring)
    assert "<FeatureSelectionLane selected={selected} />" in page
    assert 'stage === "feature-selection"' in page
    # the machine rows stay machine — the method option values, the
    # request vocabulary, the aria-labels, and the host's own reports
    assert '<option value="f_classif">' in src
    assert '<option value="mutual_info">' in src
    assert '<option value="variance">' in src
    assert '<option value="redundancy">' in src
    assert 'aria-label="The selection method"' in src
    assert 'aria-label="The top-k bound"' in src
    assert 'aria-label="The cross-validation fold count"' in src
    assert 'aria-label="The selection frequency table"' in src
    assert "mlApi.featureSelection" in src
    assert 'mode: "sync"' in src
    assert "report.selectionNote" in src
    assert "report.fewerThanKReason" in src
    assert "report.selectedColumns.map" in src
    # the request-echo tail stays machine verbatim (the vocabulary echo)
    assert "— method" in src
    assert "` · cv ${report.cv}`" in src
    assert "· engine" in src
    # the machine count and scope ride fmtN (the VALUES stay machine)
    assert "fmtN(featureSelectionStrings.selectedCountTemplate" in src
    # the frequency cells and the variance scores stay machine
    assert "${row.foldsSelected}/${report.cv ?? \"cv\"}" in src
    assert ".toFixed(4)" in src


def test_the_ml_feature_selection_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlFeatureSelection`` branch with the
    identical flat key inventory; the English values are the pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine tokens (f_classif, mutual_info,
    variance, redundancy, |r|, k, cv, fold, Top-K, part25) kept Latin
    inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "mlFeatureSelection")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlFeatureSelection")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 24

    # the English frozen anchors (the pre-flight literals verbatim —
    # the normalized entities: the JSX &rsquo; renders the apostrophe)
    assert en_branch["title"] == "Feature selection — the leakage-safe Top-K lane"
    assert en_branch["headerNote"] == (
        "part25 Phase 3 over the registered dataset: supervised methods "
        "select INSIDE each CV fold (the held-out rows never influence "
        "the selection); unsupervised methods never claim predictive "
        "relevance. The report carries the per-fold selections, the "
        "frequency table and the engine version."
    )
    assert en_branch["methodOptionRedundancy"] == "redundancy (unsupervised, |r| pruning)"
    assert en_branch["cvLabel"] == "cv (supervised only)"
    assert en_branch["runButton"] == "Run the selection (sync)"
    assert en_branch["selectingLabel"] == "Selecting…"
    assert en_branch["emptyState"] == (
        "Select a dataset first — the selection runs over the registered "
        "frame’s numeric feature matrix."
    )
    assert en_branch["needDataset"] == (
        "select a dataset first — the selection runs over the registered frame"
    )
    assert en_branch["kInvalid"] == (
        "k must be a positive integer (the backend validates, never clamps)"
    )
    assert en_branch["cvInvalid"] == (
        "cv must be an integer in [2, 10] (the route's own bound)"
    )
    assert en_branch["selectedCountTemplate"] == "{0} column(s) selected in {1}"
    assert en_branch["selectedInEveryFold"] == "every fold"
    assert en_branch["selectedInFullFrame"] == "the full-frame pass"
    assert en_branch["noColumnSurvived"] == (
        "No column survived every fold — the frequency table below shows "
        "each column’s own count."
    )
    assert en_branch["noPredictiveRelevance"] == (
        "No predictive relevance is claimed for this method — a "
        "high-variance or non-redundant feature is not an informative one."
    )

    # the machine tokens stay Latin inside the Persian prose (the fa pins
    # quote the branch as merged into fa.ts — the shared-template strings
    # are byte-stable across the batch's authors)
    assert "Top-K" in fa_branch["title"]
    assert "part25" in fa_branch["headerNote"]
    assert fa_branch["methodOptionFClassif"] == "f_classif (نظارت‌شده، آگاه از fold)"
    assert fa_branch["methodOptionMutualInfo"] == "mutual_info (نظارت‌شده، آگاه از fold)"
    assert fa_branch["methodOptionVariance"] == "variance (بدون‌نظارت)"
    assert fa_branch["methodOptionRedundancy"] == "redundancy (بدون‌نظارت، هرسِ |r|)"
    assert fa_branch["cvLabel"] == "cv (فقطِ نظارت‌شده)"
    assert "k" in fa_branch["kInvalid"]
    assert "[2, 10]" in fa_branch["cvInvalid"]
    assert fa_branch["selectedCountTemplate"] == "{0} ستون در {1} برگزیده شد"
    assert fa_branch["selectedInEveryFold"] == "همهٔ foldها"
    assert fa_branch["selectedInFullFrame"] == "گذرِ قابِ کامل"

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_ml_feature_selection_ride_is_pinned() -> None:
    """The Feature Selection lane's vitest twin carries the frozen-anchor,
    busy-label, gating-pointer, empty-state, runtime-switch,
    Persian-from-start, and data-guard assertions so the ride cannot
    silently regress to component-local literals."""
    twin = _read(
        FRONTEND / "src" / "features" / "ml" / "__tests__"
        / "MLFeatureSelection.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the busy
    # label, the gating pointers, the machine rows, the runtime switch,
    # the Persian-from-start drive, the data guards)
    for pin in (
        "en.mlFeatureSelection.title",
        "en.mlFeatureSelection.kInvalid",
        "en.mlFeatureSelection.selectingLabel",
        "fa.mlFeatureSelection.title",
        "fa.mlFeatureSelection.headerVarianceScore",
        "Object.keys(fa.mlFeatureSelection)",
        "getByText(\"f_classif\")",
        "— method · k 2 · cv 5",
        "5/5",
        "redundancy pruning returned 2 < k=3",
        "fit inside each CV fold",
        "2 ستون در همهٔ foldها",
        "unsupervised variance-ranked greedy correlation pruning",
        "getSettingsStore().update({ language: \"fa\" })",
        "getSettingsStore().reset()",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
