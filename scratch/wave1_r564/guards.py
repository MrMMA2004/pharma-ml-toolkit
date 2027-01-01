# part27 Phase 6 (r564 — the aria-label long tail, the thirty-rounds
# firing continuing) — the guards for the ML page's multi-objective
# optimization stage's four parameter-control aria rides
# (``mlMultiobjective``: modelAria, taskAria, samplerAria,
# weightModeAria).
#
# PURE APPEND to tests/test_frontend_i18n.py — the module constants
# _read, _ts_branch, SRC, I18N, FRONTEND and ML_PAGE already exist there
# (defined near its top); nothing below redefines any of them.


def test_the_ml_multiobjective_aria_lane_consumes_the_dictionary() -> None:
    """The ML page's multi-objective optimization stage rides its four
    parameter controls' aria-label chrome through the
    ``mlMultiobjective`` branch — the model text input, the task select,
    the sampler select, and the weight_mode select — while every machine
    VALUE (the seeded model name, the task/sampler/weight_mode option
    values, the objective ids, the bare task/sampler/weights visible
    request-key labels) stays machine — a re-frozen English aria
    literal in the page is a red test."""
    src = _read(ML_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.mlMultiobjective" in src
    assert "mooStrings" in src, "the lane var left the page top"

    # the lookup render sites — one pin per new key of the lane
    for pin in (
        "mooStrings.modelAria",
        "mooStrings.taskAria",
        "mooStrings.samplerAria",
        "mooStrings.weightModeAria",
    ):
        assert pin in src, f"the aria lookup left the page: {pin}"

    # the re-frozen-literal refusals (the pre-flight aria literals that
    # moved into the dictionary — each was unique to this stage region)
    for refusal in (
        'aria-label="multiobjective model"',
        'aria-label="multiobjective task"',
        'aria-label="multiobjective sampler"',
        'aria-label="multiobjective weight_mode"',
    ):
        assert refusal not in src, f"the aria literal re-froze: {refusal}"

    # the machine VALUE stays machine — the select option values and the
    # bare request-key visible labels stay page-local verbatim (the
    # n_jobs precedent)
    for machine_pin in (
        '<option value="classification">classification</option>',
        '<option value="regression">regression</option>',
        '<option value="tpe">tpe</option>',
        '<option value="random">random</option>',
        '<option value="spread">spread</option>',
    ):
        assert machine_pin in src, f"the machine pin left: {machine_pin}"


def test_the_ml_multiobjective_aria_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlMultiobjective`` branch with the
    identical flat key inventory (35 keys after the r564 append and the
    r570 sweep's objectiveAriaTemplate append to the same branch); the
    four new English values are the pre-flight aria literals verbatim;
    the Persian is a real translation with the ``weight_mode`` machine
    enum token kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "mlMultiobjective")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlMultiobjective")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 35

    # the frozen English aria anchors (the pre-flight literals verbatim)
    assert en_branch["modelAria"] == "multiobjective model"
    assert en_branch["taskAria"] == "multiobjective task"
    assert en_branch["samplerAria"] == "multiobjective sampler"
    assert en_branch["weightModeAria"] == "multiobjective weight_mode"

    # the machine enum token stays Latin inside the Persian aria prose
    assert "weight_mode" in fa_branch["weightModeAria"]

    # the Persian is real Persian (the new values carry Arabic-script
    # characters)
    for key in ("modelAria", "taskAria", "samplerAria", "weightModeAria"):
        assert any("\u0600" <= ch <= "\u06FF" for ch in fa_branch[key]), key


def test_the_ml_multiobjective_aria_ride_is_pinned() -> None:
    """The r564 aria lane's vitest twin carries the dictionary-aria,
    machine-option, runtime-switch, and data-guard assertions so the
    ride cannot silently regress to page-local aria literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "ml"
        / "__tests__"
        / "MLMultiobjectiveAria.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    for pin in (
        "en.mlMultiobjective.modelAria",
        "en.mlMultiobjective.weightModeAria",
        "fa.mlMultiobjective.modelAria",
        "fa.mlMultiobjective.weightModeAria",
        "Object.keys(fa.mlMultiobjective)",
        "multiobjective objective score",
        "random_forest",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
