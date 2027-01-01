# ---------------------------------------------------------------------------
# part27 Phase 6 (r547 — the thirty-rounds firing continuing, the six pages'
# bodies wave) — the Molecular Dynamics page-body's Inspect stage lane's
# three i18n drift guards. The lane's dictionary branch (``mdInspect``,
# 44 keys) and the page ride (the stage region in MDPage.tsx, ~lines
# 3516-4177 — the biggest MD stage: the analysis-results inspection) are
# staged by this wave-1 agent for the main session's merge; the vitest
# twin ``MDInspect.i18n.test.tsx`` is the runtime half of the verification
# layer.
#
# Staged for tests/test_frontend_i18n.py — the module constants _read,
# _ts_branch, SRC, I18N, FRONTEND already exist there; the page constant
# is defined fresh below (no other MD lane has landed one yet).


MD_PAGE = SRC / "features" / "md" / "MDPage.tsx"


def _md_inspect_region(src: str) -> str:
    """The stage-gated region of the Inspect lane: from the JSX gate
    ``{stage === "inspect" && (`` to the next stage gate
    (``{stage === "visualize" && (``) — the slice the region-scoped
    re-frozen-literal refusals police (phrases a neighboring stage or
    a page-local figure component could legitimately carry stay out
    of scope; the full JSX gate form is the anchor so a flight
    comment naming the stage id never widens the slice)."""
    start = src.find('{stage === "inspect" && (')
    assert start != -1, "the inspect stage gate left the page"
    end = src.find('{stage === "visualize" && (', start)
    assert end != -1, "the following stage gate left the page"
    return src[start:end]


def test_the_md_inspect_lane_consumes_the_dictionary() -> None:
    """The Molecular Dynamics page renders its Inspect stage — the card
    title and description, the metric-bundle summary template with its
    first/last-suffixed row templates, the contact-map & PCA title with
    the unavailable fallback, the rmsf curve card with its note, the
    g(r) card's five-slot header with its normalization note, the
    dihedral card with its table headers, the `.xvg` stats card, the
    ANM card, the standalone-PCA card with its preview note and chart
    titles, the H-bond card's six-slot header with its zero-timeline
    note and pairs empty verdict, the PLIF census headers and
    honest-zero verdict, the CV card with its COLVAR reveal, the study
    block's title templates, and the pre-run pointer — through the
    ``mdInspect`` branch while every machine VALUE (the analysis
    names, the trajectory vocabulary, the metric keys, the counts,
    the cutoff numbers, the chart axis labels) stays machine — a
    re-frozen English literal in the stage region is a red test."""
    src = _read(MD_PAGE)
    region = _md_inspect_region(src)

    assert "useTranslation" in src, "the page left the binding"
    assert "t.mdInspect" in src
    assert "inspectStrings" in src, "the lane var left the page top"

    # the lookup render sites — one pin per key of the branch (44)
    for pin in (
        "inspectStrings.title",
        "inspectStrings.description",
        "inspectStrings.bundleSummaryTemplate",
        "inspectStrings.firstLastRowTemplate",
        "inspectStrings.lastRowTemplate",
        "inspectStrings.contactPcaTitle",
        "inspectStrings.pcaUnavailableFallback",
        "inspectStrings.rmsfCurveTitleTemplate",
        "inspectStrings.rmsfCurveNote",
        "inspectStrings.rdfTitleTemplate",
        "inspectStrings.rdfNote",
        "inspectStrings.dihedralTitleTemplate",
        "inspectStrings.dihedralAtomsHeader",
        "inspectStrings.dihedralFirstLastHeader",
        "inspectStrings.dihedralMinMaxHeader",
        "inspectStrings.xvgTitleTemplate",
        "inspectStrings.anmTitleTemplate",
        "inspectStrings.anmAtomHeader",
        "inspectStrings.anmFluctuationHeader",
        "inspectStrings.pcaTitleTemplate",
        "inspectStrings.pcaFrameHeader",
        "inspectStrings.pcaPreviewNoteTemplate",
        "inspectStrings.pcaProjectionTitle",
        "inspectStrings.pcaVarianceTitle",
        "inspectStrings.hbondTitleTemplate",
        "inspectStrings.hbondMeanMinMaxLabel",
        "inspectStrings.saltBridgeMeanLabel",
        "inspectStrings.donorHeader",
        "inspectStrings.acceptorHeader",
        "inspectStrings.framesHeader",
        "inspectStrings.occupancyHeader",
        "inspectStrings.hbondZeroNoteTemplate",
        "inspectStrings.hbondEmptyState",
        "inspectStrings.plifTitleTemplate",
        "inspectStrings.plifLigandHeader",
        "inspectStrings.plifProteinHeader",
        "inspectStrings.plifInteractionHeader",
        "inspectStrings.plifEmptyState",
        "inspectStrings.cvTitleTemplate",
        "inspectStrings.cvColvarSummary",
        "inspectStrings.studyTitleTemplate",
        "inspectStrings.studyRdfTitleTemplate",
        "inspectStrings.studyDihedralTitle",
        "inspectStrings.emptyState",
    ):
        assert pin in region, f"the lane lookup left the inspect stage: {pin}"

    # the machine VALUE stays machine — the backend's own metric keys
    # and the route-shaped composed lines ride verbatim
    for machine_pin in (
        "contact_map.n_pairs",
        "contact_map.strong_pairs",
        "contact_map.strong_pair_fraction",
        "pca.explained_variance_ratio[{i}]",
        "pca.method",
        "native_contact_fraction_last",
        "pca_explained_variance_ratio[{i}]",
        ">{key}</td>",
        ">mean</td>",
        ">std</td>",
        ">cv</td>",
        ">CV</th>",
        ">mean</th>",
        ">std</th>",
        ">min</th>",
        ">max</th>",
        ">rmsf_max</td>",
        "entries · max ",
        "pc{c + 1}",
        "{family}: {plifResult.totals[family]}/",
        "String(PREVIEW_ROWS)",
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"

    # the chart axis labels and the cutoff/value formatting stay machine
    for chart_pin in (
        'xLabel="atom"',
        'yLabel="rmsf"',
        'pointNoun="atom"',
        'yUnit="Å"',
        'xLabel="r (Å)"',
        'yLabel="g(r)"',
        'yLabel="fluctuation"',
        "formatValue(bundle.rdf.r_max)",
        "formatValue(hbondResult.distance_cutoff)",
        "formatValue(hbondResult.angle_cutoff)",
        "formatValue(hbondResult.salt_bridge_cutoff)",
        "formatValue(enmResult.cutoff)",
        "formatValue(enmResult.gamma)",
    ):
        assert chart_pin in region, f"the chart pin left: {chart_pin}"

    # the analysis names ride the page's own AnalysisKey union (the
    # backend's own lane ids, never localized), and the eight lanes'
    # route calls stay the request vocabulary
    assert (
        '"trajectory-metrics"\n  | "xvg-stats"\n  | "enm"\n  | "pca"\n'
        '  | "hbond"\n  | "plif"\n  | "cv"\n  | "study";' in src
    ), "the analysis-name union left the page"
    for route_pin in (
        "mdApi.analyze({",
        "mdApi.xvg({",
        "mdApi.enm({ coords, cutoff, gamma })",
        "mdApi.pca({",
        "mdApi.hbond({",
        "mdApi.plif({",
        "mdApi.cv({",
        "mdApi.study({",
    ):
        assert route_pin in src, f"the route call pin left: {route_pin}"

    # the re-frozen-literal refusals — the pre-flight literals that
    # moved into the dictionary (the distinctive ones page-wide)
    for refusal in (
        '"Analysis results"',
        "Every number below is the backend",
        "Nothing is client-side imputed",
        "metric bundle summary (",
        " first / last",
        "min / max",
        "native_contact_fraction last",
        "contact map &amp; PCA",
        "contact map & PCA",
        "unavailable for this trajectory",
        "RMSF per atom (",
        "carries N/CA/C",
        "flexible-loop amplification",
        "time-averaged over",
        "zero-distance pairs",
        "dihedral distributions — ",
        "torsion(s)",
        "per-frame series + histograms",
        "`.xvg` series — ",
        "Å · gamma",
        "trajectory PCA — ",
        "rows total",
        "projection — one marker per frame",
        "explained variance ratio per component",
        "H-bond / salt-bridge timeline — ",
        "hbond mean / min / max",
        "salt-bridge mean",
        " deg criterion",
        "answers a zero timeline",
        "the flat zero line is the verdict",
        "held a bond under the cutoffs",
        "ligand rows ×",
        " own PRINT output",
        "” · seed ",
        "frames averaged",
        "dihedral histograms (MD-4 include)",
        "run an analysis first (stage four)",
        '<th className="px-2 py-1 text-left font-medium">atoms</th>',
        '<th className="px-2 py-1 text-left font-medium">first / last (deg)</th>',
        '<th className="px-2 py-1 text-left font-medium">min / max</th>',
        '<th className="px-2 py-1 text-left font-medium">atom</th>',
        '<th className="px-2 py-1 text-left font-medium">fluctuation</th>',
        '<th className="px-2 py-1 text-left font-medium">frame</th>',
        '<th className="px-2 py-1 text-left font-medium">donor</th>',
        '<th className="px-2 py-1 text-left font-medium">acceptor</th>',
        '<th className="px-2 py-1 text-left font-medium">frames</th>',
        '<th className="px-2 py-1 text-left font-medium">occupancy</th>',
        '<th className="px-2 py-1 text-left font-medium">ligand row</th>',
        '<th className="px-2 py-1 text-left font-medium">protein row</th>',
        '<th className="px-2 py-1 text-left font-medium">interaction</th>',
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"

    # the region-scoped refusals — phrases a neighboring stage or a
    # page-local figure component could legitimately carry (the
    # select-analysis prose, the CvSeriesFigure caption, the Visualize
    # stage's export note, the page's own doc comment), so only this
    # stage's re-freezes refuse
    for region_refusal in (
        "finite-system normalization",
        "honest zero verdict",
        "CVs over",
        "carries every row",
        "ANM fluctuations — ",
    ):
        assert region_refusal not in region, (
            f"the literal re-froze in the inspect stage: {region_refusal}"
        )


def test_the_md_inspect_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mdInspect`` branch with the
    identical flat key inventory (44 keys); the English values are the
    pre-flight literals verbatim (the frozen anchors — the JSX
    entities normalized to the rendered characters); the Persian is a
    real translation with the machine tokens (RMSD, RMSF, Rg,
    native-contact, contact-map, PCA, ANM, g(r), r_max, `.xvg`,
    H-bond, salt-bridge, hbond, COLVAR, PLUMED, PRINT, CV, MD-4) kept
    Latin inside the Persian prose, and every multi-slot template
    carries every positional placeholder in both locales."""
    en_branch = _ts_branch(I18N / "en.ts", "mdInspect")
    fa_branch = _ts_branch(I18N / "fa.ts", "mdInspect")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 44

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["title"] == "Analysis results"
    assert en_branch["description"] == (
        "Every number below is the backend's own verdict — RMSD / RMSF / Rg / "
        "native-contact series, the contact-map occupancy summary, the PCA "
        "explained variance; the study lane adds its own summary block. "
        "Nothing is client-side imputed."
    )
    assert en_branch["bundleSummaryTemplate"] == "metric bundle summary ({0} lane)"
    assert en_branch["firstLastRowTemplate"] == "{0} first / last"
    assert en_branch["lastRowTemplate"] == "{0} last"
    assert en_branch["rdfTitleTemplate"] == (
        "g(r) — time-averaged over {0} frames · groups {1}/{2} atoms · "
        "{3} bins · r_max {4} Å"
    )
    assert en_branch["hbondTitleTemplate"] == (
        "H-bond / salt-bridge timeline — {0} lane · {1} frames × {2} atoms · "
        "cutoffs {3} Å / {4} deg / {5} Å"
    )
    assert en_branch["hbondZeroNoteTemplate"] == (
        "the engine honestly answers a zero timeline — no donor-acceptor "
        "pair satisfies the {0} Å / {1} deg criterion in any frame (the "
        "flat zero line is the verdict, never an error)"
    )
    assert en_branch["xvgTitleTemplate"] == "`.xvg` series — {0} · {1} points"
    assert en_branch["cvColvarSummary"] == (
        "the COLVAR text (PLUMED's own PRINT output)"
    )
    assert en_branch["studyTitleTemplate"] == "study “{0}” · seed {1}"
    assert en_branch["emptyState"] == "run an analysis first (stage four)"

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    for token in (
        "RMSD",
        "RMSF",
        "Rg",
        "native-contact",
        "contact-map",
        "PCA",
    ):
        assert token in fa_branch["description"], (
            f"the {token} token left the Persian description"
        )
    for token in ("g(r)", "r_max", "bins", "Å"):
        assert token in fa_branch["rdfTitleTemplate"], (
            f"the {token} token left the Persian rdf header"
        )
    for token in ("r_max", "g(r)"):
        assert token in fa_branch["rdfNote"], (
            f"the {token} token left the Persian rdf note"
        )
    assert "N/CA/C" in fa_branch["rmsfCurveNote"]
    assert "`.xvg`" in fa_branch["xvgTitleTemplate"]
    assert "ANM" in fa_branch["anmTitleTemplate"]
    for token in ("H-bond", "salt-bridge", "Å", "deg"):
        assert token in fa_branch["hbondTitleTemplate"], (
            f"the {token} token left the Persian hbond header"
        )
    assert "hbond" in fa_branch["hbondMeanMinMaxLabel"]
    assert "salt-bridge" in fa_branch["saltBridgeMeanLabel"]
    for token in ("COLVAR", "PLUMED", "PRINT"):
        assert token in fa_branch["cvColvarSummary"], (
            f"the {token} token left the Persian COLVAR summary"
        )
    assert "CV" in fa_branch["cvTitleTemplate"]
    assert "MD-4" in fa_branch["studyRdfTitleTemplate"]
    assert "MD-4" in fa_branch["studyDihedralTitle"]

    # every multi-slot template carries every positional placeholder in
    # BOTH locales (the Persian reorders freely around them)
    for key, slots in (
        ("bundleSummaryTemplate", 1),
        ("firstLastRowTemplate", 1),
        ("lastRowTemplate", 1),
        ("rmsfCurveTitleTemplate", 1),
        ("rdfTitleTemplate", 5),
        ("dihedralTitleTemplate", 1),
        ("xvgTitleTemplate", 2),
        ("anmTitleTemplate", 3),
        ("pcaTitleTemplate", 3),
        ("pcaPreviewNoteTemplate", 2),
        ("hbondTitleTemplate", 6),
        ("hbondZeroNoteTemplate", 2),
        ("plifTitleTemplate", 4),
        ("cvTitleTemplate", 4),
        ("studyTitleTemplate", 2),
        ("studyRdfTitleTemplate", 1),
    ):
        for index in range(slots):
            slot = "{" + str(index) + "}"
            assert slot in en_branch[key], f"the {slot} slot left the en {key}"
            assert slot in fa_branch[key], (
                f"the {slot} slot left the Persian {key}"
            )

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_md_inspect_ride_is_pinned() -> None:
    """The MD Inspect stage lane's vitest twin carries the frozen-anchor,
    pre-run-pointer, request-payload, machine-metric-key, honest-zero,
    runtime-switch, Persian-from-start, and data-guard assertions so
    the ride cannot silently regress to page-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "md"
        / "__tests__"
        / "MDInspect.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on a
    # missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # machine payloads, the runtime switch, the Persian drive, the
    # data guards)
    for pin in (
        "en.mdInspect.title",
        "en.mdInspect.description",
        "en.mdInspect.bundleSummaryTemplate",
        "en.mdInspect.firstLastRowTemplate",
        "en.mdInspect.rdfTitleTemplate",
        "en.mdInspect.hbondTitleTemplate",
        "en.mdInspect.hbondZeroNoteTemplate",
        "en.mdInspect.pcaUnavailableFallback",
        "en.mdInspect.cvColvarSummary",
        "en.mdInspect.emptyState",
        "fa.mdInspect.bundleSummaryTemplate",
        "fa.mdInspect.rmsfCurveTitleTemplate",
        "fa.mdInspect.rdfTitleTemplate",
        "fa.mdInspect.pcaUnavailableFallback",
        "fa.mdInspect.emptyState",
        "Object.keys(fa.mdInspect)",
        "contact_map.n_pairs",
        "pca.explained_variance_ratio[0]",
        "ionic: 6/6 frames",
        "1.5000 / 1 / 2",
        "6 entries · max 3",
        "0-1-2-3",
        "Backbone RMSD",
        "rmsf versus atom",
        "the trajectory's PC1 versus PC2 projection scatter",
        'getSettingsStore().update({ language: "fa" })',
        "renderAtStage",
        "gotoStage",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
