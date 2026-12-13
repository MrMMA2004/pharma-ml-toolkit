# ---------------------------------------------------------------------------
# part27 Phase 6 (r552 — the thirty-rounds firing continuing, batch C wave
# 3) — the Generative page-body's Validate stage lane guards (the
# ``generativeValidate`` branch, the ride, and the twin): the blank-SMILES
# accounting note, the validate pair with its busy label and the
# descriptor route note, the job relay's result label, the valid/invalid
# verdict cards with their count templates and descriptions, the verdict
# empty state, the MOSES generation metrics card with its description and
# the reference-corpus select, the compute pair, the working-set count
# note, the novelty not-measured note, the IntDiv truncation note, the
# property-shifts title with the four table headers, the reference lead
# with its none-supplied note, and the metrics empty state (29 keys).
#
# Staged for tests/test_frontend_i18n.py — the module constants _read,
# _ts_branch, SRC, I18N, FRONTEND already exist there, and the page
# constant GENERATIVE_PAGE (defined by the r550 generate-lane guards
# above) is reused as-is — no redefinition.


def _generative_validate_stage_region(src: str) -> str:
    """The stage-gated region of the Validate lane: from the JSX gate
    ``{stage === "validate" && (`` to the next stage gate
    (``{stage === "properties" && (``) — the slice the region-scoped
    re-frozen-literal refusals police (phrases the page-top doc
    comments, the shared PropertyShiftFigure helper's own chart
    instrumentation, or the Calculate Properties stage's prose
    legitimately carry stay out of scope)."""
    start = src.find('{stage === "validate" && (')
    assert start != -1, "the validate stage gate left the page"
    end = src.find('{stage === "properties" && (', start)
    assert end != -1, "the following stage gate left the page"
    return src[start:end]


def test_the_generative_validate_lane_consumes_the_dictionary() -> None:
    """The Generative page renders its Validate stage — the blank-SMILES
    accounting note, the validate pair with its busy label and the
    descriptor route note, the job relay's result label, the valid/invalid
    verdict cards with their count templates and descriptions, the verdict
    empty state, the MOSES generation metrics card with its description,
    the reference-corpus label with its three options, the compute pair
    with its busy label, the working-set count note, the novelty
    not-measured note, the IntDiv truncation note, the property-shifts
    title with the property-shift table's four headers, the reference
    lead with its none-supplied note, and the metrics empty state —
    through the ``generativeValidate`` branch while every machine VALUE
    (the MOSES validity/uniqueness/novelty/IntDiv1/scaffold-diversity
    headline labels, the QED/SA-class property rows, the SMILES tokens,
    the computed percentages and counts, the reference select's
    machine values, the aria labels, the descriptor.progress telemetry,
    and the backend's own route paths) stays machine — a re-frozen
    English literal in the stage region is a red test."""
    src = _read(GENERATIVE_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.generativeValidate" in src
    assert "validateStrings" in src, "the lane var left the page top"
    region = _generative_validate_stage_region(src)

    # the lookup render sites — one pin per key of the branch (29)
    for pin in (
        "validateStrings.blankCountNoteTemplate",
        "validateStrings.validatingBusyLabel",
        "validateStrings.validateButton",
        "validateStrings.descriptorRouteNote",
        "validateStrings.descriptorResultLabel",
        "validateStrings.validCardTitleTemplate",
        "validateStrings.validCardDescription",
        "validateStrings.invalidCardTitleTemplate",
        "validateStrings.invalidCardDescription",
        "validateStrings.verdictEmptyState",
        "validateStrings.metricsCardTitle",
        "validateStrings.metricsCardDescription",
        "validateStrings.referenceCorpusLabel",
        "validateStrings.referenceNoneOption",
        "validateStrings.referenceInlineOptionTemplate",
        "validateStrings.referenceDatasetOption",
        "validateStrings.auditingBusyLabel",
        "validateStrings.computeMetricsButton",
        "validateStrings.workingSetCountNote",
        "validateStrings.noveltyNotMeasuredNote",
        "validateStrings.pairwiseTruncatedNote",
        "validateStrings.propertyShiftsTitle",
        "validateStrings.propertyHeader",
        "validateStrings.generatedMeanHeader",
        "validateStrings.referenceMeanHeader",
        "validateStrings.shiftHeader",
        "validateStrings.referenceLead",
        "validateStrings.referenceNoneNote",
        "validateStrings.metricsEmptyState",
    ):
        assert pin in region, f"the lane lookup left the validate stage: {pin}"

    # the machine VALUE stays machine — the MOSES headline labels (the
    # validity/QED/SA-class vocabulary), the descriptor.progress
    # telemetry line, and the select's machine values + arias
    for machine_pin in (
        'label: "validity"',
        'label: "uniqueness"',
        'label: "novelty"',
        'label: "IntDiv1"',
        'label: "scaffold diversity"',
        "descriptor.progress: {descriptorProgress}",
        'aria-label="metrics reference source"',
        'aria-label="moses headline metrics"',
        'aria-label="moses property shifts"',
        'event.target.value as "none" | "inline" | "dataset"',
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"

    # the measured report values stay machine (composed at render time
    # from the backend's own numbers, never frozen into the dictionary)
    for report_pin in (
        "`${(metricsResult.valid_fraction * 100).toFixed(1)}% (${metricsResult.n_valid}/${metricsResult.n_generated})`",
        "`${(metricsResult.unique_fraction * 100).toFixed(1)}% (${metricsResult.n_unique}/${metricsResult.n_valid})`",
        "`${(metricsResult.novel_fraction * 100).toFixed(1)}% (${metricsResult.n_novel}/${metricsResult.n_unique})`",
        "metricsResult.internal_diversity_1.toFixed(3)",
        "`${metricsResult.scaffold_diversity.toFixed(3)} (${metricsResult.n_scaffolds} scaffolds)`",
        "`${metricsResult.reference.source} (${metricsResult.reference.n} SMILES)`",
        '{row.generated_mean === null ? "—" : row.generated_mean.toFixed(3)}',
        '{row.reference_mean === null ? "—" : row.reference_mean.toFixed(3)}',
        '{row.shift === null ? "—" : row.shift.toFixed(3)}',
        '` (${workingSetLabel})`',
    ):
        assert report_pin in region, f"the report pin left: {report_pin}"

    # the request vocabulary rides the backend's own shapes (the
    # descriptor + metrics call sites and the blank-dropping request
    # list, with the chemistry engine's own cap mirrored client-side)
    for request_pin in (
        "chemistryApi.descriptors(",
        "descriptorRequest.map((entry) => entry.row.smiles),",
        '{ descriptorSet: "rdkit_all" }',
        "generativeApi.metrics({",
        "generated: workingSet.map((row) => row.smiles),",
        "inlineCorpus.slice(0, 200)",
        'metricsReference === "dataset" ? selectedDatasetId : null',
        "const blankCount = workingSet.length - descriptorRequest.length;",
    ):
        assert request_pin in src, f"the request pin left: {request_pin}"

    # the template fills ride the runtime fmt helper (the slots are
    # positional; the values stay machine)
    for fill_pin in (
        "fmt(validateStrings.blankCountNoteTemplate, String(blankCount))",
        "fmt(validateStrings.validCardTitleTemplate, String(validity.valid.length))",
        "fmt(validateStrings.invalidCardTitleTemplate, String(validity.invalid.length))",
        "String(inlineCorpus.length),",
        "String(workingSet.length),",
    ):
        assert fill_pin in region, f"the fill pin left: {fill_pin}"

    # the re-frozen-literal refusals — the pre-flight literals that
    # moved into the dictionary (page-wide for the distinctive
    # phrases; the JSX entity and rendered forms both refused)
    for refusal in (
        '"validating…"',
        '"Validate generated molecules"',
        '"auditing…"',
        '"Compute MOSES metrics"',
        "the descriptor frame relay",
        "the molecules the descriptor engine actually parsed",
        "stated, never hidden",
        "The verdict arrives with the descriptor frame",
        "MOSES generation metrics",
        "How good the generated set is",
        "none (novelty not measured)",
        "the inline starting molecules",
        "the selected dataset column",
        "molecules in the working set",
        "not measured (no reference)",
        "the IntDiv loops ran on the first 2000",
        "property shifts — generated vs reference means",
        "none supplied — novelty and the reference means are honestly not measured",
        "The metrics card rides the working set from Generate",
        "blank sampled SMILES",
        "blank-as-invalid",
        "non-empty-string validator",
        "novelty vs your reference corpus",
        "needs a working set from Generate",
        "the engine's own null",
        "never a fake 1.0",
        "Valid — {validity.valid.length}",
        "Invalid — {validity.invalid.length}",
        "the reference:",
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"

    # region-scoped where a page comment, the shared chart helper, or
    # the neighbor stage could legitimately carry the phrase (the
    # page-top doc comment carries the route note's own verdict prose
    # and "client-side guess"; the handler comments carry "never
    # hidden" and "reference corpus"; the GEN-2 in-region comment
    # carries "reference corpus" and the honest "not measured" prose;
    # the shared PropertyShiftFigure carries the chart's own
    # "generated mean"/"reference mean" trace names)
    for region_refusal in (
        "client-side guess",
        "never hidden",
        "never a client-side",
        '{["property", "generated mean", "reference mean", "shift"].map((header) => (',
        "reference corpus\n                <select",
    ):
        assert region_refusal not in region, (
            f"the literal re-froze in the validate stage: {region_refusal}"
        )


def test_the_generative_validate_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``generativeValidate`` branch with the
    identical flat key inventory (29 keys); the English values are the
    pre-flight literals verbatim (the frozen anchors, the JSX entities
    normalized to the rendered characters, the blank note's typographic
    apostrophes kept as typed); the Persian is a real translation with
    the machine tokens (the backend's own route paths POST
    /api/v1/chemistry/descriptors, rdkit_all, chemistry.py, MOSES,
    IntDiv1, SMILES, none, null, and the {0} slot markers) kept Latin
    inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "generativeValidate")
    fa_branch = _ts_branch(I18N / "fa.ts", "generativeValidate")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 29

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["validateButton"] == "Validate generated molecules"
    assert en_branch["validatingBusyLabel"] == "validating…"
    assert en_branch["auditingBusyLabel"] == "auditing…"
    assert en_branch["descriptorResultLabel"] == "the descriptor frame relay"
    assert en_branch["validCardTitleTemplate"] == "Valid — {0}"
    assert en_branch["invalidCardTitleTemplate"] == "Invalid — {0}"
    assert en_branch["referenceCorpusLabel"] == "reference corpus"
    assert en_branch["referenceNoneOption"] == "none (novelty not measured)"
    assert en_branch["referenceInlineOptionTemplate"] == (
        "the inline starting molecules ({0})"
    )
    assert en_branch["noveltyNotMeasuredNote"] == "not measured (no reference)"
    assert en_branch["propertyShiftsTitle"] == (
        "property shifts — generated vs reference means"
    )
    assert en_branch["propertyHeader"] == "property"
    assert en_branch["generatedMeanHeader"] == "generated mean"
    assert en_branch["referenceMeanHeader"] == "reference mean"
    assert en_branch["shiftHeader"] == "shift"
    assert en_branch["referenceLead"] == "the reference:"
    assert en_branch["descriptorRouteNote"] == (
        "POST /api/v1/chemistry/descriptors (rdkit_all) over the working "
        "set — the backend drops every SMILES it cannot parse, so the "
        "frame's own index is the validity verdict, never a client-side "
        "guess"
    )
    assert en_branch["validCardDescription"] == (
        "the molecules the descriptor engine actually parsed"
    )
    assert en_branch["invalidCardDescription"] == (
        "dropped by the backend's own parse — stated, never hidden"
    )
    assert en_branch["verdictEmptyState"] == (
        "The verdict arrives with the descriptor frame — run the lane "
        "above (needs a working set from Generate)."
    )
    assert en_branch["metricsCardTitle"] == "MOSES generation metrics"
    assert en_branch["metricsCardDescription"] == (
        "How good the generated set is, the MOSES way — validity, "
        "uniqueness, internal diversity, and property shifts against a "
        "chosen reference corpus. Novelty needs that reference; without "
        'one it renders the honest "not measured", never a fake 1.0.'
    )
    assert en_branch["workingSetCountNote"] == "{0} molecules in the working set"
    assert en_branch["pairwiseTruncatedNote"] == (
        "the IntDiv loops ran on the first 2000 canonical-sorted unique "
        "molecules (the engine's own deterministic head, flagged honestly)"
    )
    assert en_branch["referenceNoneNote"] == (
        "none supplied — novelty and the reference means are honestly not "
        "measured (the engine's own null, never a fake 1.0)"
    )
    assert en_branch["metricsEmptyState"] == (
        "The metrics card rides the working set from Generate — validity "
        "confirmed against the parse verdict, uniqueness, novelty vs your "
        "reference corpus, the internal diversity and the property-shift "
        "table."
    )
    assert en_branch["blankCountNoteTemplate"] == (
        "{0} blank sampled SMILES — the descriptor request\u2019s own "
        "contract (chemistry.py\u2019s non-empty-string validator) drops "
        "them before the request fires; they count in the invalid lane "
        "below, the backend\u2019s own blank-as-invalid verdict, never "
        "hidden."
    )

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    for token in (
        "POST /api/v1/chemistry/descriptors",
        "rdkit_all",
        "SMILES",
    ):
        assert token in fa_branch["descriptorRouteNote"], (
            f"the {token} token left the Persian route note"
        )
    for token in ("chemistry.py", "SMILES", "{0}"):
        assert token in fa_branch["blankCountNoteTemplate"], (
            f"the {token} token left the Persian blank note"
        )
    assert "MOSES" in fa_branch["metricsCardTitle"]
    assert "MOSES" in fa_branch["computeMetricsButton"]
    assert "MOSES" in fa_branch["metricsCardDescription"]
    assert "IntDiv" in fa_branch["pairwiseTruncatedNote"]
    assert "2000" in fa_branch["pairwiseTruncatedNote"]
    assert "none" in fa_branch["referenceNoneOption"]
    assert "null" in fa_branch["referenceNoneNote"]
    assert "1.0" in fa_branch["referenceNoneNote"]
    assert "1.0" in fa_branch["metricsCardDescription"]
    assert "{0}" in fa_branch["validCardTitleTemplate"]
    assert "{0}" in fa_branch["invalidCardTitleTemplate"]
    assert "{0}" in fa_branch["workingSetCountNote"]
    assert "{0}" in fa_branch["referenceInlineOptionTemplate"]
    assert " — " in fa_branch["validCardTitleTemplate"]
    assert fa_branch["referenceLead"].endswith(":")

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_generative_validate_ride_is_pinned() -> None:
    """The Validate stage lane's vitest twin carries the frozen-anchor,
    pre-run-disarm, payload-pin, verdict-card, blank-accounting,
    metrics-cell, property-shift-table, busy-label, error-path,
    job-relay, runtime-switch, Persian-from-start (the validate lane
    driven end-to-end under the Persian chrome), and data-guard
    assertions so the ride cannot silently regress to page-local
    literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "generative"
        / "__tests__"
        / "GenerativeValidate.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # machine payloads, the busy labels, the runtime switch, the
    # Persian drive, the data guards)
    for pin in (
        "en.generativeValidate.validateButton",
        "en.generativeValidate.descriptorRouteNote",
        "en.generativeValidate.verdictEmptyState",
        "en.generativeValidate.metricsEmptyState",
        "en.generativeValidate.blankCountNoteTemplate",
        "en.generativeValidate.metricsCardDescription",
        "en.generativeValidate.referenceNoneOption",
        "en.generativeValidate.referenceInlineOptionTemplate",
        "en.generativeValidate.noveltyNotMeasuredNote",
        "en.generativeValidate.pairwiseTruncatedNote",
        "en.generativeValidate.propertyShiftsTitle",
        "en.generativeValidate.referenceNoneNote",
        "fa.generativeValidate.validateButton",
        "fa.generativeValidate.validCardTitleTemplate",
        "fa.generativeValidate.metricsCardTitle",
        "fa.generativeValidate.propertyHeader",
        "fa.stageVocabulary",
        "Object.keys(fa.generativeValidate)",
        "toHaveLength(29)",
        "POST /api/v1/chemistry/descriptors",
        "rdkit_all",
        "chemistry.py",
        "در حالِ اعتبارسنجی…",
        "Request failed:",
        "descriptors failed: engine offline",
        "no dataset selected — pick one in the Define Starting Molecules stage",
        "60.0% (3/5)",
        "100.0% (3/3)",
        "0.812",
        "0.667 (2 scaffolds)",
        "66.7% (2/3)",
        '"CCO", "CCN"',
        '"CCO", "CCN", "CC(=O)O", "c1ccccc1C", "CC(C)Cc1ccc(O)cc1"',
        "inline (5 SMILES)",
        "20 sampled SMILES off smiles-prior (sync lane)",
        "chemistry.descriptors",
        "job-r552-desc",
        "COMPLETED",
        "the MOSES property shifts as generated-versus-reference mean bars",
        "metrics reference source",
        'getSettingsStore().update({ language: "fa" })',
        "renderAtStage",
        "gotoStage",
        "armWorkingSet",
        "chemistryMocks.descriptors",
        "generativeMocks.metrics",
        "plotly-stub",
        "descriptor.progress",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
