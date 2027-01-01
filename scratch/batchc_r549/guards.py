# ---------------------------------------------------------------------------
# part27 Phase 6 (r549 — the Molecular Dynamics page-body's Load
# Topology/Trajectory stage lane, the thirty-rounds firing continuing):
# the stage's three source bodies — the seeded-demo generator lane
# (its five SuggestedValueInput/explanation fields, the seed paste,
# the flexible-residues selection), the inline coordinate stack (the
# textarea paste + the masses row), and the MD-5 real-file lane (the
# honest-degrade note, the topology/trajectory multipart pair, the
# session-trajectory line) — plus the `.xvg` series lane, the Load &
# validate / Load samples buttons, and the loaded-template prefix ride
# the live locale through the ``mdLoadTopology`` branch (32 keys) and
# the page ride (the stage region in MDPage.tsx, ~lines 2587-2811) are
# staged by this wave-3 agent for the main session's merge; the vitest
# twin ``MDLoadTopology.i18n.test.tsx`` is the runtime half of the
# verification layer.
#
# Staged for tests/test_frontend_i18n.py — the module constants _read,
# _ts_branch, SRC, I18N, FRONTEND already exist there, and the page
# constant MD_PAGE (defined by the r547 Inspect lane above) is reused
# as-is — no redefinition.


def _md_load_topology_region(src: str) -> str:
    """The stage-gated region of the Load Topology lane: from the JSX
    gate ``{stage === "load-topology-trajectory" && (`` to the next
    stage gate (``{stage === "validate" && (``) — the slice the
    region-scoped re-frozen-literal refusals police (phrases a
    page-level comment, the upload handler's own machine verdict, or
    a neighboring stage's prose legitimately carries stay out of
    scope; the full JSX gate form is the anchor so a flight comment
    naming the stage id never widens the slice)."""
    start = src.find('{stage === "load-topology-trajectory" && (')
    assert start != -1, "the load-topology-trajectory stage gate left the page"
    end = src.find('{stage === "validate" && (', start)
    assert end != -1, "the following stage gate left the page"
    return src[start:end]


def test_the_md_load_topology_lane_consumes_the_dictionary() -> None:
    """The Molecular Dynamics page renders its Load Topology/Trajectory
    stage — the trajectory-source card with its three-route
    description, the three source chips, the synthetic lane's five
    generator fields, the MD-5 file lane with its honest-degrade note
    and multipart pair, the inline coordinate stack with its masses
    paste, the `.xvg` series lane with its moving-average window, the
    stage-level buttons, and the loaded-template prefix — through the
    ``mdLoadTopology`` branch while every machine VALUE (the
    topology/trajectory formats, the QC vocabulary, the engine's own
    suggestion numbers and defaults, the sample pastes, the accept
    whitelists, the session id and counts) stays machine — a re-frozen
    English literal in the stage region is a red test."""
    src = _read(MD_PAGE)
    region = _md_load_topology_region(src)

    assert "useTranslation" in src, "the page left the binding"
    assert "t.mdLoadTopology" in src
    assert "loadStrings" in src, "the lane var left the page top"

    # the lookup render sites — one pin per key of the branch (32)
    for pin in (
        "loadStrings.title",
        "loadStrings.description",
        "loadStrings.sourceSyntheticLabel",
        "loadStrings.sourceInlineLabel",
        "loadStrings.sourceFileLabel",
        "loadStrings.framesLabel",
        "loadStrings.framesExplanation",
        "loadStrings.seedLabel",
        "loadStrings.residuesLabel",
        "loadStrings.residuesExplanation",
        "loadStrings.noiseLabel",
        "loadStrings.noiseExplanation",
        "loadStrings.driftLabel",
        "loadStrings.driftExplanation",
        "loadStrings.flexibleLabel",
        "loadStrings.flexiblePlaceholder",
        "loadStrings.fileNote",
        "loadStrings.topologyFileLabel",
        "loadStrings.topologyFileAria",
        "loadStrings.trajectoryFileLabel",
        "loadStrings.trajectoryFileAria",
        "loadStrings.uploadButton",
        "loadStrings.uploadBusyLabel",
        "loadStrings.uploadResultTemplate",
        "loadStrings.coordsPlaceholder",
        "loadStrings.massesLabel",
        "loadStrings.xvgLaneTitle",
        "loadStrings.windowLabel",
        "loadStrings.windowExplanation",
        "loadStrings.loadValidateButton",
        "loadStrings.loadSamplesButton",
        "loadStrings.loadedTemplate",
    ):
        assert pin in region, f"the lane lookup left the load stage: {pin}"

    # the machine VALUE stays machine — the accept whitelists, the
    # sample pastes, the suggestion arrays, the unit spans, and the
    # bound numeric-field plumbing
    for machine_pin in (
        'accept=".pdb,.gro,.psf,.tpr"',
        'accept=".xtc,.dcd,.trr,.pdb"',
        'placeholder="12.0 12.0 14.0 14.0 …"',
        'placeholder={"# GROMACS\\n@ s0 legend \\"RMSD\\"\\n0.0 0.05\\n…"}',
        "suggestions={[80, 200, 1000]}",
        "suggestions={[10, 12, 20]}",
        "suggestions={[0, 0.25, 1]}",
        "suggestions={[0, 0.05, 0.5]}",
        "suggestions={[1, 3, 5, 11, 21]}",
        'unit="Å"',
        'unit="rad"',
        "numericFieldValue(synFrames)",
        "numericFieldValue(synResidues)",
        "numericFieldValue(synNoise)",
        "numericFieldValue(synDrift)",
        "numericFieldValue(xvgWindow)",
        "value={synSeed}",
        "value={synFlexible}",
        "loadResult.trajectory_id",
        "loadResult.meta.n_frames",
        "loadResult.meta.n_atoms",
        "SAMPLE_COORDS",
        "SAMPLE_XVG",
        "SAMPLE_ENM_COORDS",
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"

    # the upload handler's own multipart call stays the request
    # vocabulary (it lives above the region in the component body)
    assert "mdApi.loadTrajectory({" in src, "the route call pin left"

    # the re-frozen-literal refusals — the pre-flight literals that
    # moved into the dictionary (the distinctive ones page-wide)
    for refusal in (
        '"Trajectory source"',
        "One trajectory source feeds every analysis lane",
        "pick the seeded demo to explore",
        "reads the seeded demo trajectory",
        "a blank line between frames",
        "own parsers stay the authority",
        '"Seeded demo trajectory"',
        '"Inline coordinate stack"',
        '"Trajectory file (MD-5)"',
        "Conformers the seeded generator emits",
        "alpha-helix with a flexible loop",
        "seed (0…2³¹−1)",
        "Chain length of the synthetic helix",
        "three backbone atoms per residue",
        "Per-atom Gaussian positional noise",
        "amplified on the flexible-loop residues",
        "Rigid-body rotation about z",
        "0 keeps the helix stationary",
        "flexible residues (optional",
        '"e.g. 4, 5, 6"',
        "decoded server-side by the OPTIONAL",
        "the honest 422 with the pip hint",
        "never a silent failure",
        "the probe rides /api/v1/system/diagnostics",
        '"loading…"',
        '"Load and analyze"',
        "session trajectory {loadResult",
        "re-analyze it via the file source",
        "blank line = next frame",
        "masses (optional",
        "The `.xvg` series lane",
        "stages four and six",
        "Centered moving average over the pasted series",
        "window 1 keeps the raw values",
        "Load & validate",
        "Load &amp; validate",
        "Load samples",
        "loaded: {loadedShape}",
    ):
        assert refusal not in region, f"the literal re-froze: {refusal}"

    # the region-scoped refusals — phrases the page-level MD-5 comment
    # (the upload handler's own prose above the region) or the
    # handler's machine verdict legitimately carry outside this slice,
    # so only this stage's re-freezes refuse
    for region_refusal in (
        "topology file",
        "trajectory file",
        "a multi-model .pdb",
        "topology + trajectory pair",
    ):
        assert region_refusal not in region, (
            f"the literal re-froze in the load stage: {region_refusal}"
        )


def test_the_md_load_topology_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``mdLoadTopology`` branch with the
    identical flat key inventory (32 keys); the English values are
    the pre-flight literals verbatim (the frozen anchors — the JSX
    entities normalized to the rendered characters); the Persian is
    a real translation with the machine tokens (POST
    /api/v1/md/synthetic, /analyze, /xvg, /load, the topology/
    trajectory formats .pdb / .gro / .psf / .tpr / .xtc / .dcd /
    .trr, MDAnalysis, 64 MiB, 415, 422, pip,
    /api/v1/system/diagnostics, MD-5, hbond / PLIF / CV, x y z,
    x/y/z, N, CA, C, Å, 0…2³¹−1) kept Latin inside the Persian prose,
    and every multi-slot template carries every positional placeholder
    in both locales."""
    en_branch = _ts_branch(I18N / "en.ts", "mdLoadTopology")
    fa_branch = _ts_branch(I18N / "fa.ts", "mdLoadTopology")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 32

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["title"] == "Trajectory source"
    assert en_branch["description"] == (
        "One trajectory source feeds every analysis lane below — pick the "
        "seeded demo to explore, an inline stack or `.xvg` paste for exact "
        "control, or a real trajectory file (MD-5). POST "
        "/api/v1/md/synthetic reads the seeded demo trajectory; POST "
        "/api/v1/md/analyze reads the inline `frames x atoms x 3` stack "
        "(one x/y/z triple per line, a blank line between frames); POST "
        "/api/v1/md/xvg reads the pasted `.xvg` text — the backend's own "
        "parsers stay the authority."
    )
    assert en_branch["sourceSyntheticLabel"] == "Seeded demo trajectory"
    assert en_branch["sourceInlineLabel"] == "Inline coordinate stack"
    assert en_branch["sourceFileLabel"] == "Trajectory file (MD-5)"
    assert en_branch["seedLabel"] == "seed (0…2³¹−1)"
    assert en_branch["flexibleLabel"] == (
        "flexible residues (optional, comma/space separated)"
    )
    assert en_branch["flexiblePlaceholder"] == "e.g. 4, 5, 6"
    assert en_branch["fileNote"] == (
        "POST /api/v1/md/load (MD-5): a multi-model .pdb alone, or an "
        ".xtc / .dcd / .trr WITH its topology file (.pdb / .gro / .psf / "
        ".tpr) — decoded server-side by the OPTIONAL MDAnalysis wheel (the "
        "datasets lane's own 64 MiB cap and the 415 whitelist rule). "
        "Without the wheel the lane answers the honest 422 with the pip "
        "hint — never a silent failure; the probe rides "
        "/api/v1/system/diagnostics."
    )
    assert en_branch["topologyFileAria"] == "the trajectory topology file"
    assert en_branch["trajectoryFileLabel"] == (
        "trajectory file (optional for a multi-model .pdb)"
    )
    assert en_branch["trajectoryFileAria"] == "the trajectory coordinate file"
    assert en_branch["uploadButton"] == "Load and analyze"
    assert en_branch["uploadBusyLabel"] == "loading…"
    assert en_branch["uploadResultTemplate"] == (
        "session trajectory {0} · {1} frame(s) · {2} atoms — the hbond / "
        "PLIF / CV lanes re-analyze it via the file source (stage four)"
    )
    assert en_branch["coordsPlaceholder"] == (
        "x y z\nx y z\n\n(blank line = next frame)"
    )
    assert en_branch["xvgLaneTitle"] == (
        "The `.xvg` series lane (stages four and six both read it)"
    )
    assert en_branch["loadValidateButton"] == "Load & validate"
    assert en_branch["loadSamplesButton"] == "Load samples"
    assert en_branch["loadedTemplate"] == "loaded: {0}"

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    for token in (
        "POST /api/v1/md/synthetic",
        "POST /api/v1/md/analyze",
        "POST /api/v1/md/xvg",
        "`frames x atoms x 3`",
        "x/y/z",
        "`.xvg`",
        "MD-5",
    ):
        assert token in fa_branch["description"], (
            f"the {token} token left the Persian description"
        )
    for token in (
        "POST /api/v1/md/load",
        "MD-5",
        ".pdb",
        ".xtc / .dcd / .trr",
        ".pdb / .gro / .psf / .tpr",
        "MDAnalysis",
        "64 MiB",
        "415",
        "422",
        "pip",
        "/api/v1/system/diagnostics",
    ):
        assert token in fa_branch["fileNote"], (
            f"the {token} token left the Persian file note"
        )
    assert "0…2³¹−1" in fa_branch["seedLabel"]
    assert "MD-5" in fa_branch["sourceFileLabel"]
    assert "N, CA, C" in fa_branch["residuesExplanation"]
    assert "Å" in fa_branch["noiseExplanation"]
    assert "z" in fa_branch["driftExplanation"]
    assert "4, 5, 6" in fa_branch["flexiblePlaceholder"]
    assert "hbond / PLIF / CV" in fa_branch["uploadResultTemplate"]
    assert "`.xvg`" in fa_branch["xvgLaneTitle"]
    assert "x y z" in fa_branch["coordsPlaceholder"]

    # every multi-slot template carries every positional placeholder in
    # BOTH locales (the Persian reorders freely around them)
    for key, slots in (
        ("uploadResultTemplate", 3),
        ("loadedTemplate", 1),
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

    # one Persian anchor pinned literally (the busy label)
    assert fa_branch["uploadBusyLabel"] == "در حالِ بارگیری…"


def test_the_md_load_topology_ride_is_pinned() -> None:
    """The MD Load Topology stage lane's vitest twin carries the
    frozen-anchor, source-chip, machine-default, shape-composition,
    Load-samples, multipart-payload, session-template, busy-label,
    runtime-switch, Persian-from-start, and data-guard assertions so
    the ride cannot silently regress to page-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "md"
        / "__tests__"
        / "MDLoadTopology.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on a
    # missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # machine payloads, the runtime switch, the Persian drive, the
    # data guards)
    for pin in (
        "en.mdLoadTopology.title",
        "en.mdLoadTopology.description",
        "en.mdLoadTopology.fileNote",
        "en.mdLoadTopology.sourceSyntheticLabel",
        "en.mdLoadTopology.sourceInlineLabel",
        "en.mdLoadTopology.sourceFileLabel",
        "en.mdLoadTopology.seedLabel",
        "en.mdLoadTopology.uploadResultTemplate",
        "en.mdLoadTopology.loadedTemplate",
        "fa.mdLoadTopology.title",
        "fa.mdLoadTopology.description",
        "fa.mdLoadTopology.fileNote",
        "fa.mdLoadTopology.seedLabel",
        "fa.mdLoadTopology.uploadBusyLabel",
        "Object.keys(fa.mdLoadTopology)",
        '".pdb,.gro,.psf,.tpr"',
        '".xtc,.dcd,.trr,.pdb"',
        '"12.0 12.0 14.0 14.0 …"',
        "'# GROMACS\\n@ s0 legend \"RMSD\"\\n0.0 0.05\\n…'",
        '"3 frames × 4 atoms × 3 coordinates"',
        '"the seeded demo trajectory — 80 frames over 12 residues '
        '(flexible: none)"',
        "mdtraj-1a2b3c4d5e6f",
        "options.topology",
        "options.trajectory",
        "choose a trajectory file first",
        "mdMocks.loadTrajectory",
        'getSettingsStore().update({ language: "fa" })',
        "renderAtStage",
        "gotoStage",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
