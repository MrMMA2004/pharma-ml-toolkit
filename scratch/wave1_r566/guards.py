# part27 Phase 6 (r566 — the aria-label long tail, the thirty-rounds
# firing continuing) — the guards for the ML page's semi-supervised
# regression card's seven parameter-control aria rides
# (``mlSemiSupervised``: regressionBaseEstimatorAria,
# regressionMaskFractionAria, regressionEnsembleSizeAria,
# regressionAcceptQuantileAria, regressionMaxIterationsAria,
# regressionHoldoutFractionAria, regressionRandomStateAria).
#
# PURE APPEND to tests/test_frontend_i18n.py — the module constants
# _read, _ts_branch, SRC, I18N, FRONTEND and ML_PAGE already exist there
# (defined near its top); nothing below redefines any of them.


def test_the_ml_semi_supervised_regression_aria_lane_consumes_the_dictionary() -> None:
    """The ML page's part26 R21 semi-supervised regression card rides
    its seven parameter controls' aria-label chrome through the
    ``mlSemiSupervised`` branch — the base-estimator select, the
    mask-fraction input, the ensemble-size input, the accept-quantile
    input, the max-iterations input, the holdout-fraction input, and
    the random-state input — while every machine VALUE (the seeded
    number defaults, the registry base-estimator option keys, the bare
    request-key visible labels, the marker-native PLACEHOLDER — a pure
    machine value, never a dictionary key) stays machine — a re-frozen
    English aria literal in the page is a red test."""
    src = _read(ML_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.mlSemiSupervised" in src
    assert "semiStrings" in src, "the lane var left the page top"

    # the lookup render sites — one pin per new key of the lane
    for pin in (
        "semiStrings.regressionBaseEstimatorAria",
        "semiStrings.regressionMaskFractionAria",
        "semiStrings.regressionEnsembleSizeAria",
        "semiStrings.regressionAcceptQuantileAria",
        "semiStrings.regressionMaxIterationsAria",
        "semiStrings.regressionHoldoutFractionAria",
        "semiStrings.regressionRandomStateAria",
    ):
        assert pin in src, f"the aria lookup left the page: {pin}"

    # the re-frozen-literal refusals (the pre-flight aria literals that
    # moved into the dictionary — each was unique to the regression
    # card's region)
    for refusal in (
        'aria-label="the semi-supervised regression base estimator"',
        'aria-label="the semi-supervised regression mask fraction"',
        'aria-label="the semi-supervised regression ensemble size"',
        'aria-label="the semi-supervised regression accept quantile"',
        'aria-label="the semi-supervised regression max iterations"',
        'aria-label="the semi-supervised regression holdout fraction"',
        'aria-label="the semi-supervised regression random state"',
    ):
        assert refusal not in src, f"the aria literal re-froze: {refusal}"

    # the machine VALUE stays machine — the marker-native placeholder is
    # a pure VALUE (stays page-local verbatim, never a dictionary key)
    # and the bare request-key visible labels stay page-local
    assert 'placeholder="marker-native"' in src, (
        "the marker-native machine placeholder left the page"
    )
    for machine_pin in (
        "mask_fraction",
        "ensemble_size",
        "accept_quantile",
        "max_iter",
        "holdout_fraction",
    ):
        assert machine_pin in src, f"the machine pin left: {machine_pin}"


def test_the_ml_semi_supervised_regression_aria_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlSemiSupervised`` branch with the
    identical flat key inventory (54 keys after the r566 append); the
    seven new English values are the pre-flight aria literals verbatim;
    the Persian is a real translation."""
    en_branch = _ts_branch(I18N / "en.ts", "mlSemiSupervised")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlSemiSupervised")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 54

    # the frozen English aria anchors (the pre-flight literals verbatim)
    assert en_branch["regressionBaseEstimatorAria"] == (
        "the semi-supervised regression base estimator"
    )
    assert en_branch["regressionMaskFractionAria"] == (
        "the semi-supervised regression mask fraction"
    )
    assert en_branch["regressionEnsembleSizeAria"] == (
        "the semi-supervised regression ensemble size"
    )
    assert en_branch["regressionAcceptQuantileAria"] == (
        "the semi-supervised regression accept quantile"
    )
    assert en_branch["regressionMaxIterationsAria"] == (
        "the semi-supervised regression max iterations"
    )
    assert en_branch["regressionHoldoutFractionAria"] == (
        "the semi-supervised regression holdout fraction"
    )
    assert en_branch["regressionRandomStateAria"] == (
        "the semi-supervised regression random state"
    )

    # the Persian is real Persian (the seven new values carry
    # Arabic-script characters)
    for key in (
        "regressionBaseEstimatorAria",
        "regressionMaskFractionAria",
        "regressionEnsembleSizeAria",
        "regressionAcceptQuantileAria",
        "regressionMaxIterationsAria",
        "regressionHoldoutFractionAria",
        "regressionRandomStateAria",
    ):
        assert any("\u0600" <= ch <= "\u06FF" for ch in fa_branch[key]), key


def test_the_ml_semi_supervised_regression_aria_ride_is_pinned() -> None:
    """The r566 aria lane's vitest twin carries the dictionary-aria,
    machine-knob, marker-native-placeholder (the pure machine VALUE that
    never rides the dictionary), runtime-switch, and data-guard
    assertions so the ride cannot silently regress to page-local aria
    literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "ml"
        / "__tests__"
        / "MLSemiSupervisedRegressionAria.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    for pin in (
        "en.mlSemiSupervised.regressionBaseEstimatorAria",
        "en.mlSemiSupervised.regressionRandomStateAria",
        "fa.mlSemiSupervised.regressionMaskFractionAria",
        "fa.mlSemiSupervised.regressionHoldoutFractionAria",
        "Object.keys(fa.mlSemiSupervised)",
        "marker-native",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
