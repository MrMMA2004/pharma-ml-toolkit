# part27 Phase 6 (r569 — the aria-label long tail, the thirty-rounds
# firing continuing) — the guards for the ML page's experimental-design
# (RSM) stage's fifteen static aria rides (``mlExperimentalDesign``:
# designAria, alphaTypeAria, centerPointsAria, seedAria, randomizeAria,
# blocksAria, datasetAria, confidenceAria, predictModelIdAria,
# predictPointsAria, contourFactorXAria, contourFactorYAria,
# contourModeAria, contourGridAria, contourResponseAria).
#
# PURE APPEND to tests/test_frontend_i18n.py — the module constants
# _read, _ts_branch, SRC, I18N, FRONTEND and ML_PAGE already exist there
# (defined near its top); nothing below redefines any of them.


def test_the_ml_rsm_aria_lane_consumes_the_dictionary() -> None:
    """The ML page's experimental-design (RSM) stage rides its fifteen
    static aria-labelled controls through the
    ``mlExperimentalDesign`` branch — the design select, the alpha-type
    select, the center-points/seed inputs, the randomize/blocks
    checkboxes, the dataset select, the confidence input, the predict
    model-id/points controls, and the contour factor-x/factor-y/mode/
    grid/response controls — while every machine VALUE (the demo factor
    names/ranges/units, the design and run-type vocabulary, the JSON
    points placeholder — a pure VALUE, never a dictionary key, the bare
    ``design``/``mode`` visible request-key labels) stays machine — a
    re-frozen English aria literal in the page is a red test."""
    src = _read(ML_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.mlExperimentalDesign" in src
    assert "doeStrings" in src, "the lane var left the page top"

    # the lookup render sites — one pin per new key of the lane
    for pin in (
        "doeStrings.designAria",
        "doeStrings.alphaTypeAria",
        "doeStrings.centerPointsAria",
        "doeStrings.seedAria",
        "doeStrings.randomizeAria",
        "doeStrings.blocksAria",
        "doeStrings.datasetAria",
        "doeStrings.confidenceAria",
        "doeStrings.predictModelIdAria",
        "doeStrings.predictPointsAria",
        "doeStrings.contourFactorXAria",
        "doeStrings.contourFactorYAria",
        "doeStrings.contourModeAria",
        "doeStrings.contourGridAria",
        "doeStrings.contourResponseAria",
    ):
        assert pin in src, f"the aria lookup left the page: {pin}"

    # the re-frozen-literal refusals (the pre-flight aria literals that
    # moved into the dictionary — each was unique to the RSM region)
    for refusal in (
        'aria-label="rsm design"',
        'aria-label="rsm alpha type"',
        'aria-label="rsm center points"',
        'aria-label="rsm seed"',
        'aria-label="rsm randomize"',
        'aria-label="rsm blocks"',
        'aria-label="rsm dataset"',
        'aria-label="rsm confidence"',
        'aria-label="rsm predict model id"',
        'aria-label="rsm predict points"',
        'aria-label="rsm contour factor x"',
        'aria-label="rsm contour factor y"',
        'aria-label="rsm contour mode"',
        'aria-label="rsm contour grid"',
        'aria-label="rsm contour response"',
    ):
        assert refusal not in src, f"the aria literal re-froze: {refusal}"

    # the machine VALUE stays machine — the JSON points placeholder is
    # a pure VALUE (stays page-local verbatim, never a dictionary key)
    # and the design/mode option VALUES stay machine
    for machine_pin in (
        'placeholder=\'[{"temperature_c": 70, "ph": 7, "substrate_mM": 30}]\'',
        '<option value="response">{doeStrings.responseSurfaceOption}</option>',
        '<option value="desirability">',
    ):
        assert machine_pin in src, f"the machine pin left: {machine_pin}"


def test_the_ml_rsm_aria_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlExperimentalDesign`` branch with
    the identical flat key inventory (118 keys after the r569 append
    and the r570 sweep's eleven factor/goal template appends to the same
    branch); the fifteen new English values are the pre-flight aria
    literals verbatim; the Persian is a real translation with the
    ``rsm`` machine token kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "mlExperimentalDesign")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlExperimentalDesign")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 118

    # the frozen English aria anchors (the pre-flight literals verbatim)
    assert en_branch["designAria"] == "rsm design"
    assert en_branch["alphaTypeAria"] == "rsm alpha type"
    assert en_branch["centerPointsAria"] == "rsm center points"
    assert en_branch["seedAria"] == "rsm seed"
    assert en_branch["randomizeAria"] == "rsm randomize"
    assert en_branch["blocksAria"] == "rsm blocks"
    assert en_branch["datasetAria"] == "rsm dataset"
    assert en_branch["confidenceAria"] == "rsm confidence"
    assert en_branch["predictModelIdAria"] == "rsm predict model id"
    assert en_branch["predictPointsAria"] == "rsm predict points"
    assert en_branch["contourFactorXAria"] == "rsm contour factor x"
    assert en_branch["contourFactorYAria"] == "rsm contour factor y"
    assert en_branch["contourModeAria"] == "rsm contour mode"
    assert en_branch["contourGridAria"] == "rsm contour grid"
    assert en_branch["contourResponseAria"] == "rsm contour response"

    # the rsm machine token stays Latin inside the Persian arias
    for key in (
        "designAria",
        "alphaTypeAria",
        "centerPointsAria",
        "seedAria",
        "randomizeAria",
        "blocksAria",
        "datasetAria",
        "confidenceAria",
        "predictModelIdAria",
        "predictPointsAria",
        "contourFactorXAria",
        "contourFactorYAria",
        "contourModeAria",
        "contourGridAria",
        "contourResponseAria",
    ):
        assert "rsm" in fa_branch[key], key
        assert any("\u0600" <= ch <= "\u06FF" for ch in fa_branch[key]), key


def test_the_ml_rsm_aria_ride_is_pinned() -> None:
    """The r569 aria lane's vitest twin carries the dictionary-aria,
    machine-factor/goal, runtime-switch, and data-guard assertions so
    the ride cannot silently regress to page-local aria literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "ml"
        / "__tests__"
        / "MLExperimentalDesignAria.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    for pin in (
        "en.mlExperimentalDesign.designAria",
        "en.mlExperimentalDesign.contourResponseAria",
        "en.mlExperimentalDesign.factorNameAriaTemplate",
        "fa.mlExperimentalDesign.goalForAriaTemplate",
        "fa.mlExperimentalDesign.contourGridAria",
        "Object.keys(fa.mlExperimentalDesign)",
        "rsm factor 1 name",
        "rsm goal for yield_pct",
        "temperature_c",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
