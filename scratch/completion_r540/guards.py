# ---------------------------------------------------------------------------
# part27 Phase 6 (r540 — the Datasets Descriptor / Fingerprint
# Generation stage lane, the thirty-rounds firing continuing) — the
# stage's own chrome rides the live locale through the
# ``datasetsDescriptorGeneration`` branch, AND the delegated
# DescriptorCatalogPanel binds the same branch itself (the
# DistributionsLane precedent): the page carries the SMILES source
# toggle with its two options, the column pull pair, the direct-input
# label with its cap note and the parsed-count line's over/within-cap
# suffixes, the arming empty state, the Descriptors and Fingerprints
# card titles with their scientific explanations, the descriptor-set
# label with its preview template, the compute pairs with their busy
# label, and the catalog-applied status with its clear action; the
# panel carries its aria label, the search chrome, the family/kind
# filter labels with all seven option labels, the status line's
# busy/total/selected phrases, the sr-only caption and select header,
# the four table headers, the row-select template, the
# undocumented-unit fallback, the item-20 estimate template, the
# honest rdkit-only note, and the Apply pair — while every VALUE stays
# machine (the catalog entry ids/labels/units/costs, the pulled
# column's own summary, the descriptor-set and fp-kind option tokens,
# the request payloads' engine vocabulary, the computed-frame export
# chrome which keeps its own lane to come). (Staged for the
# tests/test_frontend_i18n.py merge — the constants
# _read/_ts_branch/SRC/I18N/FRONTEND/DATASETS_PAGE are the main
# file's own, defined near the top; DESCRIPTOR_CATALOG_PANEL is this
# lane's own delegated-panel constant.)
# ---------------------------------------------------------------------------

DESCRIPTOR_CATALOG_PANEL = SRC / "features" / "datasets" / "DescriptorCatalogPanel.tsx"


def test_the_datasets_descriptor_generation_lane_consumes_the_dictionary() -> None:
    """The Datasets page renders its Descriptor / Fingerprint Generation
    stage — the SMILES source toggle, the column pull pair, the
    direct-input lane with its cap note and parsed-count verdicts, the
    arming empty state, the two compute cards, the catalog-applied
    status — through the ``datasetsDescriptorGeneration`` branch, and
    the delegated DescriptorCatalogPanel binds the SAME branch itself,
    while every machine VALUE (the descriptor-set and fp-kind option
    tokens, the pulled column's own summary, the catalog entry
    ids/units/costs, the filter VALUE keys the backend reads, the
    rdkit-only Apply gate, the request payloads' engine vocabulary)
    stays machine — a re-frozen English literal in the stage's region
    or the panel is a red test."""
    src = _read(DATASETS_PAGE)
    panel = _read(DESCRIPTOR_CATALOG_PANEL)

    assert "useTranslation" in src, "the page left the binding"
    assert "t.datasetsDescriptorGeneration" in src
    assert "descriptorStrings" in src
    # the delegated panel binds the stage's own branch itself (the
    # DistributionsLane precedent — not a props-drilled chrome)
    assert "useTranslation" in panel, "the panel left the binding"
    assert "t.datasetsDescriptorGeneration" in panel
    assert "catalogStrings" in panel

    # the stage's own region slice — the refusals scope to it alone
    # (a neighboring stage's region may legitimately carry its own
    # literals; this lane's region spans the source toggle through the
    # register-lane reports, ending where the split stage begins)
    start = src.index('{stage === "descriptor-generation"')
    end = src.index('{stage === "split-leakage-audit"')
    region = src[start:end]

    # the re-frozen-literal refusals (the pre-flight literals that
    # moved — scoped to the stage's region for the page)
    assert '"SMILES source"' not in region, "the source label re-froze"
    assert '"Dataset column"' not in region, "the column option re-froze"
    assert '"Direct SMILES input"' not in region, "the direct option re-froze"
    assert '"SMILES column"' not in region, "the column label re-froze"
    assert '"Pull the column"' not in region, "the pull button re-froze"
    assert '"Pulling…"' not in region, "the pull busy label re-froze"
    assert "Pull a SMILES column to arm the chemistry engines." not in region, (
        "the arming empty state re-froze"
    )
    assert "chemistry engines accept 1 to 500" not in region, (
        "the direct-input cap note re-froze"
    )
    assert "SMILES parsed (empty lines ignored)" not in region, (
        "the parsed-count template re-froze"
    )
    assert "over the engines' {0}-line cap" not in region, (
        "the over-cap suffix re-froze"
    )
    assert "within the engines' 1-500 cap" not in region, (
        "the within-cap suffix re-froze"
    )
    assert '"Descriptors"' not in region, "the descriptors title re-froze"
    assert "One numeric feature vector per molecule" not in region, (
        "the descriptors note re-froze"
    )
    assert "Morgan circular-count descriptors" not in region, (
        "the descriptors note's engine list re-froze"
    )
    assert '"Fingerprints"' not in region, "the fingerprints title re-froze"
    assert "Fixed-length bit vectors encoding" not in region, (
        "the fingerprints note re-froze"
    )
    assert '"Compute descriptors"' not in region, "the compute button re-froze"
    assert '"Submitting…"' not in region, "the compute busy label re-froze"
    assert '"Generate fingerprints"' not in region, (
        "the fingerprints button re-froze"
    )
    assert "Descriptor set: {0}" not in region, "the set preview re-froze"
    assert "catalog column(s) applied to the next RDKit descriptors run" not in region, (
        "the catalog-applied status re-froze"
    )
    assert ">clear</button>" not in region, "the clear action re-froze"

    # the panel's own re-frozen-literal refusals (the panel is this
    # lane's own single-purpose component — the whole file is its
    # region)
    assert '"Descriptor catalog"' not in panel, "the panel aria re-froze"
    assert '"Search descriptors"' not in panel, "the search label re-froze"
    assert '"e.g. molecular weight"' not in panel, "the placeholder re-froze"
    assert '"All families"' not in panel, "the family all-option re-froze"
    assert '"RDKit 2D descriptors"' not in panel, "the rdkit family option re-froze"
    assert '"Mordred suite"' not in panel, "the mordred family option re-froze"
    assert '"Descriptors + fingerprints"' not in panel, "the both kind re-froze"
    assert '"Descriptors only"' not in panel, "the descriptor kind re-froze"
    assert '"Fingerprints only"' not in panel, "the fingerprint kind re-froze"
    assert '"Searching…"' not in panel, "the searching label re-froze"
    assert "{0} catalog entries" not in panel, "the total template re-froze"
    assert " — {0} selected" not in panel, "the selected suffix re-froze"
    assert "Descriptor catalog entries with unit, cost" not in panel, (
        "the sr-only caption re-froze"
    )
    assert '"Select"' not in panel, "the select header re-froze"
    assert '"undocumented"' not in panel, "the undocumented-unit fallback re-froze"
    assert "Estimate for {0} rows: {1} columns, {2}." not in panel, (
        "the estimate template re-froze"
    )
    assert "Exact-column compute accepts RDKit 2D descriptor ids only" not in panel, (
        "the rdkit-only note re-froze"
    )
    assert '"Apply selected columns"' not in panel, "the idle apply re-froze"
    assert '"Select {0}"' not in panel, "the row-select template re-froze"
    assert '"Apply {0} selected columns"' not in panel, (
        "the counted apply re-froze"
    )

    # the lookup render sites — one per key of the branch, the page's
    # twenty-three
    for pin in (
        "descriptorStrings.smilesSourceLabel",
        "descriptorStrings.sourceOptionColumn",
        "descriptorStrings.sourceOptionDirect",
        "descriptorStrings.smilesColumnLabel",
        "descriptorStrings.pullButton",
        "descriptorStrings.pullingLabel",
        "descriptorStrings.directInputLabel",
        "descriptorStrings.directNote",
        "descriptorStrings.directCountTemplate",
        "descriptorStrings.overCapSuffixTemplate",
        "descriptorStrings.withinCapSuffix",
        "descriptorStrings.needSmiles",
        "descriptorStrings.descriptorsTitle",
        "descriptorStrings.descriptorsNote",
        "descriptorStrings.descriptorSetLabel",
        "descriptorStrings.computeDescriptorsButton",
        "descriptorStrings.submittingLabel",
        "descriptorStrings.descriptorSetPreviewTemplate",
        "descriptorStrings.catalogAppliedTemplate",
        "descriptorStrings.clearButton",
        "descriptorStrings.fingerprintsTitle",
        "descriptorStrings.fingerprintsNote",
        "descriptorStrings.generateFingerprintsButton",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"

    # the lookup render sites — the delegated panel's twenty-seven (the
    # same branch's other half)
    for pin in (
        "catalogStrings.panelAria",
        "catalogStrings.searchLabel",
        "catalogStrings.searchPlaceholder",
        "catalogStrings.familyLabel",
        "catalogStrings.familyAllOption",
        "catalogStrings.familyRdkit2dOption",
        "catalogStrings.familyFingerprintOption",
        "catalogStrings.familyMordredOption",
        "catalogStrings.kindLabel",
        "catalogStrings.kindBothOption",
        "catalogStrings.kindDescriptorOption",
        "catalogStrings.kindFingerprintOption",
        "catalogStrings.searchingLabel",
        "catalogStrings.totalEntriesTemplate",
        "catalogStrings.selectedSuffixTemplate",
        "catalogStrings.captionSrOnly",
        "catalogStrings.selectHeaderSrOnly",
        "catalogStrings.headerDescriptor",
        "catalogStrings.headerFamily",
        "catalogStrings.headerUnit",
        "catalogStrings.headerCost",
        "catalogStrings.selectRowTemplate",
        "catalogStrings.undocumentedUnit",
        "catalogStrings.estimateTemplate",
        "catalogStrings.exactColumnNote",
        "catalogStrings.applyIdleButton",
        "catalogStrings.applyCountTemplate",
    ):
        assert pin in panel, f"the panel lookup left the delegated lane: {pin}"

    # the machine VALUE stays machine: the descriptor-set select's own
    # option tokens render verbatim (never localized)
    for option in (
        '<option value="morgan">Morgan (RDKit)</option>',
        '<option value="rdkit_all">RDKit descriptors (all)</option>',
        '<option value="mordred">Mordred</option>',
        '<option value="morgan">Morgan</option>',
        '<option value="rdkit">RDKit topological</option>',
        '<option value="atom_pair">Atom pair</option>',
        '<option value="avalon">Avalon</option>',
    ):
        assert option in region, f"the machine option left the stage: {option}"

    # the compute requests carry the engine's own vocabulary: the
    # descriptor set, the catalog-applied exact columns (the rdkit_all
    # fold), the job mode, and the fingerprints' own knobs — the
    # handlers live above the JSX region, so these pins ride the whole
    # page (the request vocabulary is page-unique)
    assert "chemistryApi.descriptors(lines, {" in src, (
        "the descriptors request left the stage"
    )
    assert '{ columns: catalogColumns }' in src, (
        "the catalog-columns fold left the descriptors request"
    )
    assert 'descriptorSet === "rdkit_all" && catalogColumns' in src, (
        "the exact-columns gate left the request fold"
    )
    assert 'mode: "job"' in src, "the job mode left the compute requests"
    assert "chemistryApi.fingerprints(lines, {" in src, (
        "the fingerprints request left the stage"
    )
    for knob in (
        "kind: fpKind",
        "radius,",
        "nBits,",
        "asCounts,",
        'includeChirality: fpKind === "morgan" ? includeChirality : false',
    ):
        assert knob in src, f"the fingerprint knob left the request: {knob}"

    # the source resolver and the cards' arming gate stay the engine's
    # own (the pulled column or the direct lines — both capped 1-500)
    assert 'smilesSource === "direct" || smiles.length > 0' in region, (
        "the cards' arming gate left the stage"
    )
    assert 'smilesSource === "column" ? smiles.length : directCount' in region, (
        "the panel's nRows bridge left the mount"
    )
    assert "<DescriptorCatalogPanel" in region, (
        " the delegated panel unmounted from the stage"
    )
    assert "CHEMISTRY_MAX_SMILES" in region, (
        "the engines' own cap left the stage"
    )
    assert (
        'fmt(descriptorStrings.overCapSuffixTemplate, String(CHEMISTRY_MAX_SMILES))'
        in region
    ), "the over-cap suffix lost the machine cap fill"

    # the pulled column's own summary, the truncation verdict, and the
    # job card's result label stay machine verbatim
    assert "{column.returned}/{column.n_rows} values ({column.dtype})" in region, (
        "the pulled-column summary left the stage"
    )
    assert "truncated at the chemistry engine's own 500-smiles cap" in region, (
        "the truncation verdict left the stage"
    )
    assert 'resultLabel="the featurization payload"' in region, (
        "the job card's machine result label left the stage"
    )
    # the computed-frame export and the register lane keep their own
    # machine chrome (their own lanes to come — pinned here as the
    # boundary, never as this lane's chrome)
    assert "Export the computed frame" in region, (
        "the export lane's machine title left the stage"
    )
    assert "Register as derived dataset" in region, (
        "the register lane's machine title left the stage"
    )

    # the panel's machine VALUEs: the filter VALUE keys the backend
    # reads, the rdkit-only Apply gate, the search/estimate request
    # vocabulary, and the byte formats
    for value_key in (
        'value: ""',
        'value: "rdkit_2d"',
        'value: "fingerprint"',
        'value: "mordred"',
        'value: "descriptor"',
    ):
        assert value_key in panel, f"the filter VALUE key left the panel: {value_key}"
    assert 'id.startsWith("rdkit.")' in panel, "the rdkit-only gate left the panel"
    assert (
        ".search({ family: family || undefined, kind: kind || undefined, q: query || undefined })"
        in panel
    ), "the search request vocabulary left the panel"
    assert ".estimate(selected, Math.max(1, nRows))" in panel, (
        "the estimate request vocabulary left the panel"
    )
    assert "formatBytes(estimate.estimated_bytes)" in panel, (
        "the machine byte format left the estimate line"
    )
    assert "MiB" in panel and "KiB" in panel, "the byte units left the panel"
    assert "data-testid=\"descriptor-catalog-panel\"" in panel, (
        "the panel's own test id left the component"
    )
    # the machine catalog entries render through the entry's own fields
    # (the label rides the row-select template's fill — pinned above)
    for entry_field in (
        "{entry.id}",
        "{entry.description}",
        "{entry.family}",
        "{entry.unit ?? catalogStrings.undocumentedUnit}",
        "{entry.cost}",
    ):
        assert entry_field in panel, f"the entry field left the table: {entry_field}"


def test_the_datasets_descriptor_generation_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``datasetsDescriptorGeneration`` branch
    with the identical flat key inventory (fifty keys — forty-nine
    letter-keyed entries through the flat parser plus the one
    digit-keyed family option pinned raw); the English values are the
    stage's and the panel's pre-flight literals verbatim (the frozen
    anchors); the Persian is a real translation with the machine tokens
    — SMILES, RDKit, Mordred, Morgan, the 1-500 cap — kept Latin inside
    the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "datasetsDescriptorGeneration")
    fa_branch = _ts_branch(I18N / "fa.ts", "datasetsDescriptorGeneration")

    # the flat parser's letter-only key pattern drops the one
    # digit-keyed family option (familyRdkit2dOption) — 49
    # letter-keyed entries stand, identical in both locales
    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 49

    # the digit-keyed family option the flat parser drops: the EN raw
    # line pinned verbatim; the FA line pinned with its RDKit token
    # kept Latin inside the Persian prose (the entry's own Persian
    # proof — the Arabic script rides the pinned line itself)
    assert '    familyRdkit2dOption: "RDKit 2D descriptors",' in _read(
        I18N / "en.ts"
    )
    assert '    familyRdkit2dOption: "توصیف\u200cگرهایِ دوبُعدیِ RDKit",' in _read(
        I18N / "fa.ts"
    )

    # the English frozen anchors (the pre-flight literals verbatim)
    assert en_branch["smilesSourceLabel"] == "SMILES source"
    assert en_branch["computeDescriptorsButton"] == "Compute descriptors"
    assert en_branch["submittingLabel"] == "Submitting…"
    assert en_branch["needSmiles"] == (
        "Pull a SMILES column to arm the chemistry engines."
    )
    assert en_branch["catalogAppliedTemplate"] == (
        "{0} catalog column(s) applied to the next RDKit descriptors run"
    )
    assert en_branch["estimateTemplate"] == "Estimate for {0} rows: {1} columns, {2}."

    # the Latin machine tokens stay Latin inside the Persian prose
    assert "SMILES" in fa_branch["smilesSourceLabel"], (
        "the SMILES token left the Persian source label"
    )
    assert "SMILES" in fa_branch["directNote"], (
        "the SMILES token left the Persian cap note"
    )
    assert "Mordred" in fa_branch["familyMordredOption"], (
        "the Mordred token left the Persian family option"
    )
    assert "Morgan" in fa_branch["descriptorsNote"], (
        "the Morgan token left the Persian descriptors note"
    )
    assert "RDKit" in fa_branch["catalogAppliedTemplate"], (
        "the RDKit token left the Persian applied status"
    )
    assert "RDKit" in fa_branch["exactColumnNote"], (
        "the RDKit token left the Persian rdkit-only note"
    )
    assert "1-500" in fa_branch["withinCapSuffix"], (
        "the machine cap left the Persian within-cap suffix"
    )

    # one Persian anchor pinned literally (the compute busy label)
    assert fa_branch["submittingLabel"] == "در حالِ ارسال…"

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_datasets_descriptor_generation_ride_is_pinned() -> None:
    """The Descriptor / Fingerprint Generation stage lane's vitest twin
    carries the frozen-anchor, disarmed-idle, direct-input, delegated-
    panel, estimate/Apply, request-payload, busy-label, over-cap,
    error-path, runtime-switch, Persian-from-start, and data-guard
    assertions so the ride cannot silently regress to page-local or
    panel-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "datasets"
        / "__tests__"
        / "DatasetsDescriptorGeneration.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on a
    # missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # delegated panel's chrome, the machine catalog values, the request
    # payloads, the runtime switch, the Persian drive, the data guards)
    for pin in (
        "en.datasetsDescriptorGeneration.smilesSourceLabel",
        "en.datasetsDescriptorGeneration.needSmiles",
        "en.datasetsDescriptorGeneration.computeDescriptorsButton",
        "en.datasetsDescriptorGeneration.submittingLabel",
        "en.datasetsDescriptorGeneration.pullingLabel",
        "en.datasetsDescriptorGeneration.panelAria",
        "en.datasetsDescriptorGeneration.selectRowTemplate",
        "en.datasetsDescriptorGeneration.applyCountTemplate",
        "fa.datasetsDescriptorGeneration.needSmiles",
        "fa.datasetsDescriptorGeneration.descriptorsTitle",
        "fa.datasetsDescriptorGeneration.totalEntriesTemplate",
        "Object.keys(fa.datasetsDescriptorGeneration)",
        "rdkit.MolWt",
        "g/mol",
        "Morgan (RDKit)",
        "3/128 values (object)",
        '["CCO", "CCC", "c1ccccc1"]',
        'descriptorSet: "rdkit_all"',
        "columns: [",
        '["rdkit.MolWt"], 2',
        "descriptors failed: engine offline",
        'getSettingsStore().update({ language: "fa" })',
        'fa.stageVocabulary.datasets["descriptor-generation"].label',
        "CHEMISTRY_MAX_SMILES",
        "1-500",
        "در حالِ ارسال…",
        "renderAtStage",
        "gotoStage",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
