# ---------------------------------------------------------------------------
# part27 Phase 6 (r546 — the thirty-rounds firing continuing, the docking
# completion pass) — the two remaining Docking page-body lanes' six i18n
# drift guards. The lanes' dictionary branches (``dockingEngineDock`` — 58
# keys, the Configure Engine + Run Docking stages — and
# ``dockingResultsExport`` — 83 keys, the four closing stages) and the page
# rides (the stage regions in DockingPage.tsx) were landed by the concurrent
# authoring session; this staging file is the verification layer. The vitest
# twins ``DockingEngineDock.i18n.test.tsx`` and
# ``DockingResultsExport.i18n.test.tsx`` are the runtime halves.
#
# Staged for tests/test_frontend_i18n.py — the module constants _read,
# _ts_branch, SRC, I18N, FRONTEND, DOCKING_PAGE and DOCKING_CLIENT already
# exist there (claimed by the r544 binding-site guards; reused, never
# redefined). The lanes' two region helpers are defined fresh below (no
# other guard has claimed them yet).


def _engine_dock_region(src: str) -> str:
    """The Configure Engine + Run Docking stages' region — from the engine
    stage's gate to the Inspect Poses stage's gate (the two stages the
    ``dockingEngineDock`` branch serves); region-scoped refusals fail
    exactly when a pre-flight literal returns to THESE two stages' region
    (the neighboring stages' own copies are untouched by this lane)."""
    start = src.index('{stage === "engine" && (')
    end = src.index('{stage === "poses" && (')
    return src[start:end]


def _results_export_region(src: str) -> str:
    """The four closing stages' region — from the Inspect Poses stage's
    gate to the shell's closing tag (the poses, interactions, visualize and
    export stages the ``dockingResultsExport`` branch serves); the slice
    the region-scoped re-frozen-literal refusals police."""
    start = src.index('{stage === "poses" && (')
    end = src.index("</WorkflowShell>")
    return src[start:end]


def test_the_docking_engine_dock_lane_consumes_the_dictionary() -> None:
    """The Docking page renders its Configure Engine + Run Docking stages
    — the engine catalog table with its five column headers and its
    loading/empty states, the benchmark objective evaluator card (title,
    description, the three field labels, the busy/button pair, the route
    note), the no-engine boundary note (lead + body over the un-launchable
    catalog), the docking-parameters card (title, description, the
    engine/mode labels with their prose-bearing options, the spacing field
    with its aria + suggested lead + classic title + set template + npts
    note, the five SuggestedValueInput pairs, the dock pair with its busy
    label, the spacing-blocked pointer, the job-mode honesty paragraph,
    the relay label, the progress empty note, the needs-inputs pointer)
    and the durable-campaign card (title, description, the id label +
    aria, the ligand-blocks label split around the machine marker span,
    the blocks' aria, the skip-existing checkbox, the submit/census pair
    with its busy label, the heuristic note, the relay label) — through
    the ``dockingEngineDock`` branch while every machine VALUE (the
    engine names and boundary notes, the vina/autodock4 and job/sync
    option tokens, the yes/no cells, the platform · DOCKSTRING ·
    objectives line, the box/route report lines, the job.progress envelope
    line, the census and result lines, the campaign table headers, the
    sample campaign marker, and the request payloads) stays machine — a
    re-frozen English literal in the two stages' region is a red test."""
    src = _read(DOCKING_PAGE)
    region = _engine_dock_region(src)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.dockingEngineDock" in src
    assert "engineDockStrings" in src, "the lane var left the page top"

    # the lookup render sites — one pin per key of the branch (58)
    for pin in (
        "engineDockStrings.headerEngine",
        "engineDockStrings.headerBundled",
        "engineDockStrings.headerBinary",
        "engineDockStrings.headerLaunchable",
        "engineDockStrings.headerBoundaryNote",
        "engineDockStrings.enginesCatalogLoading",
        "engineDockStrings.enginesCatalogEmpty",
        "engineDockStrings.objectiveTitle",
        "engineDockStrings.objectiveDescription",
        "engineDockStrings.objectiveLabel",
        "engineDockStrings.objectiveScoresLabel",
        "engineDockStrings.objectiveQedLabel",
        "engineDockStrings.evaluatingLabel",
        "engineDockStrings.objectiveButton",
        "engineDockStrings.objectiveRouteNote",
        "engineDockStrings.noEngineLead",
        "engineDockStrings.noEngineBody",
        "engineDockStrings.dockParamsTitle",
        "engineDockStrings.dockParamsDescription",
        "engineDockStrings.engineLabel",
        "engineDockStrings.modeLabel",
        "engineDockStrings.modeOptionJob",
        "engineDockStrings.modeOptionSync",
        "engineDockStrings.spacingLabel",
        "engineDockStrings.spacingAria",
        "engineDockStrings.suggestedLead",
        "engineDockStrings.spacingClassicTitle",
        "engineDockStrings.spacingSetTitleTemplate",
        "engineDockStrings.nptsNote",
        "engineDockStrings.exhaustivenessLabel",
        "engineDockStrings.exhaustivenessExplanation",
        "engineDockStrings.numModesLabel",
        "engineDockStrings.numModesExplanation",
        "engineDockStrings.workersLabel",
        "engineDockStrings.workersExplanation",
        "engineDockStrings.seedLabel",
        "engineDockStrings.seedExplanation",
        "engineDockStrings.timeoutLabel",
        "engineDockStrings.timeoutExplanation",
        "engineDockStrings.runningLabel",
        "engineDockStrings.dockButton",
        "engineDockStrings.spacingBlockedNote",
        "engineDockStrings.jobModeNote",
        "engineDockStrings.dockRelayLabel",
        "engineDockStrings.progressEmptyNote",
        "engineDockStrings.dockNeedsNote",
        "engineDockStrings.campaignTitle",
        "engineDockStrings.campaignDescription",
        "engineDockStrings.campaignIdLabel",
        "engineDockStrings.campaignIdAria",
        "engineDockStrings.campaignLigandsLead",
        "engineDockStrings.campaignLigandsTail",
        "engineDockStrings.campaignLigandsAria",
        "engineDockStrings.campaignSkipExistingCheck",
        "engineDockStrings.campaignButton",
        "engineDockStrings.campaignCensusButton",
        "engineDockStrings.campaignNote",
        "engineDockStrings.campaignRelayLabel",
    ):
        assert pin in region, f"the lane lookup left the stage region: {pin}"

    # the machine VALUE stays machine — the engine option tokens, the
    # yes/no verdict cells (two), the em-dash binary fallback, the
    # platform · DOCKSTRING · objectives line, the dock route span, the
    # job.progress envelope line, the machine row/campaign table headers,
    # the census and result lines, the sample campaign marker, and the
    # five suggestion lists (the route's own declarations mirrored
    # verbatim)
    for machine_pin in (
        '<option value="vina">vina</option>',
        '<option value="autodock4">autodock4</option>',
        '{entry.binary ?? "\u2014"}',
        "platform {enginesCatalog.platform} \u00b7 DOCKSTRING",
        "POST /api/v1/docking/dock \u2014 {ligands.length} ligands",
        "{dockProgress.length} job.progress envelopes",
        "dockRowColumns.map((header)",
        '["log", "ok", "skipped", "seconds", "error"]',
        "the census: {campaignCensus.total} ligands",
        "(the resume lane)",
        'placeholder={"=== lig1 ===',
        "SUGGESTED_SPACINGS.map((value)",
        "suggestions={[8, 16, 32, 64]}",
        "suggestions={[1, 9, 20]}",
        "suggestions={[1, 2, 4]}",
        "suggestions={[0, 42, 123]}",
        "suggestions={[600, 1800, 3600]}",
        'data-testid="campaign-submit"',
        'data-testid="campaign-census-read"',
        "formatValue(row[column])",
        "{dockRowsView.n_ligands} ligands \u00b7 {dockRowsView.n_ok} ok \u00b7",
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"
    assert region.count('? "yes" : "no"') == 2, (
        "a yes/no verdict cell left the catalog"
    )

    # the request vocabulary rides the backend's own DockRequest /
    # campaign shapes (the page's handler lanes serialize the machine
    # option names; the client serializes the wire keys)
    for request_pin in (
        "dockingApi.dock({",
        "smiles: ligands,",
        "receptorPdbqt: receptorText,",
        "engine: dockEngine,",
        "mode: dockMode,",
        "gridProvenance,",
        "dockingApi.campaignSubmit({",
        "skipExisting: campaignSkipExisting,",
        "dockingApi.campaignCensus(",
        "dockingApi.dockstringObjective({",
    ):
        assert request_pin in src, f"the request pin left: {request_pin}"
    client = _read(DOCKING_CLIENT)
    for wire_pin in (
        "receptor_pdbqt: options.receptorPdbqt,",
        "exhaustiveness: options.exhaustiveness,",
        "num_modes: options.numModes,",
        "skip_existing: options.skipExisting,",
        '"/api/v1/docking/dock"',
        '"/api/v1/docking/campaign"',
    ):
        assert wire_pin in client, f"the wire pin left: {wire_pin}"

    # the re-frozen-literal refusals — the pre-flight literals that moved
    # into the dictionary (the distinctive forms, scoped to the two
    # stages' region: the objective card, the boundary note, the
    # parameters card, the five explanations, the mode options' prose,
    # the spacing lane, the honesty notes, and the campaign card)
    for refusal in (
        "Benchmark objective evaluator",
        "The DOCKSTRING original objectives over precomputed docking scores",
        "the objective's own required score keys",
        "scores \u2014 one KEY value per line",
        "stays fully usable whatever the engine boundary says",
        "No docking engine launches on this host.",
        "The catalog's own boundary notes, verbatim from the engines endpoint",
        "A docking result is never faked",
        "Docking parameters",
        "The engine, search depth, and run limits for one dock request",
        "job (tracked)",
        "sync (direct answer)",
        "spacing (\u00c5) \u2014 AutoDock4 grids",
        "the AutoGrid classic default",
        "set spacing to {0} \u00c5",
        "npts = round(size / spacing) + 1 per axis",
        "How many independent docking searches run per ligand",
        "Docking poses to keep per ligand",
        "Parallel dock processes",
        "The docking RNG seed",
        "Wall-clock ceiling per dock run",
        "the dock request is blocked until the grid spacing is valid",
        "Job mode is the default",
        "the backend's own progress callback drives one job.progress "
        "envelope per finished ligand",
        "The dock lane needs the ligand list (stage 1)",
        "The durable, resumable campaign (DOCK-2)",
        "the REAL run_vina_batch with skip-existing resume",
        "skip existing (the resume lane)",
        "Run the campaign",
        "read the census",
        "campaign id (blank = mint a new durable campaign)",
        "the campaign ligands (one",
        "marked PDBQT block per ligand)",
        "The campaign rides the same box + spacing the dock lane carries",
        "its stated caveat",
        "loading the engine catalog\u2026",
        "the engine catalog carried no entries",
        "the campaign result relay",
        "the dock rows relay",
        "evaluating\u2026",
        "running\u2026",
        "Dock ligands",
    ):
        assert refusal not in region, (
            f"the literal re-froze into the engine/dock region: {refusal}"
        )


def test_the_docking_engine_dock_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``dockingEngineDock`` branch with the
    identical flat key inventory (58 keys); the English values are the
    ride's pre-flight literals verbatim (the frozen anchors, the JSX
    &apos; entity normalized to the rendered apostrophe); the Persian is
    a real translation with the machine tokens (DOCKSTRING, Vina,
    AutoDock4, AutoGrid, kcal/mol, npts, Å, 422, DOCK-2, job.progress,
    COMPLETED, CANCELLED, run_vina_batch, campaign_id, DockRequest, POST
    /api/v1/docking/...) kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "dockingEngineDock")
    fa_branch = _ts_branch(I18N / "fa.ts", "dockingEngineDock")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 58

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["dockParamsTitle"] == "Docking parameters"
    assert en_branch["objectiveTitle"] == "Benchmark objective evaluator"
    assert en_branch["objectiveButton"] == "Evaluate objective"
    assert en_branch["objectiveScoresLabel"] == (
        "scores \u2014 one KEY value per line (e.g. F2 -9.5)"
    )
    assert en_branch["evaluatingLabel"] == "evaluating\u2026"
    assert en_branch["runningLabel"] == "running\u2026"
    assert en_branch["noEngineLead"] == "No docking engine launches on this host."
    assert en_branch["modeOptionJob"] == "job (tracked)"
    assert en_branch["modeOptionSync"] == "sync (direct answer)"
    assert en_branch["spacingLabel"] == "spacing (\u00c5) \u2014 AutoDock4 grids"
    assert en_branch["spacingClassicTitle"] == "the AutoGrid classic default"
    assert en_branch["spacingSetTitleTemplate"] == "set spacing to {0} \u00c5"
    assert en_branch["nptsNote"] == (
        "npts = round(size / spacing) + 1 per axis \u2014 vina ignores "
        "this (its box is sized in \u00c5 directly)"
    )
    assert en_branch["dockButton"] == "Dock ligands"
    assert en_branch["campaignTitle"] == "The durable, resumable campaign (DOCK-2)"
    assert en_branch["campaignButton"] == "Run the campaign"
    assert en_branch["campaignCensusButton"] == "read the census"
    assert en_branch["campaignSkipExistingCheck"] == "skip existing (the resume lane)"
    assert en_branch["dockRelayLabel"] == "the dock rows relay"
    assert en_branch["campaignRelayLabel"] == "the campaign result relay"
    assert en_branch["dockNeedsNote"] == (
        "The dock lane needs the ligand list (stage 1) and the receptor "
        "PDBQT text (stage 3) \u2014 the box comes from stage 4 and the "
        "engine from stage 5."
    )

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    assert "DOCKSTRING" in fa_branch["objectiveDescription"]
    assert "422" in fa_branch["objectiveDescription"]
    assert "POST /api/v1/docking/dockstring/objective" in fa_branch["objectiveRouteNote"]
    assert "422" in fa_branch["noEngineBody"]
    assert "kcal/mol" in fa_branch["dockParamsDescription"]
    assert "AutoDock4" in fa_branch["dockParamsDescription"]
    assert "Vina" in fa_branch["dockParamsDescription"]
    assert "DockRequest" in fa_branch["dockParamsDescription"]
    assert "job.progress" in fa_branch["jobModeNote"]
    assert "COMPLETED" in fa_branch["jobModeNote"]
    assert "CANCELLED" in fa_branch["jobModeNote"]
    assert "DOCK-2" in fa_branch["campaignTitle"]
    assert "POST /api/v1/docking/campaign" in fa_branch["campaignDescription"]
    assert "run_vina_batch" in fa_branch["campaignDescription"]
    assert "campaign_id" in fa_branch["campaignDescription"]
    assert "Vina" in fa_branch["campaignNote"]
    assert "\u00c5" in fa_branch["spacingLabel"]
    assert "AutoGrid" in fa_branch["spacingClassicTitle"]
    assert "npts" in fa_branch["nptsNote"]
    assert "{0}" in fa_branch["spacingSetTitleTemplate"]
    assert "{0}" in en_branch["spacingSetTitleTemplate"]
    assert fa_branch["modeOptionJob"] == "job (\u0631\u062f\u06cc\u0627\u0628\u06cc\u200c\u0634\u062f\u0647)"
    assert fa_branch["modeOptionSync"] == "sync (\u067e\u0627\u0633\u062e\u0650 \u0645\u0633\u062a\u0642\u06cc\u0645)"

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key

    # one Persian anchor pinned literally (the dock button)
    assert fa_branch["dockButton"] == "\u0627\u062a\u0635\u0627\u0644\u0650 \u0644\u06cc\u06af\u0627\u0646\u062f\u0647\u0627"


def test_the_docking_engine_dock_ride_is_pinned() -> None:
    """The Configure Engine + Run Docking stages lane's vitest twin
    carries the frozen-anchor, catalog-cells, sync-submit-payload,
    machine-rows, campaign-marker, runtime-switch, Persian-from-start,
    error-path and data-guard assertions so the ride cannot silently
    regress to page-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "docking"
        / "__tests__"
        / "DockingEngineDock.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the machine
    # request payload, the machine report line and cells, the runtime
    # switch, the Persian drive, the data guards)
    for pin in (
        "en.dockingEngineDock.headerEngine",
        "en.dockingEngineDock.objectiveTitle",
        "en.dockingEngineDock.objectiveScoresLabel",
        "en.dockingEngineDock.objectiveButton",
        "en.dockingEngineDock.objectiveRouteNote",
        "en.dockingEngineDock.dockParamsTitle",
        "en.dockingEngineDock.dockParamsDescription",
        "en.dockingEngineDock.modeOptionJob",
        "en.dockingEngineDock.spacingLabel",
        "en.dockingEngineDock.spacingAria",
        "en.dockingEngineDock.nptsNote",
        "en.dockingEngineDock.exhaustivenessLabel",
        "en.dockingEngineDock.dockButton",
        "en.dockingEngineDock.campaignTitle",
        "en.dockingEngineDock.campaignDescription",
        "en.dockingEngineDock.campaignButton",
        "en.dockingEngineDock.campaignCensusButton",
        "fa.dockingEngineDock.dockParamsTitle",
        "fa.dockingEngineDock.dockButton",
        "fa.dockingEngineDock.jobModeNote",
        "fa.dockingEngineDock.noEngineLead",
        "fa.dockingEngineDock.noEngineBody",
        "fa.dockingEngineDock.dockNeedsNote",
        "fa.dockingEngineDock.modeOptionJob",
        "fa.dockingEngineDock.campaignButton",
        "Object.keys(fa.dockingEngineDock)",
        'smiles: ["CCO"],',
        'receptorPdbqt: "ATOM      1  CA  ALA A   1      1.000  2.000  3.000",',
        'engine: "vina",',
        'mode: "sync",',
        "dockingMocks.dock.mock.calls[0]?.[0]",
        "/1 ligands \u00b7 1 ok \u00b7 0 failed/",
        '"-6.3000"',
        '"=== name ==="',
        "autodock4",
        "not bundled on this host",
        "no docking engine is launchable on this host",
        "dockstringTargets",
        'getSettingsStore().update({ language: "fa" })',
        'fa.stageVocabulary["molecular-docking"]["engine"].label',
        'fa.stageVocabulary["molecular-docking"]["dock"].label',
        "renderAtStage",
        "gotoStage",
        "spacingSetTitleTemplate",
        "COMPLETED",
        "job.progress",
        "\u0627\u062a\u0635\u0627\u0644\u0650 \u0644\u06cc\u06af\u0627\u0646\u062f\u0647\u0627",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"


def test_the_docking_results_export_lane_consumes_the_dictionary() -> None:
    """The Docking page renders its four closing stages — the Inspect
    Poses stage (the Vina-log card with its title, description, the parse
    pair with its busy label, the sample loader, the pose-scores caption,
    the energy-figure pair, the figure-format label + aria, the route
    note, and the poses-vs-control lane with its three labels + aria
    names + placeholders, the plot pair, the route note; the AutoDock4
    DLG card with its title, description, the parse pair, the sample
    loader), the Analyze Interactions stage (the contact-atoms card
    with its title, description, the two CSV labels with their parse
    pairs and sample loaders, the two editor labels, the cutoff label,
    the compute pair, the route note, the PLIF caption, the two figure
    buttons, the figures route note; the RMSD card with its title,
    description, the two labels, the compute pair; the ligand-efficiency
    card with its title, description, the affinity/heavy-atoms labels,
    the use-best/compute pair; the consensus card with its title,
    description, the three table headers, the direction options, the
    weights label, the score pair, the route note), the Visualize stage
    (the format label, the register pair, the route note, the empty
    note, the 3D lane's load pair, notes, empty notes and titles), and
    the Export stage (the rows/format labels with their option prose,
    the export pair, the route template, the empty note, the workflow
    artifacts card title) — through the ``dockingResultsExport`` branch
    while every machine VALUE (the engine-log examples, the mode/
    affinity/rmsd_ub/rmsd_lb and rank/lowest_energy/mean_energy/
    num_in_cluster headers, the serial/residue/atom contact columns, the
    PLIF matrix headers, the SMILES label, the e.g. 1, 1 example, the
    artifact identity lines, the digest spans, the bare-route spans, and
    the csv/tsv/xlsx format tokens) stays machine — a re-frozen English
    literal in the four stages' region is a red test."""
    src = _read(DOCKING_PAGE)
    region = _results_export_region(src)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.dockingResultsExport" in src
    assert "resultsExportStrings" in src, "the lane var left the page top"

    # the lookup render sites — one pin per key of the branch (83)
    for pin in (
        "resultsExportStrings.vinaLogTitle",
        "resultsExportStrings.vinaLogDescription",
        "resultsExportStrings.parsingLabel",
        "resultsExportStrings.parseVinaButton",
        "resultsExportStrings.loadSampleButton",
        "resultsExportStrings.poseScoresCaption",
        "resultsExportStrings.energyButton",
        "resultsExportStrings.renderingLabel",
        "resultsExportStrings.figureFormatLabel",
        "resultsExportStrings.figuresFormatAria",
        "resultsExportStrings.energyRouteNote",
        "resultsExportStrings.posesLigandLabel",
        "resultsExportStrings.posesLigandAria",
        "resultsExportStrings.controlScoreLabel",
        "resultsExportStrings.controlScoreAria",
        "resultsExportStrings.controlScorePlaceholder",
        "resultsExportStrings.controlSourceLabel",
        "resultsExportStrings.controlSourceAria",
        "resultsExportStrings.controlSourcePlaceholder",
        "resultsExportStrings.posesControlButton",
        "resultsExportStrings.posesControlRouteNote",
        "resultsExportStrings.dlgLogTitle",
        "resultsExportStrings.dlgLogDescription",
        "resultsExportStrings.parseDlgButton",
        "resultsExportStrings.contactsTitle",
        "resultsExportStrings.contactsDescription",
        "resultsExportStrings.ligandAtomsLabel",
        "resultsExportStrings.parseLigandRowsButton",
        "resultsExportStrings.ligandEditorLabel",
        "resultsExportStrings.receptorAtomsLabel",
        "resultsExportStrings.parseReceptorRowsButton",
        "resultsExportStrings.receptorEditorLabel",
        "resultsExportStrings.cutoffLabel",
        "resultsExportStrings.computingLabel",
        "resultsExportStrings.contactsButton",
        "resultsExportStrings.contactsRouteNote",
        "resultsExportStrings.plifCaption",
        "resultsExportStrings.contactMapButton",
        "resultsExportStrings.plifHeatmapButton",
        "resultsExportStrings.contactsFigureRouteNote",
        "resultsExportStrings.rmsdTitle",
        "resultsExportStrings.rmsdDescription",
        "resultsExportStrings.rmsdRefLabel",
        "resultsExportStrings.rmsdPosesLabel",
        "resultsExportStrings.rmsdButton",
        "resultsExportStrings.leTitle",
        "resultsExportStrings.leDescription",
        "resultsExportStrings.leAffinityLabel",
        "resultsExportStrings.leHeavyAtomsLabel",
        "resultsExportStrings.useBestButton",
        "resultsExportStrings.leButton",
        "resultsExportStrings.consensusTitle",
        "resultsExportStrings.consensusDescription",
        "resultsExportStrings.consensusHeaderColumn",
        "resultsExportStrings.consensusHeaderInclude",
        "resultsExportStrings.consensusHeaderDirection",
        "resultsExportStrings.consensusLowerOption",
        "resultsExportStrings.consensusHigherOption",
        "resultsExportStrings.consensusWeightsLabel",
        "resultsExportStrings.scoringLabel",
        "resultsExportStrings.consensusButton",
        "resultsExportStrings.consensusRouteNote",
        "resultsExportStrings.visualizeFormatLabel",
        "resultsExportStrings.poseFigureButton",
        "resultsExportStrings.figureRouteNote",
        "resultsExportStrings.poseFigureEmptyNote",
        "resultsExportStrings.downloadButton",
        "resultsExportStrings.ligand3dLoadButton",
        "resultsExportStrings.loadingLabel",
        "resultsExportStrings.ligand3dNote",
        "resultsExportStrings.ligand3dEmptyNote",
        "resultsExportStrings.ligand3dTitle",
        "resultsExportStrings.receptor3dEmptyNote",
        "resultsExportStrings.receptor3dTitle",
        "resultsExportStrings.exportRowsLabel",
        "resultsExportStrings.exportOptionPoses",
        "resultsExportStrings.exportOptionDockRows",
        "resultsExportStrings.exportFormatLabel",
        "resultsExportStrings.exportingLabel",
        "resultsExportStrings.exportButton",
        "resultsExportStrings.exportRouteTemplate",
        "resultsExportStrings.exportEmptyNote",
        "resultsExportStrings.artifactsCardTitle",
    ):
        assert pin in region, f"the lane lookup left the stage region: {pin}"

    # the machine VALUE stays machine — the two log placeholders, the
    # parser's own pose/cluster table headers, the contact and PLIF
    # columns, the consensus columns, the four sample payloads, the
    # figure/export format tokens, the weights example, the bare-route
    # spans, the report lines, and the digest-verified artifact lanes
    for machine_pin in (
        'placeholder="mode | affinity | dist from best mode"',
        'placeholder="CLUSTERING HISTOGRAM"',
        '["mode", "affinity", "rmsd_ub", "rmsd_lb"]',
        '"rank",',
        '"lowest_energy",',
        '"mean_energy",',
        '"num_in_cluster",',
        '"ligand_serial",',
        '"receptor_residue",',
        '"total",',
        "POSE_COLUMNS.map((column)",
        "SAMPLE_VINA_LOG",
        "SAMPLE_DLG_LOG",
        "SAMPLE_LIGAND_ATOMS_CSV",
        "SAMPLE_RECEPTOR_ATOMS_CSV",
        '(["PNG", "SVG", "TIFF", "JPEG"] as const)',
        '(["csv", "tsv", "xlsx"] as const)',
        'placeholder="e.g. 1, 1"',
        "SMILES",
        "POST /api/v1/docking/pose-rmsd",
        "POST /api/v1/docking/scoring/ligand-efficiency",
        "sha256 {posesFigure.sha256.slice(0, 16)}",
        "exportArtifact.sha256.slice(0, 16)",
        "{vinaResult.n_poses} poses parsed",
        "{dlgResult.summary.n_clusters} clusters",
        "{contactsResult.n_contacts} contacts within",
        "RMSD (\u00c5):",
        "kcal/mol per heavy atom",
        "{consensusResult.n_rows} rows",
        "dockingFigureFormat",
        'handleContactsFigure("contact-map")',
        'handleContactsFigure("plif-heatmap")',
        'value="vina-poses"',
        'value="dock-rows"',
        'workflow="docking"',
        "PoseScoresFigure",
        "PlifHeatmapFigure",
        "Molecule3D",
        "DOCKING_3D_BOND_NOTE",
        "handleParseLigandCsv",
        "handleParseReceptorCsv",
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"

    # the request vocabulary rides the backend's own parse/scoring/
    # contacts/figures/export shapes (the page's handler lanes serialize
    # the machine option names; the client serializes the wire keys —
    # and the export carries the route's own 5000-row cap mirrored
    # client-side)
    for request_pin in (
        "dockingApi.parseVina(vinaText)",
        "dockingApi.parseDlg(dlgText)",
        "dockingApi.contacts({",
        'dockingApi.dockingFigure("energy-distribution",',
        'dockingApi.dockingFigure("poses-vs-control",',
        "dockingApi.poseRmsd({",
        "dockingApi.ligandEfficiency(affinity, heavyAtoms)",
        "dockingApi.consensus({",
        "dockingApi.exportTable({",
        "TABLE_EXPORT_MAX_ROWS = 5000",
    ):
        assert request_pin in src, f"the request pin left: {request_pin}"
    client = _read(DOCKING_CLIENT)
    for wire_pin in (
        '"/api/v1/docking/parse/vina"',
        '"/api/v1/docking/parse/dlg"',
        '"/api/v1/docking/scoring/consensus"',
        "higher_is_better: options.higherIsBetter,",
        "affinity_kcal_mol: affinityKcalMol,",
        "num_heavy_atoms: numHeavyAtoms,",
        '"/api/v1/docking/scoring/ligand-efficiency"',
        "cutoff: options.cutoff,",
        '"/api/v1/docking/contacts"',
        "coords_ref: options.coordsRef.map(",
        '"/api/v1/docking/pose-rmsd"',
        "`/api/v1/docking/figures/${family}`",
        '"/api/v1/visualization/table"',
        "format: options.format,",
        "filename: options.filename,",
        'throw new Error("the export carries no rows");',
    ):
        assert wire_pin in client, f"the wire pin left: {wire_pin}"

    # the re-frozen-literal refusals — the pre-flight literals that moved
    # into the dictionary (the distinctive forms, scoped to the four
    # closing stages' region: the two log cards, the poses-vs-control
    # lane, the contacts card, the RMSD/efficiency/consensus cards, the
    # Visualize + Export stages' prose and the 3D lane)
    for refusal in (
        "Vina log",
        "Paste a Vina output log (or output PDBQT REMARKs)",
        "a log with no pose table is the route's honest 422",
        "Parse Vina log",
        '"Load sample"',
        "pose scores \u2014 affinity per mode (kcal/mol)",
        "Plot energy distribution",
        "the poses-vs-control ligand label",
        "control score (kcal/mol)",
        "control ligand / run id",
        "Plot poses vs control",
        "a ligand is \u201cbetter\u201d only when its best score is "
        "strictly lower",
        "AutoDock4 DLG log",
        "a run that stopped before clustering 422s honestly",
        "Parse DLG log",
        "Contact atoms (CSV)",
        "the parsed rows stay editable below",
        "Compute contacts + PLIF",
        "the interaction classes legend and the PLIF matrix are the "
        "backend's own",
        "Plot contact map",
        "Plot PLIF heatmap",
        "Compute pose RMSD",
        "every pose must carry the reference's atom count",
        "Ligand efficiency",
        "affinity \u00f7 heavy atoms",
        "Use best parsed affinity",
        "Compute ligand efficiency",
        "Consensus scoring",
        "lower is better",
        "higher is better",
        "weights (blank = none; must align with the columns)",
        "Score consensus",
        "Register pose figure",
        "one bar per parsed mode",
        "Export rows",
        "the backend's own 5000-row cap mirrored client-side",
        "the artifact downloads through the token-header lane",
        "Docking workflow artifacts",
        "Load the prepared ligand in 3D",
        "ball-and-stick, click an atom to inspect it",
        "never from a guessed structure",
        "paste ATOM/HETATM records",
        '"Ligand structure (3D)"',
        '"Receptor structure (3D)"',
        "the format is the page-level choice for every docking figure",
        "rendering\u2026",
        "parsing\u2026",
        "computing\u2026",
        "scoring\u2026",
        "exporting\u2026",
        "loading\u2026",
    ):
        assert refusal not in region, (
            f"the literal re-froze into the closing-stages region: {refusal}"
        )


def test_the_docking_results_export_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``dockingResultsExport`` branch with
    the identical flat key inventory (83 keys — 77 through the shared
    flat-line extractor plus the six digit-carrying 3D keys pinned
    directly against the source lines); the English values are the
    ride's pre-flight literals verbatim (the frozen anchors, the JSX
    entities normalized to the rendered characters); the Persian is a
    real translation with the machine tokens (Vina, AutoDock4, DLG,
    PDBQT, PLIF, RMSD, kcal/mol, CSV, CLUSTERING, REMARK, ATOM/HETATM,
    ContactAtomSpec, ligand_efficiency, consensus_breakdown, digest,
    422, §17, DOCK-4, POST /api/v1/...) kept Latin inside the Persian
    prose."""
    en_branch = _ts_branch(I18N / "en.ts", "dockingResultsExport")
    fa_branch = _ts_branch(I18N / "fa.ts", "dockingResultsExport")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 77

    # the six 3D keys carry digits in their names — the shared
    # flat-line extractor stops at ASCII letters, so they ride direct
    # source-line pins (both locales, the exact LIVE values)
    en_src = _read(I18N / "en.ts")
    fa_src = _read(I18N / "fa.ts")
    for line_pin in (
        'ligand3dTitle: "Ligand structure (3D)",',
        'receptor3dTitle: "Receptor structure (3D)",',
        'ligand3dLoadButton: "Load the prepared ligand in 3D",',
        'ligand3dNote: "the stage-2 ligand PDBQT artifact',
        'ligand3dEmptyNote: "The ligand 3D view draws only after',
        'receptor3dEmptyNote: "The receptor 3D view renders the pasted',
    ):
        assert line_pin in en_src, f"the English 3D line left: {line_pin}"
    for digit_key in (
        "ligand3dLoadButton",
        "ligand3dNote",
        "ligand3dEmptyNote",
        "ligand3dTitle",
        "receptor3dEmptyNote",
        "receptor3dTitle",
    ):
        fa_line = ""
        for candidate in fa_src.splitlines():
            if candidate.strip().startswith(f"{digit_key}: "):
                fa_line = candidate
                break
        assert fa_line != "", f"the Persian 3D key left: {digit_key}"
        assert any("\u0600" <= ch <= "\u06FF" for ch in fa_line), digit_key
    assert 'ligand3dTitle: "ساختارِ لیگاند (سه‌بعدی)",' in fa_src

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["vinaLogTitle"] == "Vina log"
    assert en_branch["parseVinaButton"] == "Parse Vina log"
    assert en_branch["parseDlgButton"] == "Parse DLG log"
    assert en_branch["loadSampleButton"] == "Load sample"
    assert en_branch["poseScoresCaption"] == (
        "pose scores \u2014 affinity per mode (kcal/mol)"
    )
    assert en_branch["contactsButton"] == "Compute contacts + PLIF"
    assert en_branch["contactMapButton"] == "Plot contact map"
    assert en_branch["plifHeatmapButton"] == "Plot PLIF heatmap"
    assert en_branch["rmsdButton"] == "Compute pose RMSD"
    assert en_branch["useBestButton"] == "Use best parsed affinity"
    assert en_branch["leButton"] == "Compute ligand efficiency"
    assert en_branch["posesControlButton"] == "Plot poses vs control"
    assert en_branch["dlgLogTitle"] == "AutoDock4 DLG log"
    assert en_branch["contactsTitle"] == "Contact atoms (CSV)"
    assert en_branch["cutoffLabel"] == "cutoff \u00c5 (0\u201320)"
    assert en_branch["consensusLowerOption"] == "lower is better"
    assert en_branch["consensusHigherOption"] == "higher is better"
    assert en_branch["consensusWeightsLabel"] == (
        "weights (blank = none; must align with the columns)"
    )
    assert en_branch["exportButton"] == "Export rows"
    assert en_branch["exportRouteTemplate"] == (
        "POST /api/v1/visualization/table \u2014 {0} rows \u00b7 the "
        "backend's own 5000-row cap mirrored client-side"
    )
    assert en_branch["artifactsCardTitle"] == "Docking workflow artifacts"

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    assert "Vina" in fa_branch["parseVinaButton"]
    assert "PDBQT" in fa_branch["vinaLogDescription"]
    assert "422" in fa_branch["vinaLogDescription"]
    assert "AutoDock4" in fa_branch["dlgLogTitle"]
    assert "CLUSTERING" in fa_branch["dlgLogDescription"]
    assert "422" in fa_branch["dlgLogDescription"]
    assert "CSV" in fa_branch["contactsTitle"]
    assert "ContactAtomSpec" in fa_branch["contactsDescription"]
    assert "kcal/mol" in fa_branch["poseScoresCaption"]
    assert "POST /api/v1/docking/figures/energy-distribution" in fa_branch["energyRouteNote"]
    assert "viz/docking_plots.py" in fa_branch["energyRouteNote"]
    assert "DOCK-4" in fa_branch["energyRouteNote"]
    assert "POST /api/v1/docking/figures/poses-vs-control" in fa_branch["posesControlRouteNote"]
    assert "R17" in fa_branch["posesControlRouteNote"]
    assert "POST /api/v1/docking/contacts" in fa_branch["contactsRouteNote"]
    assert "PLIF" in fa_branch["contactsRouteNote"]
    assert "PLIF" in fa_branch["plifCaption"]
    assert "POST /api/v1/docking/figures/contact-map" in fa_branch["contactsFigureRouteNote"]
    assert "plif-heatmap" in fa_branch["contactsFigureRouteNote"]
    assert "RMSD" in fa_branch["rmsdTitle"]
    assert "ligand_efficiency" in fa_branch["leDescription"]
    assert "kcal/mol" in fa_branch["leAffinityLabel"]
    assert "1\u2013500" in fa_branch["leHeavyAtomsLabel"]
    assert "consensus_breakdown" in fa_branch["consensusDescription"]
    assert "Vina" in fa_branch["consensusDescription"]
    assert "422" in fa_branch["consensusDescription"]
    assert "POST /api/v1/docking/scoring/consensus" in fa_branch["consensusRouteNote"]
    assert "POST /api/v1/artifacts/figure" in fa_branch["figureRouteNote"]
    assert "\u00a717" in fa_branch["figureRouteNote"]
    assert "Vina" in fa_branch["exportOptionPoses"]
    assert "POST /api/v1/visualization/table" in fa_branch["exportRouteTemplate"]
    assert "5000" in fa_branch["exportRouteTemplate"]
    assert "digest" in fa_branch["exportEmptyNote"]
    assert "\u00c5" in fa_branch["cutoffLabel"]
    assert "0\u201320" in fa_branch["cutoffLabel"]
    assert "{0}" in en_branch["exportRouteTemplate"]
    assert "{0}" in fa_branch["exportRouteTemplate"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key

    # one Persian anchor pinned literally (the parse button)
    assert fa_branch["parseVinaButton"] == "تجزیهٔ گزارشِ Vina"


def test_the_docking_results_export_ride_is_pinned() -> None:
    """The four closing stages lane's vitest twin carries the
    frozen-anchor, parse-drive, machine-payload, machine-headers,
    runtime-switch, Persian-from-start, error-path and data-guard
    assertions so the ride cannot silently regress to page-local
    literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "docking"
        / "__tests__"
        / "DockingResultsExport.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the machine
    # request payload, the machine headers and cells, the runtime
    # switch, the Persian drive, the data guards)
    for pin in (
        "en.dockingResultsExport.vinaLogTitle",
        "en.dockingResultsExport.vinaLogDescription",
        "en.dockingResultsExport.dlgLogTitle",
        "en.dockingResultsExport.parseVinaButton",
        "en.dockingResultsExport.parseDlgButton",
        "en.dockingResultsExport.loadSampleButton",
        "en.dockingResultsExport.figureFormatLabel",
        "en.dockingResultsExport.figuresFormatAria",
        "en.dockingResultsExport.energyButton",
        "en.dockingResultsExport.energyRouteNote",
        "en.dockingResultsExport.poseScoresCaption",
        "en.dockingResultsExport.contactsTitle",
        "en.dockingResultsExport.contactsDescription",
        "en.dockingResultsExport.contactsButton",
        "en.dockingResultsExport.rmsdTitle",
        "en.dockingResultsExport.useBestButton",
        "en.dockingResultsExport.consensusHeaderColumn",
        "en.dockingResultsExport.consensusLowerOption",
        "en.dockingResultsExport.consensusHigherOption",
        "en.dockingResultsExport.exportButton",
        "en.dockingResultsExport.exportRouteTemplate",
        "fa.dockingResultsExport.vinaLogTitle",
        "fa.dockingResultsExport.parseVinaButton",
        "fa.dockingResultsExport.contactsTitle",
        "fa.dockingResultsExport.consensusDescription",
        "fa.dockingResultsExport.posesControlRouteNote",
        "fa.dockingResultsExport.poseFigureButton",
        "fa.dockingResultsExport.ligand3dLoadButton",
        "fa.dockingResultsExport.exportButton",
        "fa.dockingResultsExport.artifactsCardTitle",
        "Object.keys(fa.dockingResultsExport)",
        '"mode | affinity | dist from best mode"',
        '"CLUSTERING HISTOGRAM"',
        '"rmsd_ub"',
        '"rmsd_lb"',
        "n_poses: 2,",
        "/2 poses parsed/",
        '"-6.3000"',
        '"1.8000"',
        '"SMILES"',
        '"POST /api/v1/docking/pose-rmsd"',
        '"POST /api/v1/docking/scoring/ligand-efficiency"',
        '"e.g. 1, 1"',
        '"the pasted log carries no pose table"',
        "VINA_PARSE",
        "dockingMocks.parseVina",
        "plotly-stub",
        'getSettingsStore().update({ language: "fa" })',
        'fa.stageVocabulary["molecular-docking"]["poses"].label',
        'fa.stageVocabulary["molecular-docking"]["visualize"].label',
        'fa.stageVocabulary["molecular-docking"]["export"].label',
        "renderAtStage",
        "gotoStage",
        "تجزیهٔ گزارشِ Vina",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
