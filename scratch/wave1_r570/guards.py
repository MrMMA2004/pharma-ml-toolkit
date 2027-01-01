# part27 Phase 6 (r570 — the aria-label long tail, the thirty-rounds
# firing closing) — the guards for the ML page's residual aria rides:
# the page-global ErrorBanner's prefix (``mlSelectDataset``:
# requestFailedPrefix), the Workflow Builder ledger drill-down's
# node-record table aria + run-row template aria
# (``mlWorkflowBuilder``: runNodeRecordsAria, runAriaTemplate), and the
# r570 sweep's remaining aria templates (``mlMultiobjective``:
# objectiveAriaTemplate; ``mlExperimentalDesign``:
# factorNameAriaTemplate, factorLowAriaTemplate,
# factorHighAriaTemplate, factorUnitAriaTemplate,
# removeFactorAriaTemplate, responseColumnAriaTemplate,
# goalForAriaTemplate, lowForAriaTemplate, highForAriaTemplate,
# targetForAriaTemplate, weightForAriaTemplate).
#
# PURE APPEND to tests/test_frontend_i18n.py — the module constants
# _read, _ts_branch, SRC, I18N, FRONTEND and ML_PAGE already exist there
# (defined near its top); nothing below redefines any of them.


def test_the_ml_residual_aria_lane_consumes_the_dictionary() -> None:
    """The ML page's residual aria chrome rides the live locale: the
    page-global ErrorBanner's "Request failed:" prefix through the
    page's first stage branch (the datasetsImport precedent — the
    banner's own useTranslation hook; the machine error message stays
    verbatim), the Workflow Builder ledger drill-down's node-record
    table aria and run-row template through the region's own
    ``mlWorkflowBuilder`` branch, and the r570 sweep's remaining aria
    template literals (the multiobjective objective checkbox template
    and the RSM factor/goal templates) through their stages' own
    branches — while every machine VALUE (the run ids, the node
    records, the objective ids, the factor indices, the column and
    response names) stays machine — a re-frozen English literal in the
    page is a red test."""
    src = _read(ML_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.mlSelectDataset" in src
    assert "t.mlWorkflowBuilder" in src

    # the shared banner's prefix rides the first stage branch through
    # the banner's own hook (page-level — the banner renders wherever
    # an error lands); the message stays the machine error string
    assert "t.mlSelectDataset.requestFailedPrefix" in src, (
        "the error banner's prefix left the dictionary"
    )
    assert '"Request failed:"' not in src, "the banner prefix re-froze"

    # the ledger drill-down's aria rides the region's own branch (the
    # block binds its own useTranslation — the r570 residual judgment:
    # the builder stage's drill-down, not mlExport)
    for pin in (
        "builderStrings.runAriaTemplate",
        "builderStrings.runNodeRecordsAria",
        "fmtN(builderStrings.runAriaTemplate, [row.run_id])",
    ):
        assert pin in src, f"the drill-down aria lookup left the page: {pin}"

    # the sweep's template lookups (the machine ids ride the {0} slots)
    for pin in (
        "fmtN(mooStrings.objectiveAriaTemplate, [label])",
        "fmtN(doeStrings.factorNameAriaTemplate, [String(i + 1)])",
        "fmtN(doeStrings.factorLowAriaTemplate, [String(i + 1)])",
        "fmtN(doeStrings.factorHighAriaTemplate, [String(i + 1)])",
        "fmtN(doeStrings.factorUnitAriaTemplate, [String(i + 1)])",
        "fmtN(doeStrings.removeFactorAriaTemplate, [String(i + 1)])",
        "fmtN(doeStrings.responseColumnAriaTemplate, [col])",
        "fmtN(doeStrings.goalForAriaTemplate, [r])",
        "fmtN(doeStrings.lowForAriaTemplate, [r])",
        "fmtN(doeStrings.highForAriaTemplate, [r])",
        "fmtN(doeStrings.targetForAriaTemplate, [r])",
        "fmtN(doeStrings.weightForAriaTemplate, [r])",
    ):
        assert pin in src, f"the sweep template lookup left the page: {pin}"

    # the re-frozen-literal refusals (the pre-flight literals that moved
    # into the dictionary — each was unique to its region)
    for refusal in (
        'aria-label="The run\'s node records"',
        "aria-label={`workflow run ${row.run_id}`}",
        "aria-label={`multiobjective objective ${label}`}",
        "aria-label={`rsm factor ${i + 1} name`}",
        "aria-label={`rsm factor ${i + 1} low`}",
        "aria-label={`rsm factor ${i + 1} high`}",
        "aria-label={`rsm factor ${i + 1} unit`}",
        "aria-label={`rsm remove factor ${i + 1}`}",
        "aria-label={`rsm response column ${col}`}",
        "aria-label={`rsm goal for ${r}`}",
        "aria-label={`rsm low for ${r}`}",
        "aria-label={`rsm high for ${r}`}",
        "aria-label={`rsm target for ${r}`}",
        "aria-label={`rsm weight for ${r}`}",
    ):
        assert refusal not in src, f"the aria literal re-froze: {refusal}"

    # the machine VALUE stays machine — the run ids and node records
    # render verbatim through the drill-down's own cells
    for machine_pin in (
        "{row.run_id}",
        "{node.node_id}",
        "{node.step_id}",
    ):
        assert machine_pin in src, f"the machine pin left: {machine_pin}"


def test_the_ml_residual_aria_branch_is_bilingual() -> None:
    """Both dictionaries carry the residual lanes' four branches with
    the identical flat key inventories after the r570 appends
    (``mlSelectDataset`` 5 keys, ``mlWorkflowBuilder`` 40 keys,
    ``mlMultiobjective`` 35 keys, ``mlExperimentalDesign`` 118 keys);
    the new English values are the pre-flight literals verbatim; the
    Persian is a real translation with the machine tokens kept Latin
    where they name machine vocabulary (weight_mode-style enums do not
    ride this lane — the rsm token does, per its stage's convention)."""
    en_select = _ts_branch(I18N / "en.ts", "mlSelectDataset")
    fa_select = _ts_branch(I18N / "fa.ts", "mlSelectDataset")
    en_builder = _ts_branch(I18N / "en.ts", "mlWorkflowBuilder")
    fa_builder = _ts_branch(I18N / "fa.ts", "mlWorkflowBuilder")
    en_moo = _ts_branch(I18N / "en.ts", "mlMultiobjective")
    fa_moo = _ts_branch(I18N / "fa.ts", "mlMultiobjective")
    en_doe = _ts_branch(I18N / "en.ts", "mlExperimentalDesign")
    fa_doe = _ts_branch(I18N / "fa.ts", "mlExperimentalDesign")

    assert sorted(en_select) == sorted(fa_select) and len(en_select) == 5
    assert sorted(en_builder) == sorted(fa_builder) and len(en_builder) == 40
    assert sorted(en_moo) == sorted(fa_moo) and len(en_moo) == 35
    assert sorted(en_doe) == sorted(fa_doe) and len(en_doe) == 118

    # the frozen English anchors (the pre-flight literals verbatim)
    assert en_select["requestFailedPrefix"] == "Request failed:"
    assert en_builder["runAriaTemplate"] == "workflow run {0}"
    assert en_builder["runNodeRecordsAria"] == "The run's node records"
    assert en_moo["objectiveAriaTemplate"] == "multiobjective objective {0}"
    assert en_doe["factorNameAriaTemplate"] == "rsm factor {0} name"
    assert en_doe["factorLowAriaTemplate"] == "rsm factor {0} low"
    assert en_doe["factorHighAriaTemplate"] == "rsm factor {0} high"
    assert en_doe["factorUnitAriaTemplate"] == "rsm factor {0} unit"
    assert en_doe["removeFactorAriaTemplate"] == "rsm remove factor {0}"
    assert en_doe["responseColumnAriaTemplate"] == "rsm response column {0}"
    assert en_doe["goalForAriaTemplate"] == "rsm goal for {0}"
    assert en_doe["lowForAriaTemplate"] == "rsm low for {0}"
    assert en_doe["highForAriaTemplate"] == "rsm high for {0}"
    assert en_doe["targetForAriaTemplate"] == "rsm target for {0}"
    assert en_doe["weightForAriaTemplate"] == "rsm weight for {0}"

    # the Persian values are real Persian (Arabic-script characters) and
    # the rsm machine token stays Latin inside the RSM templates
    assert any("\u0600" <= ch <= "\u06FF" for ch in fa_select["requestFailedPrefix"])
    assert any("\u0600" <= ch <= "\u06FF" for ch in fa_builder["runNodeRecordsAria"])
    assert any("\u0600" <= ch <= "\u06FF" for ch in fa_moo["objectiveAriaTemplate"])
    for key in (
        "factorNameAriaTemplate",
        "factorLowAriaTemplate",
        "factorHighAriaTemplate",
        "factorUnitAriaTemplate",
        "removeFactorAriaTemplate",
        "responseColumnAriaTemplate",
        "goalForAriaTemplate",
        "lowForAriaTemplate",
        "highForAriaTemplate",
        "targetForAriaTemplate",
        "weightForAriaTemplate",
    ):
        assert "rsm" in fa_doe[key], key
        assert any("\u0600" <= ch <= "\u06FF" for ch in fa_doe[key]), key


def test_the_ml_residual_aria_ride_is_pinned() -> None:
    """The r570 residual aria lane's vitest twin carries the
    dictionary-aria, machine-row, error-path (the shared banner's
    prefix riding the dictionary while the machine error string stays
    verbatim), runtime-switch, and data-guard assertions so the ride
    cannot silently regress to page-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "ml"
        / "__tests__"
        / "MLResidualAria.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    for pin in (
        "en.mlSelectDataset.requestFailedPrefix",
        "fa.mlSelectDataset.requestFailedPrefix",
        "en.mlWorkflowBuilder.runNodeRecordsAria",
        "en.mlWorkflowBuilder.runAriaTemplate",
        "fa.mlWorkflowBuilder.runNodeRecordsAria",
        "Object.keys(fa.mlSelectDataset)",
        "Object.keys(fa.mlWorkflowBuilder)",
        "the runs ledger is unreachable",
        "dataset.import",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
