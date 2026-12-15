# part27 Phase 6 (r568 — the aria-label long tail, the thirty-rounds
# firing continuing) — the guards for the ML page's multi-response
# regression stage's sixteen aria rides (``mlMultiresponse``:
# strategyAria, baseEstimatorAria, missingStrategyAria, datasetAria,
# cvFoldsAria, testSizeAria, randomSeedAria, groupColumnAria,
# targetWeightsAria, preprocessAria, targetScalingAria,
# residualTargetAria, predictRowsAria, predictModelIdAria,
# featureColumnAriaTemplate, targetColumnAriaTemplate).
#
# PURE APPEND to tests/test_frontend_i18n.py — the module constants
# _read, _ts_branch, SRC, I18N, FRONTEND and ML_PAGE already exist there
# (defined near its top); nothing below redefines any of them.


def test_the_ml_multiresponse_aria_lane_consumes_the_dictionary() -> None:
    """The ML page's multi-response regression stage rides its sixteen
    aria-labelled controls through the ``mlMultiresponse`` branch — the
    fourteen static labels plus the two per-column checkbox templates
    (the machine column names riding the {0} slots) — while every
    machine VALUE (the registry strategy labels and base keys, the demo
    frame's feature/target column names, the number defaults, the JSON
    predict-rows placeholder — a pure VALUE, never a dictionary key,
    the bare ``strategy`` visible request-key label) stays machine — a
    re-frozen English aria literal in the page is a red test."""
    src = _read(ML_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.mlMultiresponse" in src
    assert "mrsStrings" in src, "the lane var left the page top"

    # the lookup render sites — one pin per new key of the lane (the
    # two templates ride fmtN with the machine column names in their
    # {0} slots)
    for pin in (
        "mrsStrings.strategyAria",
        "mrsStrings.baseEstimatorAria",
        "mrsStrings.missingStrategyAria",
        "mrsStrings.datasetAria",
        "mrsStrings.cvFoldsAria",
        "mrsStrings.testSizeAria",
        "mrsStrings.randomSeedAria",
        "mrsStrings.groupColumnAria",
        "mrsStrings.targetWeightsAria",
        "mrsStrings.preprocessAria",
        "mrsStrings.targetScalingAria",
        "mrsStrings.residualTargetAria",
        "mrsStrings.predictRowsAria",
        "mrsStrings.predictModelIdAria",
        "fmtN(mrsStrings.featureColumnAriaTemplate, [col])",
        "fmtN(mrsStrings.targetColumnAriaTemplate, [col])",
    ):
        assert pin in src, f"the aria lookup left the page: {pin}"

    # the re-frozen-literal refusals (the pre-flight aria literals and
    # template literals that moved into the dictionary — each was
    # unique to this stage's region)
    for refusal in (
        'aria-label="multiresponse strategy"',
        'aria-label="multiresponse base estimator"',
        'aria-label="multiresponse missing strategy"',
        'aria-label="multiresponse dataset"',
        'aria-label="multiresponse cv folds"',
        'aria-label="multiresponse test size"',
        'aria-label="multiresponse random seed"',
        'aria-label="multiresponse group column"',
        'aria-label="multiresponse target weights"',
        'aria-label="multiresponse preprocess"',
        'aria-label="multiresponse target scaling"',
        'aria-label="multiresponse residual target"',
        'aria-label="multiresponse predict rows"',
        'aria-label="multiresponse predict model id"',
        "aria-label={`feature column ${col}`}",
        "aria-label={`target column ${col}`}",
    ):
        assert refusal not in src, f"the aria literal re-froze: {refusal}"

    # the machine VALUE stays machine — the JSON predict-rows
    # placeholder is a pure VALUE (stays page-local verbatim, never a
    # dictionary key)
    assert "placeholder={JSON.stringify(" in src, (
        "the JSON machine placeholder left the page"
    )


def test_the_ml_multiresponse_aria_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlMultiresponse`` branch with the
    identical flat key inventory (61 keys after the r568 append); the
    sixteen new English values are the pre-flight aria literals
    verbatim; the Persian is a real translation with the CV machine
    token kept Latin inside the Persian cv-folds aria."""
    en_branch = _ts_branch(I18N / "en.ts", "mlMultiresponse")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlMultiresponse")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 61

    # the frozen English aria anchors (the pre-flight literals verbatim)
    assert en_branch["strategyAria"] == "multiresponse strategy"
    assert en_branch["baseEstimatorAria"] == "multiresponse base estimator"
    assert en_branch["missingStrategyAria"] == "multiresponse missing strategy"
    assert en_branch["datasetAria"] == "multiresponse dataset"
    assert en_branch["cvFoldsAria"] == "multiresponse cv folds"
    assert en_branch["testSizeAria"] == "multiresponse test size"
    assert en_branch["randomSeedAria"] == "multiresponse random seed"
    assert en_branch["groupColumnAria"] == "multiresponse group column"
    assert en_branch["targetWeightsAria"] == "multiresponse target weights"
    assert en_branch["preprocessAria"] == "multiresponse preprocess"
    assert en_branch["targetScalingAria"] == "multiresponse target scaling"
    assert en_branch["residualTargetAria"] == "multiresponse residual target"
    assert en_branch["predictRowsAria"] == "multiresponse predict rows"
    assert en_branch["predictModelIdAria"] == "multiresponse predict model id"
    assert en_branch["featureColumnAriaTemplate"] == "feature column {0}"
    assert en_branch["targetColumnAriaTemplate"] == "target column {0}"

    # the CV machine token stays Latin inside the Persian aria prose
    assert "CV" in fa_branch["cvFoldsAria"]

    # the Persian is real Persian (the sixteen new values carry
    # Arabic-script characters)
    for key in (
        "strategyAria",
        "baseEstimatorAria",
        "missingStrategyAria",
        "datasetAria",
        "cvFoldsAria",
        "testSizeAria",
        "randomSeedAria",
        "groupColumnAria",
        "targetWeightsAria",
        "preprocessAria",
        "targetScalingAria",
        "residualTargetAria",
        "predictRowsAria",
        "predictModelIdAria",
        "featureColumnAriaTemplate",
        "targetColumnAriaTemplate",
    ):
        assert any("\u0600" <= ch <= "\u06FF" for ch in fa_branch[key]), key


def test_the_ml_multiresponse_aria_ride_is_pinned() -> None:
    """The r568 aria lane's vitest twin carries the dictionary-aria,
    machine-column, train-drive (the residual-target select arming),
    runtime-switch, and data-guard assertions so the ride cannot
    silently regress to page-local aria literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "ml"
        / "__tests__"
        / "MLMultiresponseAria.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    for pin in (
        "en.mlMultiresponse.strategyAria",
        "en.mlMultiresponse.residualTargetAria",
        "en.mlMultiresponse.featureColumnAriaTemplate",
        "fa.mlMultiresponse.predictModelIdAria",
        "fa.mlMultiresponse.targetColumnAriaTemplate",
        "Object.keys(fa.mlMultiresponse)",
        "feature column x1",
        "target column response_a",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
