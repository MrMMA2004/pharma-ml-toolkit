# part27 Phase 6 (r565 — the aria-label long tail, the thirty-rounds
# firing continuing) — the guards for the ML page's workflow-builder
# stage's five parameter-control aria rides (``mlWorkflowBuilder``:
# templateAria, runModeAria, seedAria, syntheticRecordsAria, specAria).
#
# PURE APPEND to tests/test_frontend_i18n.py — the module constants
# _read, _ts_branch, SRC, I18N, FRONTEND and ML_PAGE already exist there
# (defined near its top); nothing below redefines any of them.


def test_the_ml_workflow_builder_aria_lane_consumes_the_dictionary() -> None:
    """The ML page's workflow-builder stage rides its five parameter
    controls' aria-label chrome through the ``mlWorkflowBuilder``
    branch — the template select, the run-mode select, the seed input,
    the synthetic-records input, and the spec textarea — while every
    machine VALUE (the seeded spec JSON payload, the seed/records
    numbers, the template option ids and node counts, the sync/job
    option VALUES, the bare ``mode`` visible request-key label) stays
    machine — a re-frozen English aria literal in the page is a red
    test."""
    src = _read(ML_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.mlWorkflowBuilder" in src
    assert "builderStrings" in src, "the lane var left the page top"

    # the lookup render sites — one pin per new key of the lane
    for pin in (
        "builderStrings.templateAria",
        "builderStrings.runModeAria",
        "builderStrings.seedAria",
        "builderStrings.syntheticRecordsAria",
        "builderStrings.specAria",
    ):
        assert pin in src, f"the aria lookup left the page: {pin}"

    # the re-frozen-literal refusals (the pre-flight aria literals that
    # moved into the dictionary — each was unique to this stage region)
    for refusal in (
        'aria-label="workflow template"',
        'aria-label="workflow run mode"',
        'aria-label="workflow seed"',
        'aria-label="workflow synthetic records"',
        'aria-label="workflow spec"',
    ):
        assert refusal not in src, f"the aria literal re-froze: {refusal}"

    # the machine VALUE stays machine — the run-mode option VALUES and
    # the bare ``mode`` visible label stay page-local verbatim
    for machine_pin in (
        '<option value="sync">{builderStrings.syncOptionLabel}</option>',
        '<option value="job">{builderStrings.jobOptionLabel}</option>',
    ):
        assert machine_pin in src, f"the machine pin left: {machine_pin}"


def test_the_ml_workflow_builder_aria_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlWorkflowBuilder`` branch with the
    identical flat key inventory (40 keys after the r565 append and the
    r570 residual lane's two appends — runAriaTemplate and
    runNodeRecordsAria — to the same branch); the five new English
    values are the pre-flight aria literals verbatim; the Persian is a
    real translation."""
    en_branch = _ts_branch(I18N / "en.ts", "mlWorkflowBuilder")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlWorkflowBuilder")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 40

    # the frozen English aria anchors (the pre-flight literals verbatim)
    assert en_branch["templateAria"] == "workflow template"
    assert en_branch["runModeAria"] == "workflow run mode"
    assert en_branch["seedAria"] == "workflow seed"
    assert en_branch["syntheticRecordsAria"] == "workflow synthetic records"
    assert en_branch["specAria"] == "workflow spec"

    # the Persian is real Persian (the new values carry Arabic-script
    # characters)
    for key in (
        "templateAria",
        "runModeAria",
        "seedAria",
        "syntheticRecordsAria",
        "specAria",
    ):
        assert any("\u0600" <= ch <= "\u06FF" for ch in fa_branch[key]), key


def test_the_ml_workflow_builder_aria_ride_is_pinned() -> None:
    """The r565 aria lane's vitest twin carries the dictionary-aria,
    machine-payload, runtime-switch, and data-guard assertions so the
    ride cannot silently regress to page-local aria literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "ml"
        / "__tests__"
        / "MLWorkflowBuilderAria.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    for pin in (
        "en.mlWorkflowBuilder.templateAria",
        "en.mlWorkflowBuilder.specAria",
        "fa.mlWorkflowBuilder.seedAria",
        "fa.mlWorkflowBuilder.specAria",
        "Object.keys(fa.mlWorkflowBuilder)",
        '"name": "guided-qsar"',
        "guided-qsar (3 nodes)",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
