# part27 Phase 6 (r544 — the thirty-rounds firing continuing, the
# Docking page-body's Define Binding Site/Grid stage lane guards):
# the ``dockingBindingSiteGrid`` branch, the twin, and the ride.
# Staged for tests/test_frontend_i18n.py — the module constants
# _read, _ts_branch, SRC, I18N, FRONTEND already exist there (reused,
# never redefined). The lane's own constants are defined fresh here
# (no other guard has claimed them yet).

DOCKING_PAGE = SRC / "features" / "docking" / "DockingPage.tsx"
DOCKING_CLIENT = SRC / "services" / "docking" / "client.ts"
DOCKING_GRIDSITE = SRC / "services" / "docking" / "gridSite.ts"


def _binding_site_region(src: str) -> str:
    """The Define Binding Site/Grid stage region — from its stage gate
    to the engine stage's gate (the biggest single region on the
    page); region-scoped refusals fail exactly when a literal returns
    to THIS stage's region (the neighboring stages' own copies are
    untouched until their own lanes land)."""
    start = src.index('{stage === "binding-site-grid"')
    end = src.index('{stage === "engine"')
    return src[start:end]


def test_the_docking_binding_site_grid_lane_consumes_the_dictionary() -> None:
    """The Docking page renders its Define Binding Site/Grid stage —
    the manual grid box card's title + description, the six axis
    fields' label/explanation templates, the grid provenance readout's
    lead, the DOCKSTRING target box card (title, description, search
    placeholder, table headers, the catalog's loading/failed/no-match
    empty states, the fetching note, the filled-grid template), the
    auto-grid card (title + description, the three source-input labels
    with the ligand placeholder, the margin/scan-step/max-pockets
    fields, the preview pair with its busy label, the needs-receptor
    note, the ambiguity and no-candidates templates, the apply pair
    with its aria template, the candidate dl terms, and the notes
    summary) — through the ``dockingBindingSiteGrid`` branch while
    every machine VALUE (the GRID_SITE_METHODS engine/grid vocabulary,
    the six numbers + suggestions + units, the DOCKSTRING rows and
    the six-key config text, the provenance state, the
    coverage/confidence numbers, the honesty notes, the request keys,
    the backend's own route paths) stays machine — a re-frozen
    English literal in the binding-site stage region is a red test."""
    src = _read(DOCKING_PAGE)
    region = _binding_site_region(src)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.dockingBindingSiteGrid" in src
    assert "bindingSiteStrings" in src, "the lane var left the page top"

    # the lookup render sites — one pin per key of the branch (48)
    for pin in (
        "bindingSiteStrings.manualBoxTitle",
        "bindingSiteStrings.manualBoxDescription",
        "bindingSiteStrings.centerAxisLabelTemplate",
        "bindingSiteStrings.centerAxisExplanationTemplate",
        "bindingSiteStrings.sizeAxisLabelTemplate",
        "bindingSiteStrings.sizeAxisExplanationTemplate",
        "bindingSiteStrings.provenanceLead",
        "bindingSiteStrings.dockstringTitle",
        "bindingSiteStrings.dockstringDescription",
        "bindingSiteStrings.targetSearchPlaceholder",
        "bindingSiteStrings.targetHeader",
        "bindingSiteStrings.targetCenterHeader",
        "bindingSiteStrings.targetSizeHeader",
        "bindingSiteStrings.targetCatalogLoading",
        "bindingSiteStrings.targetCatalogFailed",
        "bindingSiteStrings.targetNoMatch",
        "bindingSiteStrings.targetFetchingBox",
        "bindingSiteStrings.targetFilledTemplate",
        "bindingSiteStrings.autoGridTitle",
        "bindingSiteStrings.autoGridDescription",
        "bindingSiteStrings.referenceLigandLabel",
        "bindingSiteStrings.referenceLigandPlaceholder",
        "bindingSiteStrings.ligandCoordinatesLabel",
        "bindingSiteStrings.siteResiduesLabel",
        "bindingSiteStrings.marginLabel",
        "bindingSiteStrings.marginExplanation",
        "bindingSiteStrings.scanStepLabel",
        "bindingSiteStrings.scanStepExplanation",
        "bindingSiteStrings.maxPocketsLabel",
        "bindingSiteStrings.maxPocketsExplanation",
        "bindingSiteStrings.previewButton",
        "bindingSiteStrings.detectingLabel",
        "bindingSiteStrings.needsReceptorNote",
        "bindingSiteStrings.ambiguityNoteTemplate",
        "bindingSiteStrings.noCandidatesTemplate",
        "bindingSiteStrings.applyButton",
        "bindingSiteStrings.appliedButton",
        "bindingSiteStrings.applyAriaTemplate",
        "bindingSiteStrings.candidateCenterTerm",
        "bindingSiteStrings.candidateSizeTerm",
        "bindingSiteStrings.candidateMarginTerm",
        "bindingSiteStrings.candidateChainTerm",
        "bindingSiteStrings.candidateConfidenceTerm",
        "bindingSiteStrings.candidateAtomsInBoxTerm",
        "bindingSiteStrings.candidateLiningResiduesTerm",
        "bindingSiteStrings.candidateBuriedCellsTerm",
        "bindingSiteStrings.candidateCavityVolumeTerm",
        "bindingSiteStrings.candidateNotesSummary",
    ):
        assert pin in region, f"the lane lookup left the binding-site stage: {pin}"

    # the machine VALUE stays machine — the two sr-only aria-labels
    # are pinned page-local by the part25 drift guard
    # (test_frontend_docking_grid_site.py) and stay verbatim
    for machine_pin in (
        'aria-label="grid provenance"',
        'aria-label="auto grid source"',
        "GRID_SITE_METHODS.map((entry)",
        'unit="Å"',
        "{targetView.config}",
        "formatValue(row.center_x)",
        "candidate.confidence.toFixed(2)",
        "candidate.atomCoverage.receptorAtomsInBox",
        "autoPreview.honestyNotes[0]",
        'placeholder="A:972, A:976, A:992"',
        'placeholder={"1.5 2.0 3.5\\n2.5 2.0 4.0"}',
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"
    # the six manual edits keep their provenance downgrades + the
    # honest suggestion lists stay the route's own numbers
    assert region.count("markManual();") == 6, (
        "a manual grid input lost its provenance downgrade"
    )
    assert region.count("suggestions={[0]}") == 3
    assert region.count("suggestions={[18, 22.5, 30]}") == 3
    assert "suggestions={[4, 6, 8]}" in region
    assert "suggestions={[0.375, 0.5, 1]}" in region
    assert "suggestions={[3, 5, 8]}" in region

    # the request vocabulary rides the backend's own GridSiteRequest /
    # dockstring shapes (the page's handler lanes serialize the
    # machine option names; the client serializes the wire keys)
    for request_pin in (
        "dockingApi.gridSitePreview({",
        "receptorPdbqt: receptorText,",
        "method: autoMethod,",
        "padding: autoPadding,",
        "scanStep: autoScanStep,",
        "maxPockets: autoMaxPockets,",
        "dockingApi.dockstringTarget(name)",
    ):
        assert request_pin in src, f"the request pin left: {request_pin}"
    client = _read(DOCKING_CLIENT)
    for wire_pin in (
        "receptor_pdbqt: options.receptorPdbqt,",
        "scan_step: options.scanStep,",
        "max_pockets: options.maxPockets,",
        '"/api/v1/docking/dockstring/targets"',
        "`/api/v1/docking/dockstring/targets/${encodeURIComponent(name)}`",
        '"/api/v1/docking/grid-site/preview"',
    ):
        assert wire_pin in client, f"the wire pin left: {wire_pin}"

    # the four-source picker's own engine/grid vocabulary stays the
    # gridSite service module's machine list (never localized)
    grid_site = _read(DOCKING_GRIDSITE)
    for label_pin in (
        '"Co-crystal / reference ligand"',
        '"Known ligand coordinates"',
        '"Selected residues"',
        '"Pocket scan (documented detector)"',
        "never the centroid",
    ):
        assert label_pin in grid_site, f"the source vocabulary left: {label_pin}"

    # the re-frozen-literal refusals — the pre-flight literals that
    # moved into the dictionary (the distinctive forms page-wide)
    for refusal in (
        '"Manual grid box"',
        "The search space the engine explores",
        "too tight and poses clip the wall",
        "its defaults, verbatim, are center",
        '"DOCKSTRING target box"',
        "The 58-target catalog",
        '"search the target catalog\u2026"',
        "the catalog failed to load",
        '"no target matches the search"',
        '"fetching the target box\u2026"',
        "the box filled the manual grid inputs",
        '"Auto grid \u2014 the four valid sources"',
        "A previewable box with a real source and a scientific basis",
        "the co-crystal ligand's experimental position",
        "documented pocket detector",
        "curated site residues",
        "Grid provenance (rides the dock run)",
        '"Center x"',
        '"Center y"',
        '"Center z"',
        '"Size x"',
        '"Size y"',
        '"Size z"',
        "search box's center along the receptor's",
        "edge length: it must enclose the ligand",
        "The symmetric margin added around",
        "The pocket detector's lattice spacing",
        "The candidate cap \u2014 pockets are ranked",
        '"Preview the box"',
        '"Detecting\u2026"',
        "candidate pockets were found \u2014 pick one to apply",
        '"Co-crystal ligand records"',
        "the reference ligand's own ATOM/HETATM records",
        "one \u201cx, y, z\u201d row per line",
        "the candidate's own notes (method",
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"
    # the shared-looking ones scoped to the stage region ("Apply" and
    # "Applied" may ride other stages' lanes; the handler's own
    # needs-receptor error and "the coverage census" phrase live in
    # the page's handler section outside this region)
    for refusal in (
        '"Apply"',
        '"Applied"',
        '["Target", "Center (x, y, z)", "Size (x, y, z)"]',
        "needs the receptor (stage 3)",
        "the coverage census and the",
        '"loading the target catalog\u2026"',
        "Center (\u00c5)",
        "Size x/y/z (\u00c5)",
        "Lining residues",
        "Buried cells",
        "Cavity volume (\u00c5\xb3)",
        "Atoms in box",
        "the ambiguity is yours to resolve",
    ):
        assert refusal not in region, (
            f"the literal re-froze into the binding-site region: {refusal}"
        )


def test_the_docking_binding_site_grid_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``dockingBindingSiteGrid`` branch
    with the identical flat key inventory (48 keys); the English
    values are the ride's pre-flight literals verbatim (the frozen
    anchors, the JSX entities normalized to the rendered
    characters); the Persian is a real translation with the machine
    tokens (DOCKSTRING, PDB/PDBQT, HETATM, x, y, z,
    <chain>:<number>, \u00c5, \u00c5\u00b3, 58, 422, apo, 22.5,
    0.375-1) kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "dockingBindingSiteGrid")
    fa_branch = _ts_branch(I18N / "fa.ts", "dockingBindingSiteGrid")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 48

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["manualBoxTitle"] == "Manual grid box"
    assert en_branch["dockstringTitle"] == "DOCKSTRING target box"
    assert en_branch["autoGridTitle"] == "Auto grid \u2014 the four valid sources"
    assert en_branch["previewButton"] == "Preview the box"
    assert en_branch["detectingLabel"] == "Detecting\u2026"
    assert en_branch["applyButton"] == "Apply"
    assert en_branch["appliedButton"] == "Applied"
    assert en_branch["applyAriaTemplate"] == "apply {0}"
    assert en_branch["centerAxisLabelTemplate"] == "Center {0}"
    assert en_branch["sizeAxisLabelTemplate"] == "Size {0}"
    assert en_branch["noCandidatesTemplate"] == "No candidates \u2014 {0}"
    assert en_branch["needsReceptorNote"] == (
        "needs the receptor (stage 3) \u2014 the coverage census and the "
        "pocket scan read its atoms"
    )
    assert en_branch["targetFilledTemplate"] == (
        "{0} \u2014 the box filled the manual grid inputs above; the "
        "six-key config text below is the target's own:"
    )
    assert en_branch["siteResiduesLabel"] == (
        "Site residues \u2014 <chain>:<number> ids, comma-separated"
    )
    assert en_branch["ligandCoordinatesLabel"] == (
        "Known ligand coordinates \u2014 one \u201cx, y, z\u201d row per line "
        "(\u00c5, the receptor's frame)"
    )
    assert en_branch["candidateCavityVolumeTerm"] == "Cavity volume (\u00c5\xb3)"
    assert en_branch["autoGridDescription"] == (
        "A previewable box with a real source and a scientific basis: "
        "the co-crystal ligand's experimental position, known ligand "
        "coordinates, curated site residues, or the documented pocket "
        "detector.  The protein centroid of an apo structure is never "
        "offered \u2014 it is a geometric average, not a pocket."
    )
    assert en_branch["manualBoxDescription"] == (
        "The search space the engine explores: center the box on the "
        "pocket and size each edge to hold the ligand plus a few \u00c5 of "
        "padding \u2014 too tight and poses clip the wall, too loose and the "
        "search budget spreads over bulk solvent. The route declares no "
        "numeric bounds on either (any finite \u00c5 value is accepted); its "
        "defaults, verbatim, are center 0, 0, 0 and size 22.5, 22.5, 22.5."
    )

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    assert "DOCKSTRING" in fa_branch["dockstringTitle"]
    assert "58" in fa_branch["dockstringDescription"]
    assert "422" in fa_branch["dockstringDescription"]
    assert "22.5" in fa_branch["manualBoxDescription"]
    assert "PDB/PDBQT" in fa_branch["referenceLigandLabel"]
    assert "HETATM" in fa_branch["referenceLigandPlaceholder"]
    assert "x, y, z" in fa_branch["ligandCoordinatesLabel"]
    assert "\u00c5" in fa_branch["ligandCoordinatesLabel"]
    assert "<chain>:<number>" in fa_branch["siteResiduesLabel"]
    assert "x, y, z" in fa_branch["targetCenterHeader"]
    assert "apo" in fa_branch["autoGridDescription"]
    assert "0.375-1" in fa_branch["scanStepExplanation"]
    assert "\u00c5\xb3" in fa_branch["candidateCavityVolumeTerm"]
    assert "{0}" in fa_branch["centerAxisLabelTemplate"]
    assert "{0}" in fa_branch["applyAriaTemplate"]
    assert "{0}" in fa_branch["targetFilledTemplate"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key

    # one Persian anchor pinned literally (the busy label)
    assert fa_branch["detectingLabel"] == "\u062f\u0631 \u062d\u0627\u0644\u0650 \u062a\u0634\u062e\u06cc\u0635\u2026"


def test_the_docking_binding_site_grid_ride_is_pinned() -> None:
    """The Define Binding Site/Grid stage lane's vitest twin carries
    the frozen-anchor, empty-catalog, dockstring-pick, request-
    payload, machine-candidate, apply-lane, busy-label, error-path,
    runtime-switch, Persian-from-start, and data-guard assertions so
    the ride cannot silently regress to page-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "docking"
        / "__tests__"
        / "DockingBindingSiteGrid.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # machine request payload, the machine candidates, the runtime
    # switch, the Persian drive, the data guards)
    for pin in (
        "en.dockingBindingSiteGrid.manualBoxTitle",
        "en.dockingBindingSiteGrid.manualBoxDescription",
        "en.dockingBindingSiteGrid.dockstringTitle",
        "en.dockingBindingSiteGrid.autoGridDescription",
        "en.dockingBindingSiteGrid.previewButton",
        "en.dockingBindingSiteGrid.detectingLabel",
        "en.dockingBindingSiteGrid.needsReceptorNote",
        "en.dockingBindingSiteGrid.targetFilledTemplate",
        "en.dockingBindingSiteGrid.ambiguityNoteTemplate",
        "en.dockingBindingSiteGrid.applyAriaTemplate",
        "fa.dockingBindingSiteGrid.manualBoxTitle",
        "fa.dockingBindingSiteGrid.previewButton",
        "fa.dockingBindingSiteGrid.autoGridDescription",
        "Object.keys(fa.dockingBindingSiteGrid)",
        "receptorPdbqt: RECEPTOR_PDBQT",
        'method: "pocket_scan",',
        "scanStep: 1,",
        "maxPockets: 5,",
        "42/128",
        "pocket-1",
        "dockstring_target",
        "the DOCKSTRING target 1bra's own box",
        "Pocket scan (documented detector)",
        "never the centroid",
        "auto grid source",
        "grid provenance",
        "the auto grid needs the receptor (stage 3)",
        "\u062f\u0631 \u062d\u0627\u0644\u0650 \u062a\u0634\u062e\u06cc\u0635\u2026",
        'getSettingsStore().update({ language: "fa" })',
        "fa.stageVocabulary[\"molecular-docking\"]",
        "renderAtStage",
        "gotoStage",
        "1bra",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
