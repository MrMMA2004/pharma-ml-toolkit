# part27 Phase 6 (r584 — the aria/placeholder long tail, the
# thirty-rounds firing r562-r591) — the guards for the Docking page's
# tail lane: the two binding-site sr-only aria rides
# (``dockingBindingSiteGrid``: gridProvenanceAria,
# autoGridSourceAria) and the consensus-weights placeholder ride
# (``dockingResultsExport``: consensusWeightsPlaceholder — the
# auditTrail "e.g." precedent: the prose rode, the "1, 1" VALUE
# tokens stay machine).
#
# PURE APPEND to tests/test_frontend_i18n.py — the module constants
# _read, _ts_branch, SRC, I18N, FRONTEND, DOCKING_PAGE already exist
# there (DOCKING_PAGE defined by the r544 lane); nothing below
# redefines any of them. The tail's rides live in TWO stage-gated
# regions (the Define Binding Site/Grid stage and the Analyze
# Interactions stage), so this lane defines its own two-slice region
# helper; the six MACHINE placeholder adjudications are pinned
# page-wide (each literal is unique in the page source).


def _docking_tail_regions(src: str) -> str:
    """The two stage-gated regions the r584 tail lane rides: the
    Define Binding Site/Grid stage (``{stage === "binding-site-grid"
    && (`` to the engine gate) and the Analyze Interactions stage
    (the interactions gate to the visualize gate) — the slices the
    region-scoped re-frozen-literal refusals police."""
    slices: list[str] = []
    for start_gate, end_gate in (
        ('{stage === "binding-site-grid" && (', '{stage === "engine" && ('),
        ('{stage === "interactions" && (', '{stage === "visualize" && ('),
    ):
        start = src.find(start_gate)
        assert start != -1, f"the stage gate left the page: {start_gate}"
        end = src.find(end_gate, start)
        assert end != -1, f"the following stage gate left the page: {end_gate}"
        slices.append(src[start:end])
    return "\n".join(slices)


def test_the_docking_tail_lane_consumes_the_dictionary() -> None:
    """The Docking page's residual aria/placeholder tail rides the
    live locale — the binding-site stage's two sr-only arias (the
    provenance readout's paragraph and the auto-grid picker's
    radiogroup) through the ``dockingBindingSiteGrid`` branch, and
    the consensus-weights input's "e.g." placeholder through the
    ``dockingResultsExport`` branch — while the tail's six VALUE
    placeholders stay machine (the ethanol name example, the PDBQT
    payload, the chain example, the residue-selection example, the
    Vina table-header line, and the DLG section line) — a re-frozen
    English literal in the two ridden regions, or a localized VALUE
    placeholder page-wide, is a red test."""
    src = _read(DOCKING_PAGE)
    regions = _docking_tail_regions(src)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.dockingBindingSiteGrid" in src
    assert "bindingSiteStrings" in src, "the lane var left the page top"
    assert "t.dockingResultsExport" in src
    assert "resultsExportStrings" in src

    # the lookup render sites — one pin per new key of the lane
    for pin in (
        "bindingSiteStrings.gridProvenanceAria",
        "bindingSiteStrings.autoGridSourceAria",
        "resultsExportStrings.consensusWeightsPlaceholder",
    ):
        assert pin in regions, f"the tail lookup left the ridden regions: {pin}"

    # the re-frozen-literal refusals — the pre-flight literals that
    # moved into the dictionary (scoped to the lane's two regions)
    for refusal in (
        'aria-label="grid provenance"',
        'aria-label="auto grid source"',
        'placeholder="e.g. 1, 1"',
    ):
        assert refusal not in regions, f"the literal re-froze: {refusal}"

    # the machine VALUE stays machine — the tail's six VALUE
    # placeholder adjudications, pinned page-wide (each literal is
    # unique in the page source; the r544/r545/r547 lane guards pin
    # them in their own stage regions too)
    for machine_pin in (
        'placeholder="ethanol"',
        'placeholder="REMARK  Name = receptor&#10;ATOM      1  CA  ALA A   1 ..."',
        'placeholder="A"',
        'placeholder="A:972, A:976, A:992"',
        'placeholder="mode | affinity | dist from best mode"',
        'placeholder="CLUSTERING HISTOGRAM"',
    ):
        assert machine_pin in src, f"the machine pin left: {machine_pin}"


def test_the_docking_tail_branches_are_bilingual() -> None:
    """Both dictionaries carry the r584 tail's three new keys inside
    their existing branches with the identical flat key inventories
    (``dockingBindingSiteGrid`` grows 48 to 50; ``dockingResultsExport``
    grows 77 to 78 flat); the English values are the page's pre-flight
    literals verbatim; the Persian is a real translation with the
    "1, 1" VALUE tokens kept machine inside the Persian prose."""
    en_site = _ts_branch(I18N / "en.ts", "dockingBindingSiteGrid")
    fa_site = _ts_branch(I18N / "fa.ts", "dockingBindingSiteGrid")
    en_export = _ts_branch(I18N / "en.ts", "dockingResultsExport")
    fa_export = _ts_branch(I18N / "fa.ts", "dockingResultsExport")

    assert sorted(en_site) == sorted(fa_site) and len(en_site) == 50
    assert sorted(en_export) == sorted(fa_export) and len(en_export) == 78

    # the frozen English anchors (the pre-flight literals verbatim)
    assert en_site["gridProvenanceAria"] == "grid provenance"
    assert en_site["autoGridSourceAria"] == "auto grid source"
    assert en_export["consensusWeightsPlaceholder"] == "e.g. 1, 1"

    # the Persian is real Persian (the three new values carry
    # Arabic-script characters)
    for branch, keys in (
        (fa_site, ("gridProvenanceAria", "autoGridSourceAria")),
        (fa_export, ("consensusWeightsPlaceholder",)),
    ):
        for key in keys:
            assert any("\u0600" <= ch <= "\u06FF" for ch in branch[key]), key

    # the VALUE tokens stay machine inside the Persian prose (the
    # auditTrail precedent: the "e.g." prose rode, the "1, 1"
    # numbers stay Latin); the two arias are pure prose (no machine
    # token rides inside either)
    assert "1, 1" in fa_export["consensusWeightsPlaceholder"]
    assert fa_export["consensusWeightsPlaceholder"] != "e.g. 1, 1"

    # one Persian anchor pinned literally per branch
    assert fa_site["gridProvenanceAria"] == "تبارشناسیِ شبکه"
    assert fa_site["autoGridSourceAria"] == "منبعِ شبکهٔ خودکار"
    assert fa_export["consensusWeightsPlaceholder"] == "مثلاً 1, 1"


def test_the_docking_tail_ride_is_pinned() -> None:
    """The r584 tail lane's vitest twin carries the dictionary-aria,
    machine-placeholder, runtime-switch, Persian-from-start, and
    data-guard assertions so the rides cannot silently regress to
    page-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "docking"
        / "__tests__"
        / "DockingTails.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the dictionary arias + the
    # placeholder, the machine VALUE placeholders verbatim, the
    # runtime switch, the Persian drive, the data guards)
    for pin in (
        "en.dockingBindingSiteGrid.gridProvenanceAria",
        "en.dockingBindingSiteGrid.autoGridSourceAria",
        "en.dockingResultsExport.consensusWeightsPlaceholder",
        "fa.dockingBindingSiteGrid.gridProvenanceAria",
        "fa.dockingBindingSiteGrid.autoGridSourceAria",
        "fa.dockingResultsExport.consensusWeightsPlaceholder",
        "Object.keys(fa.dockingBindingSiteGrid)",
        "Object.keys(fa.dockingResultsExport)",
        "ethanol",
        "A:972, A:976, A:992",
        "mode | affinity | dist from best mode",
        "CLUSTERING HISTOGRAM",
        "REMARK  Name = receptor",
        "Pocket scan (documented detector)",
        "مثلاً 1, 1",
        'getSettingsStore().update({ language: "fa" })',
        'fa.stageVocabulary["molecular-docking"]',
        "renderAtStage",
        "gotoStage",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
