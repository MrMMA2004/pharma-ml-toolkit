# part27 Phase 6 (r574 — the aria-label long tail) — the guards for the
# Configure Constraints/Objectives stage's four aria-label rides
# (``generativeConstraints``: registryPriorAria, objectiveKindAria,
# gaMutationModeAria, gaCrossoverModeAria).
#
# PURE APPEND to tests/test_frontend_i18n.py — the module constants
# _read, _ts_branch, SRC, I18N, FRONTEND, GENERATIVE_PAGE and the
# region-slice helper _generative_constraints_stage_region already
# exist there (defined by the r550/r551 lanes); nothing below
# redefines any of them.


def test_the_generative_constraints_aria_lane_consumes_the_dictionary() -> None:
    """The Generative page's Configure Constraints/Objectives stage rides
    its four selects' aria-label chrome through the
    ``generativeConstraints`` branch — the session registry's prior
    select, the objective-kind select, and the GA mutation/crossover
    mode selects — while every machine VALUE (the objective-kind names,
    the prior registry's own option text and measured report lines, the
    GA operator-mode values, the representation tokens, the prior-name
    field) stays machine — a re-frozen English aria literal in the
    stage is a red test."""
    src = _read(GENERATIVE_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.generativeConstraints" in src
    assert "constraintStrings" in src, "the lane var left the page top"
    region = _generative_constraints_stage_region(src)

    # the lookup render sites — one pin per new key of the lane
    for pin in (
        "constraintStrings.registryPriorAria",
        "constraintStrings.objectiveKindAria",
        "constraintStrings.gaMutationModeAria",
        "constraintStrings.gaCrossoverModeAria",
    ):
        assert pin in region, f"the aria lookup left the constraints stage: {pin}"

    # the re-frozen-literal refusals (the pre-flight aria literals that
    # moved into the dictionary)
    for refusal in (
        'aria-label="the session registry\'s prior"',
        'aria-label="the objective kind"',
        'aria-label="ga mutation mode"',
        'aria-label="ga crossover mode"',
    ):
        assert refusal not in region, f"the aria literal re-froze: {refusal}"

    # the machine VALUE stays machine — the catalog's own kinds, the
    # registry's own measured row, the operator-mode values behind the
    # localized glosses, and the prior-name field
    for machine_pin in (
        "{OBJECTIVE_KINDS.map((kind) => (",
        "{prior.name} · {prior.n_train_smiles} SMILES ·",
        "GA_MUTATION_LITERALS",
        "GA_CROSSOVER_LITERALS",
        'label="name"',
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"


def test_the_generative_constraints_aria_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``generativeConstraints`` branch with
    the identical flat key inventory (62 keys after the r574 append);
    the four new English aria values are the pre-flight aria literals
    verbatim; the Persian is a real translation with the machine token
    GA kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "generativeConstraints")
    fa_branch = _ts_branch(I18N / "fa.ts", "generativeConstraints")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 62

    # the frozen English aria anchors (the pre-flight literals verbatim)
    assert en_branch["registryPriorAria"] == "the session registry's prior"
    assert en_branch["objectiveKindAria"] == "the objective kind"
    assert en_branch["gaMutationModeAria"] == "ga mutation mode"
    assert en_branch["gaCrossoverModeAria"] == "ga crossover mode"

    # the machine tokens stay Latin inside the Persian arias
    assert "GA" in fa_branch["gaMutationModeAria"]
    assert "GA" in fa_branch["gaCrossoverModeAria"]

    # the Persian is real Persian (the four new values carry
    # Arabic-script characters)
    for key in (
        "registryPriorAria",
        "objectiveKindAria",
        "gaMutationModeAria",
        "gaCrossoverModeAria",
    ):
        assert any("\u0600" <= ch <= "\u06FF" for ch in fa_branch[key]), key


def test_the_generative_constraints_aria_ride_is_pinned() -> None:
    """The r574 aria lane's vitest twin carries the dictionary-aria,
    machine-row, runtime-switch, Persian-from-start, and data-guard
    assertions so the ride cannot silently regress to page-local aria
    literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "generative"
        / "__tests__"
        / "GenerativeConstraintsAria.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the dictionary arias, the
    # machine rows, the runtime switch, the Persian drive, the data
    # guards)
    for pin in (
        "en.generativeConstraints.registryPriorAria",
        "en.generativeConstraints.objectiveKindAria",
        "en.generativeConstraints.gaMutationModeAria",
        "en.generativeConstraints.gaCrossoverModeAria",
        "fa.generativeConstraints.registryPriorAria",
        "fa.generativeConstraints.gaMutationModeAria",
        "Object.keys(fa.generativeConstraints)",
        "smiles-prior · 10 SMILES · 8 epochs · final loss 0.7391",
        '"sas", "similarity", "multi"',
        'getSettingsStore().update({ language: "fa" })',
        "پیشینِ رجیستریِ نشست",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
