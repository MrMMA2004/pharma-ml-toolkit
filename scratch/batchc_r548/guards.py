# ---------------------------------------------------------------------------
# part27 Phase 6 (r548 — the thirty-rounds firing continuing, the
# Molecular Dynamics page-body's Select Analysis stage lane, the page's
# second lane): the stage's configuration chrome — the analysis catalog
# card (title, GET /api/v1/md/catalog description, loading state, the
# eight analysis-selection buttons), the enm/pca/study configuration
# bodies, the MD-1 H-bond / salt-bridge selections card, the MD-2 PLIF
# card, the MD-3 CV declarations card, and the MD-4 structure-selections
# card (93 keys) and the page ride (the stage region in MDPage.tsx,
# ~lines 2879-3431) are staged by this wave-2 agent for the main
# session's merge; the vitest twin ``MDSelectAnalysis.i18n.test.tsx`` is
# the runtime half of the verification layer.
#
# Staged for tests/test_frontend_i18n.py — the module constants _read,
# _ts_branch, SRC, I18N, FRONTEND already exist there, and the page
# constant MD_PAGE (defined by the r547 Inspect lane below) is reused
# as-is — no redefinition.


def _md_select_analysis_region(src: str) -> str:
    """The stage-gated region of the Select Analysis lane: from the
    JSX gate ``{stage === "select-analysis" && (`` to the next stage
    gate (``{stage === "execute" && (``) — the slice the
    region-scoped re-frozen-literal refusals police (phrases a
    neighboring stage, a page-level doc comment, a machine error
    string, or an in-region JSX comment legitimately carries stay out
    of scope; the full JSX gate form is the anchor so a flight comment
    naming the stage id never widens the slice)."""
    start = src.find('{stage === "select-analysis" && (')
    assert start != -1, "the select-analysis stage gate left the page"
    end = src.find('{stage === "execute" && (', start)
    assert end != -1, "the following stage gate left the page"
    return src[start:end]


def test_the_md_select_analysis_lane_consumes_the_dictionary() -> None:
    """The Molecular Dynamics page renders its Select Analysis stage
    — the analysis catalog card with its eight selection buttons, the
    enm/pca/study configuration bodies, the H-bond / salt-bridge
    selections card with its cutoff fields, the PLIF typed-selection
    card, the CV declarations card, and the MD-4 structure-selections
    card — through the ``mdSelectAnalysis`` branch while every machine
    VALUE (the analysis names, the catalog's own group/routes/backend
    rows, the trajectory vocabulary, the request keys, the JSON spec
    example, the backend error strings) stays machine — a re-frozen
    English literal in the stage region is a red test."""
    src = _read(MD_PAGE)
    region = _md_select_analysis_region(src)

    assert "useTranslation" in src, "the page left the binding"
    assert "t.mdSelectAnalysis" in src
    assert "analysisStrings" in src, "the lane var left the page top"

    # the lookup render sites — one pin per key of the branch (93)
    for pin in (
        "analysisStrings.catalogTitle",
        "analysisStrings.catalogDescription",
        "analysisStrings.catalogLoading",
        "analysisStrings.analysisTrajectoryMetricsLabel",
        "analysisStrings.analysisXvgStatsLabel",
        "analysisStrings.analysisEnmLabel",
        "analysisStrings.analysisPcaLabel",
        "analysisStrings.analysisHbondLabel",
        "analysisStrings.analysisPlifLabel",
        "analysisStrings.analysisCvLabel",
        "analysisStrings.analysisStudyLabel",
        "analysisStrings.enmCoordsPlaceholder",
        "analysisStrings.enmCutoffLabel",
        "analysisStrings.enmCutoffExplanation",
        "analysisStrings.enmGammaLabel",
        "analysisStrings.enmGammaExplanation",
        "analysisStrings.pcaComponentsLabel",
        "analysisStrings.pcaComponentsExplanation",
        "analysisStrings.studyTitleLabel",
        "analysisStrings.studyModeJobLabel",
        "analysisStrings.studyModeSyncLabel",
        "analysisStrings.hbondCardTitle",
        "analysisStrings.hbondCardDescription",
        "analysisStrings.hbondTimelineCheckLabel",
        "analysisStrings.hbondTimelineCheckAria",
        "analysisStrings.saltTimelineCheckLabel",
        "analysisStrings.saltTimelineCheckAria",
        "analysisStrings.hbondDonorsLabel",
        "analysisStrings.hbondDonorsAria",
        "analysisStrings.hbondDonorsPlaceholder",
        "analysisStrings.hbondAcceptorsLabel",
        "analysisStrings.hbondAcceptorsAria",
        "analysisStrings.hbondAcceptorsPlaceholder",
        "analysisStrings.saltPositiveLabel",
        "analysisStrings.saltPositiveAria",
        "analysisStrings.saltPositivePlaceholder",
        "analysisStrings.saltNegativeLabel",
        "analysisStrings.saltNegativeAria",
        "analysisStrings.saltNegativePlaceholder",
        "analysisStrings.hbondDistanceCutoffLabel",
        "analysisStrings.hbondDistanceCutoffExplanation",
        "analysisStrings.hbondAngleCutoffLabel",
        "analysisStrings.hbondAngleCutoffExplanation",
        "analysisStrings.saltCutoffLabel",
        "analysisStrings.saltCutoffExplanation",
        "analysisStrings.hbondDemoButton",
        "analysisStrings.hbondDemoNote",
        "analysisStrings.hbondUncheckedNote",
        "analysisStrings.plifCardTitle",
        "analysisStrings.plifCardDescription",
        "analysisStrings.plifLigandLabel",
        "analysisStrings.plifLigandAria",
        "analysisStrings.plifLigandPlaceholder",
        "analysisStrings.plifProteinLabel",
        "analysisStrings.plifProteinAria",
        "analysisStrings.plifProteinPlaceholder",
        "analysisStrings.plifDemoButton",
        "analysisStrings.plifDemoNote",
        "analysisStrings.plifAnswerNote",
        "analysisStrings.cvCardTitle",
        "analysisStrings.cvDescriptionLead",
        "analysisStrings.cvDescriptionMid",
        "analysisStrings.cvDescriptionTail",
        "analysisStrings.cvModePlumedLabel",
        "analysisStrings.cvModeStructuredLabel",
        "analysisStrings.cvDefinitionsAria",
        "analysisStrings.cvDefinitionsPlaceholder",
        "analysisStrings.cvSpecsAria",
        "analysisStrings.cvDemoButton",
        "analysisStrings.cvDemoNote",
        "analysisStrings.structureCardTitle",
        "analysisStrings.structureDescriptionLead",
        "analysisStrings.structureDescriptionMid1",
        "analysisStrings.structureDescriptionMid2",
        "analysisStrings.structureDescriptionMid3",
        "analysisStrings.structureDescriptionTail",
        "analysisStrings.rdfIncludeCheckLabel",
        "analysisStrings.rdfIncludeCheckAria",
        "analysisStrings.dihedralsIncludeCheckLabel",
        "analysisStrings.dihedralsIncludeCheckAria",
        "analysisStrings.rdfGroupALabel",
        "analysisStrings.rdfGroupAAria",
        "analysisStrings.rdfGroupBLabel",
        "analysisStrings.rdfGroupBAria",
        "analysisStrings.rdfRMaxLabel",
        "analysisStrings.rdfRMaxExplanation",
        "analysisStrings.rdfBinsLabel",
        "analysisStrings.rdfBinsExplanation",
        "analysisStrings.dihedralBinsLabel",
        "analysisStrings.dihedralBinsExplanation",
        "analysisStrings.dihedralQuadruplesLabel",
        "analysisStrings.dihedralQuadruplesAria",
        "analysisStrings.rdfNormalizationNote",
    ):
        assert pin in region, f"the lane lookup left the select-analysis stage: {pin}"

    # the machine VALUE stays machine — the catalog's own column names
    # (the response's own JSON keys), the two code-interleaved
    # descriptions' machine request tokens, and the pure-value
    # placeholders ride verbatim
    for machine_pin in (
        '<th className="px-2 py-1 text-left font-medium">group</th>',
        '<th className="px-2 py-1 text-left font-medium">routes</th>',
        '<th className="px-2 py-1 text-left font-medium">backend</th>',
        "<code>md/cv</code>",
        "<code>plumed.dat</code>",
        "<code>include</code>",
        "<code>rdf</code>",
        "<code>radial_distribution_function</code>",
        "<code>dihedrals</code>",
        "placeholder={'[{\"name\": \"d\", \"action\": \"DISTANCE\", \"atoms\": [0, 1]}]'}",
        'placeholder={"0, 1, 2, 3"}',
        'analysisKey === "trajectory-metrics" || analysisKey === "study"',
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"

    # the stage's own machine selections feed the requests verbatim
    # (the fixture loaders' own values, the engine's own cutoff
    # constants) — page-level state, never localized
    for state_pin in (
        'setHbondDonorsText("0:1, 3:4")',
        'setPlifLigandText("0:HBD, 1:PI, 4:POS, 6:HYD")',
        "String(HBOND_DISTANCE_CUTOFF)",
    ):
        assert state_pin in src, f"the machine state pin left: {state_pin}"

    # the re-frozen-literal refusals — the pre-flight literals that
    # moved into the dictionary (the distinctive ones page-wide)
    for refusal in (
        '"Analysis catalog"',
        "loading the catalog…",
        "Trajectory metrics (RMSD/RMSF/Rg/Q/PCA)",
        "`.xvg` series stats + moving average",
        "Elastic-network ANM fluctuations",
        "Standalone trajectory PCA",
        "H-bond / salt-bridge timeline (interactions)",
        "Protein–ligand interaction fingerprint (PLIF)",
        "Collective variables (PLUMED-style)",
        "Full study job (metrics + 2 figure artifacts)",
        "one x y z triple per line (a single frame)",
        "Cα pairs within this distance",
        "Uniform network spring constant",
        "kT/γ units",
        "Components projected from the coordinate covariance",
        "Managed job (default)",
        "Synchronous",
        "the REAL `gmx hbond`",
        "charged-atom lists for the salt lane",
        "Maximum donor–acceptor distance",
        "donor–H···acceptor angle",
        "4 Å is the classic criterion",
        "Load the MD-1 demo fixture",
        "Load the MD-2 demo fixture",
        "Load the MD-3 demo fixture",
        "fail-first fixture rides the inline source",
        "expected timeline [2, 2, 2, 1, 1, 1]",
        "sends an empty selection",
        "ProLIF-style typed-geometry",
        "frames-with-any totals",
        "1-based PLUMED atom numbering",
        "PLUMED definitions paste (1-based)",
        "Structured specs JSON (0-based)",
        "label: ACTION KEY=VALUE ... (one per line)",
        "radius-of-gyration CV over the seeded demo stack",
        "Structure selections (g(r) + dihedrals)",
        "time-averaged g(r) curve over two atom groups",
        "zero-distance self pairs honestly included",
        "praxeolitic dihedral engine",
        "regression clause",
        "Outer radius of the g(r) shells",
        "−180°…180° torsion range",
        "dihedral quadruples — one per line (four indices each)",
        "V_sphere/V_box",
        "ideal-gas level",
        "finite-system convention",
        "group A (indices)",
        "group B (indices)",
        "e.g. 0:1, 3:4",
        "e.g. 2, 5",
        "e.g. 6",
        "e.g. 7",
        "the H-bond donor pairs",
        "the H-bond acceptor indices",
        "the salt-bridge positive charged-atom indices",
        "the salt-bridge negative charged-atom indices",
        "positive charged atoms (the salt lane)",
        "negative charged atoms (the salt lane)",
        "g(r) curve (rdf)",
        "dihedral distributions",
        "36 bins gives 10° per bin",
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"

    # the region-scoped refusals — phrases a neighboring stage, a
    # page-level doc comment, or a machine error string legitimately
    # carries (the page-top catalog comment's "six groups", the donors
    # parser's machine "donor:hydrogen"/"the donor pairs" errors, the
    # validate stage's own 422 prose, the r_max bound error, the
    # inspect stage's machine chart annotation, the parser comment's
    # PCA scatter prose, the comma/space grammar comments) — so only
    # this stage's re-freezes refuse
    for region_refusal in (
        "six groups, each row naming",
        "comma/space separated",
        "H-bond timeline",
        "honest 422s",
        "surfaced verbatim",
        "g(r) r_max",
        "donor:hydrogen",
        "donor≠hydrogen rule",
        "the PC1 × PC2 scatter needs at least two",
    ):
        assert region_refusal not in region, (
            f"the literal re-froze in the select-analysis stage: {region_refusal}"
        )


def test_the_md_select_analysis_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mdSelectAnalysis`` branch with the
    identical flat key inventory (93 keys — 90 letter-keyed entries the
    flat parser reads, plus the three digit-keyed structure-description
    segments pinned as raw lines); the English values are the
    pre-flight literals verbatim (the frozen anchors — the JSX
    entities normalized to the rendered characters, the two
    code-interleaved descriptions split around their machine ``<code>``
    tokens with each segment's own leading/trailing spaces); the
    Persian is a real translation with the machine tokens (the
    analysis names, the route paths, gmx hbond, gmx rdf, donor:hydrogen,
    index:TYPE, HBD/HBA/HYD/POS/NEG/PI, PLUMED, CV, g(r), r_max, Cα,
    kT/γ, praxeolitic, MD-1/MD-2/MD-3/MD-4, V_sphere/V_box, CVTable,
    COLVAR, PRINT) kept Latin inside the Persian prose."""
    en_branch = _ts_branch(I18N / "en.ts", "mdSelectAnalysis")
    fa_branch = _ts_branch(I18N / "fa.ts", "mdSelectAnalysis")

    # the flat parser's letter-only key pattern drops the three
    # digit-keyed structure-description segments (Mid1/Mid2/Mid3) —
    # 90 letter-keyed entries stand, identical in both locales
    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 90

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["catalogTitle"] == "Analysis catalog"
    assert en_branch["catalogDescription"] == (
        "GET /api/v1/md/catalog — six groups, each row naming the backend "
        "functions it wraps; the selection below only picks which of THOSE "
        "routes the Execute stage calls."
    )
    assert en_branch["catalogLoading"] == "loading the catalog…"
    assert en_branch["analysisTrajectoryMetricsLabel"] == (
        "Trajectory metrics (RMSD/RMSF/Rg/Q/PCA)"
    )
    assert en_branch["analysisXvgStatsLabel"] == (
        "`.xvg` series stats + moving average"
    )
    assert en_branch["hbondCardDescription"] == (
        "POST /api/v1/md/hbond — the REAL `gmx hbond` criterion (the "
        "donor–acceptor distance + the angle at the hydrogen) per frame over "
        "the SAME trajectory source stage one loaded: the donor pairs as "
        "`donor:hydrogen`, the acceptor indices, the charged-atom lists for "
        "the salt lane (both or neither), and the three cutoffs at the "
        "engine's own defaults. The index ranges and the donor≠hydrogen "
        "rule stay the engine's own honest 422s — surfaced verbatim."
    )
    assert en_branch["hbondDemoNote"] == (
        "the roadmap's fail-first fixture rides the inline source: six "
        "frames of eight atoms — the persistent triple (0/1/2), the "
        "decaying triple (3/4/5), the salt pair (6/7); expected timeline "
        "[2, 2, 2, 1, 1, 1]"
    )
    assert en_branch["studyTitleLabel"] == "title"
    assert en_branch["studyModeJobLabel"] == "Managed job (default)"
    assert en_branch["studyModeSyncLabel"] == "Synchronous"
    assert en_branch["cvDescriptionLead"] == "POST /api/v1/md/cv — the REAL "
    assert en_branch["cvDescriptionMid"] == (
        " engine over the SAME trajectory source stage one loaded: the CVs "
        "come EITHER as a pasted "
    )
    assert en_branch["structureDescriptionLead"] == "MD-4 — the "
    assert en_branch["structureDescriptionTail"] == (
        " the per-dihedral series + histogram (the REAL praxeolitic "
        "dihedral engine). Both unchecked keeps the answer byte-identical "
        "to the pre-MD-4 bundle — the roadmap's own regression clause."
    )
    assert en_branch["rdfRMaxLabel"] == "g(r) r_max"
    assert en_branch["dihedralBinsExplanation"] == (
        "Histogram bins over the −180°…180° torsion range; 36 bins gives "
        "10° per bin."
    )

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    assert "GET /api/v1/md/catalog" in fa_branch["catalogDescription"]
    assert "RMSD/RMSF/Rg/Q/PCA" in fa_branch["analysisTrajectoryMetricsLabel"]
    assert "`.xvg`" in fa_branch["analysisXvgStatsLabel"]
    assert "ANM" in fa_branch["analysisEnmLabel"]
    assert "PCA" in fa_branch["analysisPcaLabel"]
    assert "PLIF" in fa_branch["analysisPlifLabel"]
    assert "PLUMED" in fa_branch["analysisCvLabel"]
    for token in ("POST /api/v1/md/hbond", "gmx hbond", "donor:hydrogen"):
        assert token in fa_branch["hbondCardDescription"], (
            f"the {token} token left the Persian hbond description"
        )
    assert "H-bond" in fa_branch["hbondTimelineCheckLabel"]
    assert "salt-bridge" in fa_branch["saltTimelineCheckLabel"]
    assert "donor:hydrogen" in fa_branch["hbondDonorsLabel"]
    assert "gmx hbond" in fa_branch["hbondDistanceCutoffExplanation"]
    assert "HBD/HBA/HYD/POS/NEG/PI" in fa_branch["plifCardDescription"]
    assert "index:TYPE" in fa_branch["plifLigandLabel"]
    assert "0:HBD" in fa_branch["plifLigandPlaceholder"]
    assert "PLUMED" in fa_branch["cvCardTitle"]
    assert "POST /api/v1/md/cv" in fa_branch["cvDescriptionLead"]
    assert "PLUMED" in fa_branch["cvModePlumedLabel"]
    assert "JSON" in fa_branch["cvModeStructuredLabel"]
    assert "label: ACTION KEY=VALUE" in fa_branch["cvDefinitionsPlaceholder"]
    assert "CVTable" in fa_branch["cvDemoNote"]
    assert "COLVAR" in fa_branch["cvDemoNote"]
    assert "g(r)" in fa_branch["structureCardTitle"]
    assert "dihedrals" in fa_branch["structureCardTitle"]
    assert "MD-4" in fa_branch["structureDescriptionLead"]
    assert "praxeolitic" in fa_branch["structureDescriptionTail"]
    assert "MD-4" in fa_branch["structureDescriptionTail"]
    assert "r_max" in fa_branch["rdfRMaxLabel"]
    assert "r_max" in fa_branch["rdfBinsExplanation"]
    for token in ("r_max", "V_sphere/V_box"):
        assert token in fa_branch["rdfNormalizationNote"], (
            f"the {token} token left the Persian normalization note"
        )
    assert "ProDy" in fa_branch["enmCutoffExplanation"]
    assert "kT/γ" in fa_branch["enmGammaExplanation"]
    assert "PC1 × PC2" in fa_branch["pcaComponentsExplanation"]
    assert "[2, 2, 2, 1, 1, 1]" in fa_branch["hbondDemoNote"]
    assert "H-bond" in fa_branch["hbondDonorsAria"]
    assert "salt-bridge" in fa_branch["saltPositiveAria"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key

    # the three digit-keyed segments the flat parser drops: the EN raw
    # lines pinned verbatim (the segments around the machine <code>
    # tokens); the FA keys present with the route path Latin inside
    for raw_pin in (
        '    structureDescriptionMid1: " selections on POST /api/v1/md/analyze (and the study job): ",',
        '    structureDescriptionMid2: " adds the time-averaged g(r) curve over two atom groups (the REAL",',
        '    structureDescriptionMid3: " engine; the groups may overlap — a self g(r) is the gmx rdf default, its zero-distance self pairs honestly included),",',
    ):
        assert raw_pin in _read(I18N / "en.ts"), raw_pin
    fa_raw = _read(I18N / "fa.ts")
    assert '    structureDescriptionMid1: " رویِ POST /api/v1/md/analyze (و کارِ مطالعه): ",' in fa_raw
    assert '    structureDescriptionMid2: " منحنیِ g(r)' in fa_raw
    assert '    structureDescriptionMid3: "؛' in fa_raw


def test_the_md_select_analysis_ride_is_pinned() -> None:
    """The MD Select Analysis stage lane's vitest twin carries the
    frozen-anchor, catalog-row, loading/error-state, machine-selection,
    request-payload, runtime-switch, Persian-from-start, and
    data-guard assertions so the ride cannot silently regress to
    page-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "md"
        / "__tests__"
        / "MDSelectAnalysis.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on a
    # missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # machine payloads, the runtime switch, the Persian drive, the
    # data guards)
    for pin in (
        "en.mdSelectAnalysis.catalogTitle",
        "en.mdSelectAnalysis.catalogDescription",
        "en.mdSelectAnalysis.hbondCardDescription",
        "en.mdSelectAnalysis.structureDescriptionLead",
        "en.mdSelectAnalysis.hbondDemoNote",
        "fa.mdSelectAnalysis.catalogTitle",
        "fa.mdSelectAnalysis.hbondDonorsLabel",
        "fa.mdSelectAnalysis.rdfBinsLabel",
        "fa.mdSelectAnalysis.hbondUncheckedNote",
        "Object.keys(fa.mdSelectAnalysis)",
        "toHaveLength(93)",
        "the catalog route refused the GET",
        '[{"name": "d", "action": "DISTANCE", "atoms": [0, 1]}]',
        "0:1, 3:4",
        "12.045, 1.209, 1.542",
        '["rdf", "dihedrals"]',
        "trajectory",
        "pharmaml.md.trajectory + pharmaml.md.metrics",
        'getSettingsStore().update({ language: "fa" })',
        'fa.stageVocabulary["molecular-dynamics"]["select-analysis"]',
        "renderAtStage",
        "gotoStage",
        "mdMocks.hbond",
        "mdMocks.enm",
        "mdMocks.analyze",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
