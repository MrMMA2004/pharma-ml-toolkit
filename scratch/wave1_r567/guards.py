# part27 Phase 6 (r567 — the aria-label long tail, the thirty-rounds
# firing continuing) — the guards for the ML page's conformal panel's
# nine aria rides (``mlExplainability``: alphaAria,
# calibrationRowsAria, testRowsAria, smilesColumnAria,
# conditionalModeAria, intervalRowsAria, coverageTableAria,
# labelSetRowsAria, perClassCoverageTableAria).
#
# PURE APPEND to tests/test_frontend_i18n.py — the module constants
# _read, _ts_branch, SRC, I18N, FRONTEND and ML_PAGE already exist there
# (defined near its top); nothing below redefines any of them.


def test_the_ml_conformal_aria_lane_consumes_the_dictionary() -> None:
    """The ML page's Explainability & Uncertainty stage rides its
    conformal panel's nine aria-labelled controls through the
    ``mlExplainability`` branch — the alpha/calibration-rows/test-rows
    inputs, the regression model's SMILES-column select, the
    classification model's conditional-mode select, and the four result
    tables — while every machine VALUE (the alpha/rows defaults, the
    column names, the interval bounds, the coverage rows, the
    prediction sets, the split/label option VALUES) stays machine — a
    re-frozen English aria literal in the page is a red test."""
    src = _read(ML_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.mlExplainability" in src
    assert "xaiStrings" in src, "the lane var left the page top"

    # the lookup render sites — one pin per new key of the lane
    for pin in (
        "xaiStrings.alphaAria",
        "xaiStrings.calibrationRowsAria",
        "xaiStrings.testRowsAria",
        "xaiStrings.smilesColumnAria",
        "xaiStrings.conditionalModeAria",
        "xaiStrings.intervalRowsAria",
        "xaiStrings.coverageTableAria",
        "xaiStrings.labelSetRowsAria",
        "xaiStrings.perClassCoverageTableAria",
    ):
        assert pin in src, f"the aria lookup left the page: {pin}"

    # the re-frozen-literal refusals (the pre-flight aria literals that
    # moved into the dictionary — each was unique to the conformal
    # panel's region)
    for refusal in (
        'aria-label="conformal alpha"',
        'aria-label="conformal calibration rows"',
        'aria-label="conformal test rows"',
        'aria-label="conformal smiles column"',
        'aria-label="conformal conditional mode"',
        'aria-label="conformal interval rows"',
        'aria-label="conformal coverage table"',
        'aria-label="conformal label-set rows"',
        'aria-label="conformal per-class coverage table"',
    ):
        assert refusal not in src, f"the aria literal re-froze: {refusal}"

    # the machine VALUE stays machine — the conditional-mode options'
    # display names ride the branch while the split/label option VALUES
    # stay machine, and the interval table's own column chrome rides the
    # branch headers (the pre-existing keys)
    for machine_pin in (
        'value as "split" | "label"',
        "xaiStrings.conditionalSplitOption",
        "xaiStrings.conditionalLabelOption",
        "xaiStrings.headerRow",
        "xaiStrings.headerPrediction",
    ):
        assert machine_pin in src, f"the machine pin left: {machine_pin}"


def test_the_ml_conformal_aria_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlExplainability`` branch with the
    identical flat key inventory (58 keys after the r567 append); the
    nine new English values are the pre-flight aria literals verbatim;
    the Persian is a real translation with the ``conformal`` machine
    token kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "mlExplainability")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlExplainability")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 58

    # the frozen English aria anchors (the pre-flight literals verbatim)
    assert en_branch["alphaAria"] == "conformal alpha"
    assert en_branch["calibrationRowsAria"] == "conformal calibration rows"
    assert en_branch["testRowsAria"] == "conformal test rows"
    assert en_branch["smilesColumnAria"] == "conformal smiles column"
    assert en_branch["conditionalModeAria"] == "conformal conditional mode"
    assert en_branch["intervalRowsAria"] == "conformal interval rows"
    assert en_branch["coverageTableAria"] == "conformal coverage table"
    assert en_branch["labelSetRowsAria"] == "conformal label-set rows"
    assert en_branch["perClassCoverageTableAria"] == (
        "conformal per-class coverage table"
    )

    # the conformal machine token stays Latin inside every Persian aria
    # value (SMILES too, in the smiles-column aria)
    for key in (
        "alphaAria",
        "calibrationRowsAria",
        "testRowsAria",
        "smilesColumnAria",
        "conditionalModeAria",
        "intervalRowsAria",
        "coverageTableAria",
        "labelSetRowsAria",
        "perClassCoverageTableAria",
    ):
        assert "conformal" in fa_branch[key], key
        assert any("\u0600" <= ch <= "\u06FF" for ch in fa_branch[key]), key
    assert "SMILES" in fa_branch["smilesColumnAria"]


def test_the_ml_conformal_aria_ride_is_pinned() -> None:
    """The r567 aria lane's vitest twin carries the dictionary-aria,
    machine-row, runtime-switch (both the regression and classification
    conformal drives), and data-guard assertions so the ride cannot
    silently regress to page-local aria literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "ml"
        / "__tests__"
        / "MLConformalAria.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    for pin in (
        "en.mlExplainability.alphaAria",
        "en.mlExplainability.smilesColumnAria",
        "en.mlExplainability.perClassCoverageTableAria",
        "fa.mlExplainability.conditionalModeAria",
        "fa.mlExplainability.labelSetRowsAria",
        "Object.keys(fa.mlExplainability)",
        "2.1500",
        "c1ccccc1",
        "0 | 1",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
