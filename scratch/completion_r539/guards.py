# ---------------------------------------------------------------------------
# part27 Phase 6 (r539 — the Datasets Clean stage's folded
# feature-selection prose lane, the thirty-rounds firing continuing) —
# the r444 BACT fold's own prose rides the live locale through the
# ``datasetsFeatureSelection`` branch: the three loader-policy chip
# titles (numeric kept / categorical kept / dropped by the loader) plus
# the real load_dataset policy paragraph localize while the fold stays
# mounted inside the clean stage region (the page is not restructured)
# and every VALUE stays machine — the backend's own column names riding
# the chips, the chip counts, the none fallback for an empty group.
# (Staged for the tests/test_frontend_i18n.py merge — the constants
# _read/_ts_branch/SRC/I18N/FRONTEND/DATASETS_PAGE are the main file's
# own, defined near the top.)
# ---------------------------------------------------------------------------


def test_the_datasets_feature_selection_lane_consumes_the_dictionary() -> None:
    """The Datasets page renders the r444-folded feature-selection prose
    — the three loader-policy chip titles plus the load_dataset policy
    paragraph, still mounted inside the Clean / Standardize / Select
    Columns stage — through the ``datasetsFeatureSelection`` branch
    while every machine VALUE (the backend's own column names riding the
    chips, the chip counts, the none fallback, the 24-chip cap) stays
    machine — a re-frozen English literal in the fold's region is a red
    test."""
    src = _read(DATASETS_PAGE)

    assert "useTranslation" in src, "the page left the binding"
    assert "t.datasetsFeatureSelection" in src
    assert "featureSelectionStrings" in src

    # the fold rides INSIDE the clean stage region — the refusals scope
    # to that region's slice alone (the same phrase could legitimately
    # ride another stage's region; the r538 datasetsClean lane's own
    # literals share this region and are this guard's neighbors, never
    # its targets)
    start = src.index('{stage === "clean"')
    end = src.index('{stage === "descriptor-generation"')
    clean_region = src[start:end]

    # the re-frozen-literal refusals (the fold's own pre-flight
    # literals that moved — scoped to the fold's own region)
    assert '"Numeric features (kept)"' not in clean_region, (
        "the kept-chips title re-froze"
    )
    assert '"Categorical (kept)"' not in clean_region, (
        "the categorical-chips title re-froze"
    )
    assert '"Dropped by the loader"' not in clean_region, (
        "the dropped-chips title re-froze"
    )
    assert "The real load_dataset policy:" not in clean_region, (
        "the policy note's head re-froze"
    )
    assert "the target column is auto-detected" not in clean_region, (
        "the policy note's body re-froze"
    )
    assert "nothing is lost server-side" not in clean_region, (
        "the policy note's tail re-froze"
    )

    # the lookup render sites (one per key of the branch)
    for pin in (
        "featureSelectionStrings.chipsKeptTitle",
        "featureSelectionStrings.chipsCategoricalTitle",
        "featureSelectionStrings.chipsDroppedTitle",
        "featureSelectionStrings.loaderPolicyNote",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"

    # the fold's three chip groups mount inside the clean region — the
    # page keeps its shape (no restructure, no fold back out)
    assert clean_region.count("<ColumnChips") == 3, (
        "the fold lost (or gained) a chip group inside the clean region"
    )

    # the machine VALUE stays machine: the chip feeds ride the
    # backend's own column arrays verbatim (never localized)
    for feed in (
        "columns={selected.feature_names}",
        "columns={selected.categorical_columns}",
        "columns={selected.dropped_columns}",
    ):
        assert feed in clean_region, f"the chip feed left the fold: {feed}"

    # the machine count suffix, the 24-chip cap, and the none fallback
    # ride the shared ColumnChips renderer itself (the page-local
    # machine word, never the branch's chrome)
    assert "{title} ({columns.length})" in src, (
        "the chip count suffix left the renderer"
    )
    assert "columns.slice(0, 24).map" in src, "the 24-chip cap left the renderer"
    assert ">none</span>" in src, "the empty-group fallback left the renderer"


def test_the_datasets_feature_selection_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``datasetsFeatureSelection`` branch with
    the identical flat key inventory; the English values are the fold's
    pre-flight literals verbatim (the frozen anchors); the Persian is a
    real translation with the load_dataset engine token kept Latin
    inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "datasetsFeatureSelection")
    fa_branch = _ts_branch(I18N / "fa.ts", "datasetsFeatureSelection")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 4

    # the English frozen anchors (the fold's pre-flight literals verbatim)
    assert en_branch["chipsKeptTitle"] == "Numeric features (kept)"
    assert en_branch["chipsCategoricalTitle"] == "Categorical (kept)"
    assert en_branch["chipsDroppedTitle"] == "Dropped by the loader"
    assert en_branch["loaderPolicyNote"] == (
        "The real load_dataset policy: non-numeric, non-categorical "
        "columns (IDs, free text, dates) are dropped from the feature "
        "matrix; the target column is auto-detected and its task "
        "inferred. The full frame stays available to the backend — "
        "nothing is lost server-side."
    )

    # the Latin machine token stays Latin inside the Persian prose
    assert "load_dataset" in fa_branch["loaderPolicyNote"], (
        "the load_dataset engine token left the Persian policy note"
    )

    # two Persian anchors pinned literally (the kept-chips title, the
    # dropped-chips title)
    assert fa_branch["chipsKeptTitle"] == "ویژگی‌های عددی (نگه‌داشته‌شده)"
    assert fa_branch["chipsDroppedTitle"] == "کنارگذاشته‌های بارگذار"

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_datasets_feature_selection_ride_is_pinned() -> None:
    """The folded feature-selection prose lane's vitest twin carries the
    frozen-anchor, un-armed-absence, machine-column-vocabulary, none-
    fallback, stage-interaction payload, busy-label, runtime-switch,
    Persian-from-start, and data-guard assertions so the ride cannot
    silently regress to page-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "datasets"
        / "__tests__"
        / "DatasetsFeatureSelection.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the machine
    # column vocabulary with the chip-span selector, the none
    # fallback, the stage interaction's request payload, the runtime
    # switch, the Persian-from-start drive, the data guards)
    for pin in (
        "en.datasetsFeatureSelection.chipsKeptTitle",
        "en.datasetsFeatureSelection.loaderPolicyNote",
        "fa.datasetsFeatureSelection.chipsDroppedTitle",
        "fa.datasetsFeatureSelection.loaderPolicyNote",
        "Object.keys(fa.datasetsFeatureSelection)",
        "${en.datasetsFeatureSelection.chipsKeptTitle} (3)",
        "${fa.datasetsFeatureSelection.chipsDroppedTitle} (2)",
        "load_dataset",
        "molwt",
        "compound_id",
        'getByText("molwt", { selector: "span" })',
        'getAllByText("none")',
        'datasetsMocks.preview).toHaveBeenCalledWith("ds-1", 10)',
        "chemistryMocks.standardize",
        "en.datasetsClean.standardizeTitle",
        "en.datasetsClean.submittingLabel",
        "getSettingsStore().update({ language: \"fa\" })",
        "fa.stageVocabulary.datasets.clean.label",
        "renderAtStage",
        "gotoStage",
        "کنارگذاشته‌های بارگذار",
        "ویژگی‌های عددی (نگه‌داشته‌شده)",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
