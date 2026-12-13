# ---------------------------------------------------------------------------
# (Staged for the tests/test_frontend_i18n.py merge — part27 Phase 6,
# r533 — the thirty-rounds firing continuing) the ML page's Cleaning/
# Sampling annex lane (the part25 Phase-14 cards over the REAL backend:
# the auditable cleaning workbench with the op-chain builder and the
# survey sampling designer with its nine designs) rides the live locale
# through the ``mlCleaningSampling`` branch (the FeatureChips
# precedent: the component itself binds the dictionary, so the MLPage
# mount at the ``cleaning-sampling`` stage needs no change). The helpers
# _read/_ts_branch/SRC/I18N/FRONTEND (and ML_PAGE) are the main file's
# own, defined earlier in the file; the lane constant below is new.
# ---------------------------------------------------------------------------

CLEANING_SAMPLING_LANE = SRC / "features" / "ml" / "CleaningSamplingLane.tsx"


def test_the_ml_cleaning_sampling_lane_consumes_the_dictionary() -> None:
    """The ML page's Cleaning/Sampling lane — the auditable cleaning
    workbench and the survey sampling designer — rides the live
    dictionary through the component's OWN ``mlCleaningSampling``
    binding (the FeatureChips precedent): the card titles, the catalog
    lines' chrome, the chain label with its malformed-JSON error, the
    three run buttons with their busy labels, the audit lines' chrome
    templates, the derived-registry lines, the design select's display
    names, the n/seed labels, and the draw lines' templates localize
    while the op/design ids, the request vocabulary, the backend's own
    prose, the per-row reasons, and every measured VALUE stay machine —
    a re-frozen English literal in the component is a red test."""
    src = _read(CLEANING_SAMPLING_LANE)
    page = _read(ML_PAGE)

    assert "useTranslation" in src, "the component left the binding"
    assert "t.mlCleaningSampling" in src
    assert "cleaningSamplingStrings" in src
    # the re-frozen-literal refusals (the pre-flight literals that moved)
    assert "Data cleaning (auditable, dry-run first)" not in src, (
        "the cleaning title re-froze"
    )
    assert "learn from data (fit on the training table" not in src, (
        "the cleaning catalog line re-froze"
    )
    assert '"loading the catalog…"' not in src, "the busy catalog line re-froze"
    assert "catalog failed:" not in src, "the catalog-failure lead re-froze"
    assert "Operation chain (kind + params" not in src, (
        "the chain label re-froze"
    )
    assert "malformed — not applied" not in src, (
        "the malformed-JSON error re-froze"
    )
    assert '"Preview (dry run)"' not in src, "the preview button re-froze"
    assert '"previewing…"' not in src, "the preview busy label re-froze"
    assert '"Apply + register derived"' not in src, "the apply button re-froze"
    assert '"Undo last step"' not in src, "the undo button re-froze"
    assert '"dry run"' not in src, "the run-summary word re-froze"
    assert "fit scope:" not in src, "the fit-scope lead re-froze"
    assert "rows out" not in src, "the rows-out suffix re-froze"
    assert "learned from the fit table" not in src, (
        "the learned suffix re-froze"
    )
    assert "row {row}" not in src, "the per-row reason re-froze"
    assert "frozen: {JSON.stringify" not in src, (
        "the frozen-params line re-froze"
    )
    assert "registered derived dataset" not in src, (
        "the registration lead re-froze"
    )
    assert "Derived-dataset registry" not in src, (
        "the derived-registry title re-froze"
    )
    assert "Sampling designs (probability vs non-probability)" not in src, (
        "the sampling title re-froze"
    )
    assert "probability designs" not in src, (
        "the sampling catalog line re-froze"
    )
    assert '"loading the designs…"' not in src, "the busy designs line re-froze"
    assert "Simple random" not in src, "the design label re-froze"
    assert "every k-th" not in src, "the systematic label re-froze"
    assert '"Quota (non-probability)"' not in src, "the quota label re-froze"
    assert "n (target size)" not in src, "the n label re-froze"
    assert "Seed {isProbability" not in src, "the seed label re-froze"
    assert '"(required, reproducible)"' not in src, (
        "the seed suffix re-froze"
    )
    assert '"Draw sample"' not in src, "the draw button re-froze"
    assert "rows drawn" not in src, "the drawn line re-froze"
    assert '"probability design"' not in src, (
        "the probability-design word re-froze"
    )
    assert "inclusion probabilities:" not in src, (
        "the inclusion lead re-froze"
    )
    assert '"weights:"' not in src, "the weights lead re-froze"
    # the lookup render sites (the titles, the labels, the templates)
    for pin in (
        "cleaningSamplingStrings.cleaningTitle",
        "cleaningSamplingStrings.cleaningCatalogTemplate",
        "cleaningSamplingStrings.loadingCatalog",
        "cleaningSamplingStrings.catalogFailedTemplate",
        "cleaningSamplingStrings.chainLabel",
        "cleaningSamplingStrings.chainMalformed",
        "cleaningSamplingStrings.previewButton",
        "cleaningSamplingStrings.previewingLabel",
        "cleaningSamplingStrings.applyButton",
        "cleaningSamplingStrings.applyingLabel",
        "cleaningSamplingStrings.undoButton",
        "cleaningSamplingStrings.undoingLabel",
        "cleaningSamplingStrings.dryRunWord",
        "cleaningSamplingStrings.appliedWord",
        "cleaningSamplingStrings.fitScopeLead",
        "cleaningSamplingStrings.changedWord",
        "cleaningSamplingStrings.droppedWord",
        "cleaningSamplingStrings.rowsOutSuffixTemplate",
        "cleaningSamplingStrings.learnedSuffix",
        "cleaningSamplingStrings.rowReasonTemplate",
        "cleaningSamplingStrings.frozenParamsTemplate",
        "cleaningSamplingStrings.registeredDerivedLead",
        "cleaningSamplingStrings.registeredTailTemplate",
        "cleaningSamplingStrings.derivedRegistryTitleTemplate",
        "cleaningSamplingStrings.derivedRecordTemplate",
        "cleaningSamplingStrings.samplingTitle",
        "cleaningSamplingStrings.samplingCatalogTemplate",
        "cleaningSamplingStrings.loadingDesigns",
        "cleaningSamplingStrings.designLabel",
        "cleaningSamplingStrings.designSimpleRandom",
        "cleaningSamplingStrings.designSystematic",
        "cleaningSamplingStrings.designStratified",
        "cleaningSamplingStrings.designCluster",
        "cleaningSamplingStrings.designMultistage",
        "cleaningSamplingStrings.designConvenience",
        "cleaningSamplingStrings.designSnowball",
        "cleaningSamplingStrings.designQuota",
        "cleaningSamplingStrings.designPurposive",
        "cleaningSamplingStrings.nLabel",
        "cleaningSamplingStrings.seedLabel",
        "cleaningSamplingStrings.seedRequiredSuffix",
        "cleaningSamplingStrings.seedUnusedSuffix",
        "cleaningSamplingStrings.drawButton",
        "cleaningSamplingStrings.drawingLabel",
        "cleaningSamplingStrings.drawnLineTemplate",
        "cleaningSamplingStrings.probabilityDesignWord",
        "cleaningSamplingStrings.nonProbabilityDesignWord",
        "cleaningSamplingStrings.inclusionLead",
        "cleaningSamplingStrings.weightsLead",
    ):
        assert pin in src, f"the lane lookup left the component: {pin}"
    # the ML page still mounts the lane at its own stage (the component
    # itself owns the dictionary ride — the page needs no wiring)
    assert "<CleaningSamplingLane />" in page
    assert 'stage === "cleaning-sampling"' in page
    # the machine rows stay machine — the request vocabulary, the
    # backend's own prose fields, the demo fixture names, and the
    # section's aria-label never localize
    assert 'aria-label="Data cleaning and sampling (part25 Phase 14)"' in src
    assert 'stratum: "assay"' in src
    assert '"lane-demo-source"' in src
    assert "{catalog?.fitFrameRule}" in src
    assert "{catalog.splitsNote}" in src
    assert "{draw.statement}" in src
    assert "report.notes.map" in src
    assert "report.reasons" in src
    assert "designLabels[name] ?? name" in src
    assert 'Object.keys(designLabels)' in src
    # the machine slots ride fmtN (the VALUES stay machine)
    assert "fmtN(cleaningSamplingStrings.cleaningCatalogTemplate" in src
    assert "fmtN(cleaningSamplingStrings.catalogFailedTemplate" in src
    assert "fmtN(cleaningSamplingStrings.rowsOutSuffixTemplate" in src
    assert "fmtN(cleaningSamplingStrings.rowReasonTemplate" in src
    assert "fmtN(cleaningSamplingStrings.frozenParamsTemplate" in src
    assert "fmtN(cleaningSamplingStrings.registeredTailTemplate" in src
    assert "fmtN(cleaningSamplingStrings.derivedRegistryTitleTemplate" in src
    assert "fmtN(cleaningSamplingStrings.derivedRecordTemplate" in src
    assert "fmtN(cleaningSamplingStrings.samplingCatalogTemplate" in src
    assert "fmtN(cleaningSamplingStrings.drawnLineTemplate" in src


def test_the_ml_cleaning_sampling_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mlCleaningSampling`` branch with the
    identical flat key inventory; the English values are the pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine tokens (kind + params, n, N, k, JSON)
    kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "mlCleaningSampling")
    fa_branch = _ts_branch(I18N / "fa.ts", "mlCleaningSampling")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 49

    # the English frozen anchors (the pre-flight literals verbatim)
    assert en_branch["cleaningTitle"] == (
        "Data cleaning (auditable, dry-run first)"
    )
    assert en_branch["cleaningCatalogTemplate"] == (
        "{0} operation kinds · {1} learn from data (fit on the training "
        "table, frozen everywhere else)"
    )
    assert en_branch["chainLabel"] == (
        "Operation chain (kind + params, applied top to bottom)"
    )
    assert en_branch["chainMalformed"] == (
        "the chain JSON is malformed — not applied"
    )
    assert en_branch["rowReasonTemplate"] == "row {0}: {1}"
    assert en_branch["derivedRecordTemplate"] == (
        "{0} — {1} · {2} rows · from {3}"
    )
    assert en_branch["samplingTitle"] == (
        "Sampling designs (probability vs non-probability)"
    )
    assert en_branch["designSimpleRandom"] == "Simple random (n of N)"
    assert en_branch["designSystematic"] == "Systematic (every k-th)"
    assert en_branch["drawnLineTemplate"] == "{0} of {1} rows drawn"
    assert en_branch["registeredTailTemplate"] == "({0}, {1} rows)"

    # the machine tokens stay Latin inside the Persian prose
    assert "kind + params" in fa_branch["chainLabel"]
    assert "JSON" in fa_branch["chainMalformed"]
    assert "n (" in fa_branch["nLabel"]
    assert "n از N" in fa_branch["designSimpleRandom"]
    assert "k" in fa_branch["designSystematic"]
    assert "{0}" in fa_branch["catalogFailedTemplate"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_ml_cleaning_sampling_ride_is_pinned() -> None:
    """The Cleaning/Sampling lane's vitest twin carries the
    frozen-anchor, runtime-switch, preview-drive, busy-label,
    catalog-failure, apply-drive, Persian-from-start, non-probability
    honesty, and data-guard assertions so the ride cannot silently
    regress to component-local literals."""
    twin = _read(
        FRONTEND / "src" / "features" / "ml" / "__tests__"
        / "MLCleaningSampling.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the machine
    # rows, the runtime switch, the drives, the data guards)
    for pin in (
        "en.mlCleaningSampling.cleaningTitle",
        "en.mlCleaningSampling.chainLabel",
        "en.mlCleaningSampling.derivedRecordTemplate",
        "fa.mlCleaningSampling.cleaningTitle",
        "fa.mlCleaningSampling.samplingTitle",
        "fa.mlCleaningSampling.drawButton",
        "Object.keys(fa.mlCleaningSampling)",
        "5 operation kinds · 4 learn from data",
        "missing: filled logp with median 2.5",
        'frozen: \\{"logp":2\\.5\\}',
        "row 1: missing: filled logp with median 2\\.5",
        "A non-probability sample: it is not representative",
        "simple_random",
        "stratified",
        "convenience",
        "lane-demo-source",
        "learning operations fit on the training fold",
        'منجمد: \\{"logp":2\\.5\\}',
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
