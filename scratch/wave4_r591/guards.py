# ---------------------------------------------------------------------------
# part27 Phase 6 (r591 — the thirty-rounds firing's closing lane, the
# r562-r591 firing's final round, agent E) — the staged drift guards
# for the three sub-lanes:
#
#   A — the Visualization page's plot-families card (the NEW
#       ``vizChoose`` branch: the card's title/description, the
#       family table's three headers, the palette/export-formats/
#       report-themes three-slot template, the loading state, the
#       four family-selection buttons, and the four families' §6.4
#       one-liners — the module-frozen FAMILY_NOTES const flattened
#       into the branch, the statKindNotes precedent);
#   B — the PK/PD label residuals (the ``pkpdConfigure`` appends: the
#       steady-state card's dosing-interval pair — the tau
#       parameter's own vocabulary — plus the CLint/CL/V param+unit
#       labels, each a genuinely-Latin canonical value, Latin in BOTH
#       locales the way the r556 jobOptionLabel class pinned);
#   C — the Datasets label residuals (the
#       ``datasetsDescriptorGeneration`` appends: the fingerprint
#       card's Morgan radius and Fingerprint bits pairs, label +
#       schema-anchored §6.4 explanation — the
#       hillLabel/hillExplanation house pattern).
#
# PURE appendable form: no imports, no module-level names — every path
# is built inline from the main file's own SRC/I18N/FRONTEND
# constants, and every guard consumes the main file's _read/_ts_branch
# helpers. These functions append to tests/test_frontend_i18n.py after
# the main session splices the staged en/fa keys; they are red until
# that splice lands (the keys and the rides are staged together).
# ---------------------------------------------------------------------------


def test_the_viz_plot_families_lane_consumes_the_dictionary() -> None:
    """The Visualization page renders its Choose Visualization stage —
    the plot-families card's title and inventory description, the
    family table's three headers, the palette/export-formats/
    report-themes note, the honest loading state, the four
    family-selection buttons, and the four families' §6.4 one-liners —
    through the ``vizChoose`` branch, while every machine VALUE (the
    catalog's own rows, the kinds/formats joins, the backend module
    paths, the palette/format/theme vocabularies the backend answers,
    the family keys) stays machine — a re-frozen English literal in
    the stage's region is a red test."""
    src = _read(SRC / "features" / "visualization" / "VisualizationPage.tsx")

    assert "useTranslation" in src, "the page left the binding"
    assert "t.vizChoose" in src, "the choose-stage branch left the page"
    assert "chooseStrings" in src, "the stage's strings var left the page"

    # the four families' notes ride the branch through the flattened
    # Record (the statKindNotes precedent) — the module-level frozen
    # const is gone, declaration AND render site
    assert "const familyNotes: Record<FamilyKey, string> = {" in src
    assert "const FAMILY_NOTES" not in src, "the frozen notes const re-froze"
    assert "{FAMILY_NOTES[family]}" not in src, "the frozen notes lookup re-froze"

    # the stage's own region slice — the refusals scope to it alone
    # (the neighboring stages' chrome rides their own sibling lanes)
    start = src.index('{stage === "choose-visualization"')
    end = src.index('{stage === "variables"')
    region = src[start:end]

    # the lookup render sites — one per key of the branch
    for pin in (
        "chooseStrings.title",
        "chooseStrings.description",
        "chooseStrings.headerFamily",
        "chooseStrings.headerKindsFormats",
        "chooseStrings.headerBackend",
        "fmtN(chooseStrings.catalogNoteTemplate, [",
        "chooseStrings.loadingLabel",
        "chooseStrings.familyStatOption",
        "chooseStrings.familyInteractiveOption",
        "chooseStrings.familyTableOption",
        "chooseStrings.familyReportOption",
        "familyNotes[family]",
    ):
        assert pin in region, f"the lookup left the lane: {pin}"

    # the re-frozen-literal refusals (the pre-flight literals that
    # moved into the dictionary)
    for refusal in (
        '"The plot families"',
        "The backend's own inventory, each row naming the module",
        ">family</th>",
        ">kinds / formats</th>",
        ">backend</th>",
        "loading the catalog…",
        "Statplots (box / histogram / ecdf / regression / clustermap / pairgrid)",
        "Interactive figure (traces / express → offline HTML)",
        '"Table export"',
        '"HTML report (managed job)"',
        "Descriptive-statistics figures (the matplotlib statplots engine)",
        "A self-contained offline HTML figure (Plotly)",
        "Writes the pasted x/y series as a real table artifact",
        "Assembles the session's metrics, tables and the stat figure",
        "palette: {catalog.palette.join",
    ):
        assert refusal not in region, f"the literal re-froze: {refusal}"

    # the machine VALUES stay machine: the catalog's own rows, the
    # kinds/formats join, and the three vocabularies the backend answers
    for machine_pin in (
        "{row.family}",
        "{row.backend}",
        '{(row.kinds.length > 0 ? row.kinds : row.formats).join(", ")}',
        'catalog.palette.join(", ")',
        'catalog.export_formats.join(", ")',
        'catalog.report_themes.join(", ")',
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"


def test_the_viz_plot_families_branch_is_bilingual() -> None:
    """Both dictionaries carry the NEW ``vizChoose`` branch with the
    identical flat 15-key inventory; the English values are the
    stage's pre-flight literals verbatim (the JSX entities and
    multi-line prose normalized to the rendered characters); the
    Persian is a real translation with the machine tokens — part23,
    chem-figures, pharma-figures, md-series, Datasets, PK/PD, MD, the
    chart kind vocabulary, traces/express, HTML, Plotly, matplotlib,
    the CSV / TSV / XLSX / Markdown / JSON / HTML export formats, stat
    — kept Latin inside the Persian prose, and the catalog-note
    template's three placeholders surviving both locales."""
    en_branch = _ts_branch(I18N / "en.ts", "vizChoose")
    fa_branch = _ts_branch(I18N / "fa.ts", "vizChoose")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 15

    # the frozen English anchors (the pre-flight literals verbatim)
    assert en_branch["title"] == "The plot families"
    assert en_branch["description"] == (
        "The backend's own inventory, each row naming the module it "
        "wraps — never a client-side guess. The selection below offers "
        "this workspace's general-purpose families only (part23 phase "
        "5.1); the workflow-specific rows — chem-figures, "
        "pharma-figures, md-series — render in the workspaces that "
        "own them (Datasets, PK/PD, MD)."
    )
    assert en_branch["headerFamily"] == "family"
    assert en_branch["headerKindsFormats"] == "kinds / formats"
    assert en_branch["headerBackend"] == "backend"
    assert en_branch["catalogNoteTemplate"] == (
        "palette: {0} · export formats: {1} · report themes: {2}"
    )
    assert en_branch["loadingLabel"] == "loading the catalog…"
    assert en_branch["familyStatOption"] == (
        "Statplots (box / histogram / ecdf / regression / clustermap / pairgrid)"
    )
    assert en_branch["familyInteractiveOption"] == (
        "Interactive figure (traces / express → offline HTML)"
    )
    assert en_branch["familyTableOption"] == "Table export"
    assert en_branch["familyReportOption"] == "HTML report (managed job)"
    assert en_branch["familyNoteStat"] == (
        "Descriptive-statistics figures (the matplotlib statplots "
        "engine) over pasted values, a pasted matrix or a registered "
        "dataset column; the computed stats dict echoes beside the "
        "figure."
    )
    assert en_branch["familyNoteInteractive"] == (
        "A self-contained offline HTML figure (Plotly) built from "
        "pasted traces or a registered dataset — hover, zoom and pan "
        "keep working outside the app."
    )
    assert en_branch["familyNoteTable"] == (
        "Writes the pasted x/y series as a real table artifact (CSV / "
        "TSV / XLSX / Markdown / JSON / HTML), registered like every "
        "other output."
    )
    assert en_branch["familyNoteReport"] == (
        "Assembles the session's metrics, tables and the stat figure "
        "into one self-contained HTML report — the reproducible record "
        "of a run."
    )

    # the machine tokens stay Latin inside the Persian prose
    for token in (
        "part23",
        "chem-figures",
        "pharma-figures",
        "md-series",
        "Datasets",
        "PK/PD",
        "MD",
    ):
        assert token in fa_branch["description"], token
    assert "box / histogram / ecdf" in fa_branch["familyStatOption"]
    assert "traces / express" in fa_branch["familyInteractiveOption"]
    assert "HTML" in fa_branch["familyInteractiveOption"]
    assert "HTML" in fa_branch["familyReportOption"]
    assert "matplotlib" in fa_branch["familyNoteStat"]
    assert "Plotly" in fa_branch["familyNoteInteractive"]
    assert "CSV / TSV / XLSX / Markdown / JSON / HTML" in fa_branch["familyNoteTable"]

    # the catalog-note template's three placeholders survive both locales
    for slot in ("{0}", "{1}", "{2}"):
        assert en_branch["catalogNoteTemplate"].count(slot) == 1
        assert fa_branch["catalogNoteTemplate"].count(slot) == 1

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key

    # one Persian anchor pinned literally (the card's title)
    assert fa_branch["title"] == "خانواده‌هایِ نمودار"


def test_the_viz_plot_families_ride_is_pinned() -> None:
    """The r591 plot-families lane's vitest twin carries the
    dictionary-chrome, machine-row (the catalog's own family/kinds/
    backend cells under BOTH locales), template-fill, loading-state,
    family-swap, Persian-switch, Persian-from-start, and data-guard
    assertions so the ride cannot silently regress to page-local
    literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "visualization"
        / "__tests__"
        / "VizPlotFamilies.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    for pin in (
        "en.vizChoose.title",
        "en.vizChoose.description",
        "en.vizChoose.headerFamily",
        "en.vizChoose.headerKindsFormats",
        "en.vizChoose.headerBackend",
        "en.vizChoose.catalogNoteTemplate",
        "en.vizChoose.loadingLabel",
        "en.vizChoose.familyStatOption",
        "en.vizChoose.familyTableOption",
        "en.vizChoose.familyInteractiveOption",
        "en.vizChoose.familyReportOption",
        "en.vizChoose.familyNoteStat",
        "en.vizChoose.familyNoteTable",
        "fa.vizChoose.title",
        "fa.vizChoose.description",
        "fa.vizChoose.headerFamily",
        "fa.vizChoose.catalogNoteTemplate",
        "fa.vizChoose.familyStatOption",
        "fa.vizChoose.familyNoteStat",
        "fa.vizChoose.familyNoteReport",
        "Object.keys(en.vizChoose)",
        "Object.keys(fa.vizChoose)",
        "Object.keys(en.vizChoose)).toHaveLength(15)",
        "getByRole(\"columnheader\"",
        "fa.stageVocabulary.visualization[\"choose-visualization\"].label",
        "getSettingsStore().update({ language: \"fa\" })",
        "pharmaml.viz.statplots",
        "pharmaml.viz.tables",
        '"The plot families"',
        '"palette: {0} · export formats: {1} · report themes: {2}"',
        '"خانواده‌هایِ نمودار"',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


def test_the_pkpd_label_residuals_lane_consumes_the_dictionary() -> None:
    """The PK/PD page's four surviving label residuals ride the live
    locale through the ``pkpdConfigure`` branch — the steady-state
    card's dosing-interval label with its regimen explanation (the tau
    parameter's own vocabulary, bound from the Inspect stage the card
    renders in), the PBPK physiology set's CLint label, and the
    sensitivity card's CL/V pair — while the pure-machine parameter
    labels (ke/ka, the theta keys, omega_diag, n_subjects/seed,
    sigma_add/prop, n_doses, dose_mg, bw, emax/ec50, pk_parameter,
    dose) stay machine page-local — a re-frozen English label in the
    page is a red test."""
    src = _read(SRC / "features" / "pkpd" / "PKPDPage.tsx")

    assert "useTranslation" in src, "the page left the binding"
    assert "t.pkpdConfigure" in src, "the configure branch left the page"
    assert "configureStrings" in src, "the stage's strings var left the page"

    # the lookup render sites — one per staged key
    for pin in (
        "configureStrings.ssTauLabel",
        "configureStrings.ssTauExplanation",
        "configureStrings.clintLabel",
        "configureStrings.sensClLabel",
        "configureStrings.sensVLabel",
    ):
        assert pin in src, f"the label lookup left the lane: {pin}"

    # the re-frozen-literal refusals (the pre-flight labels that moved
    # into the dictionary — the whole page is the region, each was
    # unique to its lane)
    for refusal in (
        'label="Dosing interval (tau)"',
        "The fixed dosing interval the steady-state interval extrapolates",
        'label="CLint (L/h)"',
        'label="CL (L/h)"',
        'label="V (L)"',
    ):
        assert refusal not in src, f"the label literal re-froze: {refusal}"

    # the machine VALUE labels stay machine page-local: the pure
    # param+unit and request-key vocabulary the route reads verbatim
    for machine_pin in (
        'label="bw (kg)"',
        'label="dose_mg"',
        'label="ke (1/h)"',
        'label="ka (1/h)"',
        'label="ka (1/h, bateman)"',
        'label="n_doses"',
        'label="emax"',
        'label="dose"',
    ):
        assert machine_pin in src, f"the machine pin left: {machine_pin}"


def test_the_pkpd_label_residuals_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``pkpdConfigure`` branch with the
    identical flat 60-key inventory after the r591 appends (55 + the
    five label residuals); the new English values are the pre-flight
    literals verbatim; the Persian translates the dosing-interval
    prose with the tau/q8h/q12h tokens kept Latin, while the three
    param+unit labels (CLint (L/h), CL (L/h), V (L)) are the
    genuinely-Latin canonical values — Latin in BOTH locales the way
    the r556 jobOptionLabel class pinned (the r554 twin's Persian
    drive renders them verbatim)."""
    en_branch = _ts_branch(I18N / "en.ts", "pkpdConfigure")
    fa_branch = _ts_branch(I18N / "fa.ts", "pkpdConfigure")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 60

    # the frozen English anchors (the pre-flight literals verbatim)
    assert en_branch["ssTauLabel"] == "Dosing interval (tau)"
    assert en_branch["ssTauExplanation"] == (
        "The fixed dosing interval the steady-state interval "
        "extrapolates — q8h, q12h, and once-daily are the standard "
        "regimens."
    )
    assert en_branch["clintLabel"] == "CLint (L/h)"
    assert en_branch["sensClLabel"] == "CL (L/h)"
    assert en_branch["sensVLabel"] == "V (L)"

    # the dosing-interval pair translates its English prose with the
    # tau/q8h/q12h machine tokens kept Latin inside the Persian
    assert "tau" in fa_branch["ssTauLabel"]
    assert any("\u0600" <= ch <= "\u06FF" for ch in fa_branch["ssTauLabel"])
    assert "q8h" in fa_branch["ssTauExplanation"]
    assert "q12h" in fa_branch["ssTauExplanation"]
    assert any("\u0600" <= ch <= "\u06FF" for ch in fa_branch["ssTauExplanation"])

    # the three param+unit labels are the genuinely-Latin canonical
    # values — Latin in BOTH locales (the jobOptionLabel class)
    assert fa_branch["clintLabel"] == "CLint (L/h)"
    assert fa_branch["sensClLabel"] == "CL (L/h)"
    assert fa_branch["sensVLabel"] == "V (L)"


def test_the_pkpd_label_residuals_ride_is_pinned() -> None:
    """The r591 PK/PD label-residual lane's portion of the vitest twin
    carries the dictionary-label drives (the steady-state pair at the
    Inspect stage, the CL/V pair and the PBPK CLint label at the
    Configure stage), the Persian runtime-switch drive with the
    machine-verbatim param+unit labels under BOTH locales, and the
    data-guard assertions so the ride cannot silently regress to
    page-local label literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "pkpd"
        / "__tests__"
        / "PkpdDatasetsLabels.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    for pin in (
        "en.pkpdConfigure.ssTauLabel",
        "en.pkpdConfigure.ssTauExplanation",
        "en.pkpdConfigure.sensClLabel",
        "en.pkpdConfigure.sensVLabel",
        "en.pkpdConfigure.clintLabel",
        "fa.pkpdConfigure.ssTauLabel",
        "fa.pkpdConfigure.ssTauExplanation",
        "fa.pkpdConfigure.sensClLabel",
        "fa.pkpdConfigure.sensVLabel",
        "fa.pkpdConfigure.clintLabel",
        "Object.keys(en.pkpdConfigure)",
        "Object.keys(fa.pkpdConfigure)",
        "Object.keys(en.pkpdConfigure)).toHaveLength(60)",
        "nameRe(",
        '"Dosing interval (tau)"',
        '"CLint (L/h)"',
        '"CL (L/h)"',
        '"V (L)"',
        "2 · Non-Compartmental Analysis",
        "Minimal PBPK (5-compartment)",
        "fa.stageVocabulary.pkpd.configure.label",
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


def test_the_datasets_label_residuals_lane_consumes_the_dictionary() -> None:
    """The Datasets page renders the descriptor-generation stage's
    fingerprint-card knobs — the Morgan radius pair and the
    Fingerprint bits pair, each label with its schema-anchored §6.4
    explanation — through the ``datasetsDescriptorGeneration`` branch
    the stage already owns, while the machine VALUES (the engine's own
    kind option tokens, the suggestion numbers, the route's own
    bounds) stay machine — a re-frozen English label in the stage's
    region is a red test."""
    src = _read(SRC / "features" / "datasets" / "DatasetsPage.tsx")

    assert "useTranslation" in src, "the page left the binding"
    assert "t.datasetsDescriptorGeneration" in src, "the branch left the page"
    assert "descriptorStrings" in src, "the stage's strings var left the page"

    # the stage's own region slice — the refusals scope to it alone
    # (the neighboring stages' chrome rides their own sibling lanes)
    start = src.index('{stage === "descriptor-generation"')
    end = src.index('{stage === "split-leakage-audit"')
    region = src[start:end]

    # the lookup render sites — one per staged key
    for pin in (
        "descriptorStrings.morganRadiusLabel",
        "descriptorStrings.morganRadiusExplanation",
        "descriptorStrings.fingerprintBitsLabel",
        "descriptorStrings.fingerprintBitsExplanation",
    ):
        assert pin in region, f"the label lookup left the lane: {pin}"

    # the re-frozen-literal refusals (the pre-flight labels that moved
    # into the dictionary)
    for refusal in (
        'label="Morgan radius"',
        "The connectivity diameter (in bonds) of each atom environment",
        'label="Fingerprint bits"',
        "The vector width — wider vectors collide fewer distinct substructures",
    ):
        assert refusal not in region, f"the label literal re-froze: {refusal}"

    # the machine VALUES stay machine: the engine's own kind option
    # tokens render verbatim (the fingerprint card's kind select)
    for machine_pin in (
        '<option value="morgan">Morgan</option>',
        '<option value="rdkit">RDKit topological</option>',
        '<option value="atom_pair">Atom pair</option>',
        '<option value="avalon">Avalon</option>',
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"


def test_the_datasets_label_residuals_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``datasetsDescriptorGeneration``
    branch with the identical flat 54-key inventory after the r591
    appends (50 + the four label-residual keys); the new English
    values are the pre-flight literals verbatim; the Persian is a
    real translation with the Morgan engine token and the ECFP4
    convention kept Latin inside the Persian prose (the r540 lane's
    own register)."""
    en_branch = _ts_branch(I18N / "en.ts", "datasetsDescriptorGeneration")
    fa_branch = _ts_branch(I18N / "fa.ts", "datasetsDescriptorGeneration")

    assert (
        sorted(en_branch) == sorted(fa_branch)
        and len(en_branch) == 54
    )

    # the frozen English anchors (the pre-flight literals verbatim)
    assert en_branch["morganRadiusLabel"] == "Morgan radius"
    assert en_branch["morganRadiusExplanation"] == (
        "The connectivity diameter (in bonds) of each atom environment "
        "the Morgan bits encode — radius 2 is the ECFP4 convention; "
        "larger radii see rarer substructures. Only the Morgan kind "
        "reads it (the other kinds take the width alone)."
    )
    assert en_branch["fingerprintBitsLabel"] == "Fingerprint bits"
    assert en_branch["fingerprintBitsExplanation"] == (
        "The vector width — wider vectors collide fewer distinct "
        "substructures onto the same bit, at a linear memory cost."
    )

    # Morgan is the engine token (Latin) while radius/bits translate;
    # the ECFP4 convention stays Latin inside the Persian prose
    assert "Morgan" in fa_branch["morganRadiusLabel"]
    assert any("\u0600" <= ch <= "\u06FF" for ch in fa_branch["morganRadiusLabel"])
    assert "ECFP4" in fa_branch["morganRadiusExplanation"]
    assert any(
        "\u0600" <= ch <= "\u06FF" for ch in fa_branch["morganRadiusExplanation"]
    )
    assert any(
        "\u0600" <= ch <= "\u06FF" for ch in fa_branch["fingerprintBitsLabel"]
    )
    assert any(
        "\u0600" <= ch <= "\u06FF"
        for ch in fa_branch["fingerprintBitsExplanation"]
    )


def test_the_datasets_label_residuals_ride_is_pinned() -> None:
    """The r591 Datasets label-residual lane's portion of the vitest
    twin carries the dictionary-label drives (the direct-input arming,
    the two knob pairs with their §6.4 explanations under both
    locales), the machine kind-option pins, the Persian runtime-switch
    drive, and the data-guard assertions so the ride cannot silently
    regress to page-local label literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "pkpd"
        / "__tests__"
        / "PkpdDatasetsLabels.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    for pin in (
        "en.datasetsDescriptorGeneration.morganRadiusLabel",
        "en.datasetsDescriptorGeneration.morganRadiusExplanation",
        "en.datasetsDescriptorGeneration.fingerprintBitsLabel",
        "en.datasetsDescriptorGeneration.fingerprintBitsExplanation",
        "fa.datasetsDescriptorGeneration.morganRadiusLabel",
        "fa.datasetsDescriptorGeneration.morganRadiusExplanation",
        "fa.datasetsDescriptorGeneration.fingerprintBitsLabel",
        "fa.datasetsDescriptorGeneration.fingerprintBitsExplanation",
        "Object.keys(en.datasetsDescriptorGeneration)",
        "Object.keys(fa.datasetsDescriptorGeneration)",
        "Object.keys(en.datasetsDescriptorGeneration)).toHaveLength(54)",
        "renderDirectLane",
        '"Morgan radius"',
        '"Fingerprint bits"',
        '"RDKit topological"',
        'getSettingsStore().update({ language: "fa" })',
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
