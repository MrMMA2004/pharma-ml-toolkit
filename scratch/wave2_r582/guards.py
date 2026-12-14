# part27 Phase 6 (r582 — the shared-cards lane, the thirty-rounds
# firing r562-r591 continuing) — the shared cards' i18n lane guards:
# the Data Quality card's new ``dataQualityCard`` branch, the grid-box
# viewer's new ``gridBoxViewer`` branch, and the audit-trail browser's
# ``systemLedger.auditTrail`` placeholder key-append (the r582 twins
# and the rides). Staged for tests/test_frontend_i18n.py — the module
# constants _read, _ts_branch, SRC, I18N, FRONTEND, COMPONENTS already
# exist there (reused, never redefined), and AUDIT_TRAIL (the flight-8
# constant) is reused as-is (never redefined here).

DATA_QUALITY_CARD = COMPONENTS / "quality" / "DataQualityCard.tsx"
GRID_BOX_VIEWER = COMPONENTS / "docking" / "GridBoxViewer.tsx"
DATA_QUALITY_TWIN = (
    FRONTEND
    / "src"
    / "components"
    / "quality"
    / "__tests__"
    / "DataQualityCard.i18n.test.tsx"
)
GRID_BOX_TWIN = (
    FRONTEND
    / "src"
    / "components"
    / "docking"
    / "__tests__"
    / "GridBoxViewer.i18n.test.tsx"
)
AUDIT_TRAIL_TWIN = (
    FRONTEND
    / "src"
    / "components"
    / "system"
    / "__tests__"
    / "AuditTrailCard.i18n.test.tsx"
)


def _audit_sub_branch(path) -> dict:
    """Extract the nested ``auditTrail`` sub-branch of ``systemLedger``
    (6-space keys) — the flight-8 lane's own local-branch shape."""
    import json
    import re

    src = _read(path)
    m = re.search(r"\n    auditTrail: \{\n(.*?)\n    \},\n", src, re.DOTALL)
    assert m, f"no auditTrail sub-branch in {path.name}"
    out: dict[str, str] = {}
    for line in m.group(1).splitlines():
        entry = re.match(r'\s{6}([a-zA-Z]+): ("(?:[^"\\]|\\.)*"),$', line)
        if entry:
            out[entry.group(1)] = json.loads(entry.group(2))
    return out


def test_the_quality_gridbox_audit_cards_consume_the_dictionary() -> None:
    """The three shared cards render their chrome — the Data Quality
    card's title/description/scan button and busy label/labels/report
    chrome through ``dataQualityCard``; the grid-box viewer's
    title/description/toggles/fallbacks/readouts through
    ``gridBoxViewer``; the audit-trail browser's two filter
    placeholders through the ``systemLedger.auditTrail`` extension —
    while every machine VALUE (the MEASURED quality report lines, the
    3D-scene numbers and pinned notes, the audit event data) stays
    machine — a re-frozen English literal in any of them is a red
    test."""
    quality = _read(DATA_QUALITY_CARD)
    assert "useTranslation" in quality, "the Data Quality card left the binding"
    assert "t.dataQualityCard" in quality
    for pin in (
        "strings.title",
        "strings.description",
        "strings.scanAria",
        "strings.scanning",
        "strings.scanButton",
        "strings.selectDatasetFirst",
        "strings.scanFailedPrefix",
        "strings.rowsColumnsTemplate",
        "strings.targetLabel",
        "strings.smilesLabel",
        "strings.cleanState",
        "strings.executedChecksTemplate",
        "strings.notScannedYet",
        "strings.columnsLabel",
    ):
        assert pin in quality, f"the lane lookup left the card: {pin}"
    # the MEASURED report lines stay machine; the severity plural
    # rides countedNoun with the machine severity word as the noun
    for machine_pin in (
        "{finding.message}",
        "{finding.code}",
        "{finding.severity}",
        "{finding.category}",
        "finding.columns.join(\", \")",
        "{entry.label}",
        "{entry.detail}",
        "{report.advisory}",
        "countedNoun(locale, severity, report.counts[severity])",
    ):
        assert machine_pin in quality, f"the machine pin left: {machine_pin}"
    for refusal in (
        '"Data Quality — Scientific Validation"',
        'aria-label="Run the data-quality scan"',
        "Run data-quality scan\n",
        "Scanning…",
        "Select a dataset first.",
        "Scan failed:",
        "{report.rows} rows × {report.columns} columns",
        "No issues detected",
        "The executed §15.4 checks",
        "Not scanned yet",
        'columns:{" "}',
    ):
        assert refusal not in quality, f"the literal re-froze: {refusal}"

    viewer = _read(GRID_BOX_VIEWER)
    assert "useTranslation" in viewer, "the grid-box viewer left the binding"
    assert "t.gridBoxViewer" in viewer
    for pin in (
        "strings.title",
        "strings.description",
        "strings.toggleProtein",
        "strings.noneArrivedSuffix",
        "strings.toggleGridBox",
        "strings.toggleLigand",
        "strings.toggleBindingSite",
        "strings.webglUnavailable",
        "strings.webglFallbackNote",
        "strings.sceneFailed",
        "strings.sceneErrorFallback",
        "strings.centerTemplate",
        "strings.sizeTemplate",
        "strings.volumeTemplate",
        "strings.receptorCensusTemplate",
        "strings.ligandCensusTemplate",
        "strings.noReceptorNote",
        "strings.receptorParseTemplate",
        "strings.ligandParseTemplate",
        "strings.malformedNote",
        "strings.projectionAriaTemplate",
    ):
        assert pin in viewer, f"the lane lookup left the viewer: {pin}"
    # the 3D-scene VALUES and the pinned service notes stay machine
    for machine_pin in (
        "formatCoord(config.centerX)",
        "volume.toLocaleString(\"en-US\")",
        "countAtomsInBox(receptorAtoms, config)",
        "boxVolume(config)",
        "{UNIT_NOTE}",
        "{REFERENCE_FRAME_NOTE}",
        "spacingNoteFor(spacing)",
        "{warning.message}",
        "fmt(strings.receptorParseTemplate, receptorDiagnostics)",
        "fmt(strings.ligandParseTemplate, ligand.diagnostics)",
        "X ${config.sizeX.toFixed(1)} Å",
    ):
        assert machine_pin in viewer, f"the machine pin left: {machine_pin}"
    for refusal in (
        '"Grid box 3D view"',
        "The synchronized protein + box + ligand visualization",
        '" (none arrived)"',
        "WebGL unavailable — the 2D box projection",
        "The grid-box scene failed to construct.",
        "the grid-box scene could not be constructed",
        "center (${formatCoord(config.centerX)}",
        "receptor atoms in box: ",
        "No receptor atoms arrived yet",
        "receptor parse: ",
        "ligand parse: ",
        "The box dimensions are malformed",
        "Grid box projection — center (${formatCoord(config.centerX)}",
    ):
        assert refusal not in viewer, f"the literal re-froze: {refusal}"

    audit = _read(AUDIT_TRAIL)
    assert "t.systemLedger.auditTrail" in audit
    for pin in ("strings.subjectIdPlaceholder", "strings.eventTypePlaceholder"):
        assert pin in audit, f"the placeholder lookup left the browser: {pin}"
    for refusal in (
        'placeholder="e.g. ds-abc123"',
        'placeholder="e.g. artifact.download"',
    ):
        assert refusal not in audit, f"the placeholder re-froze: {refusal}"


def test_the_quality_gridbox_branches_and_audit_keys_are_bilingual() -> None:
    """Both dictionaries carry the ``dataQualityCard`` branch (14
    keys) and the ``gridBoxViewer`` branch (21 keys) with the identical
    flat key inventories, and the ``systemLedger.auditTrail``
    sub-branch carries the two r582 placeholder keys (24 keys) in both
    locales; the English values are the components' pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine tokens (§15.4, SMILES, WebGL, Å, Å³,
    Phase 9, ds-abc123, artifact.download) kept Latin inside the
    Persian prose — every Persian value carries Arabic-script
    characters."""
    en_quality = _ts_branch(I18N / "en.ts", "dataQualityCard")
    fa_quality = _ts_branch(I18N / "fa.ts", "dataQualityCard")
    en_viewer = _ts_branch(I18N / "en.ts", "gridBoxViewer")
    fa_viewer = _ts_branch(I18N / "fa.ts", "gridBoxViewer")

    assert sorted(en_quality) == sorted(fa_quality) and len(en_quality) == 14
    assert sorted(en_viewer) == sorted(fa_viewer) and len(en_viewer) == 21

    # the English frozen anchors — the Data Quality card (14)
    assert en_quality["title"] == "Data Quality — Scientific Validation"
    assert en_quality["description"] == (
        "The §15.4 read-only scan: SMILES/structure validation,"
        " duplicate detection, the leakage family, class imbalance,"
        " the pinned unit ranges."
    )
    assert en_quality["scanAria"] == "Run the data-quality scan"
    assert en_quality["scanning"] == "Scanning…"
    assert en_quality["scanButton"] == "Run data-quality scan"
    assert en_quality["selectDatasetFirst"] == "Select a dataset first."
    assert en_quality["scanFailedPrefix"] == "Scan failed:"
    assert en_quality["rowsColumnsTemplate"] == "{0} rows × {1} columns"
    assert en_quality["targetLabel"] == "target:"
    assert en_quality["smilesLabel"] == "SMILES:"
    assert en_quality["cleanState"] == (
        "No issues detected — every executed §15.4 check returned clean."
    )
    assert en_quality["executedChecksTemplate"] == (
        "The executed §15.4 checks ({0})"
    )
    assert en_quality["notScannedYet"] == (
        "Not scanned yet — run the scan to see the §15.4 report."
    )
    assert en_quality["columnsLabel"] == "columns:"

    # the English frozen anchors — the grid-box viewer (21)
    assert en_viewer["title"] == "Grid box 3D view"
    assert en_viewer["description"] == (
        "The synchronized protein + box + ligand visualization"
        " (Phase 9) — orbit / zoom / pan; the numeric inputs stay the"
        " one mutation surface."
    )
    assert en_viewer["toggleProtein"] == "Protein"
    assert en_viewer["noneArrivedSuffix"] == " (none arrived)"
    assert en_viewer["toggleGridBox"] == "Grid box"
    assert en_viewer["toggleLigand"] == "Ligand"
    assert en_viewer["toggleBindingSite"] == "Binding-site highlight"
    assert en_viewer["webglUnavailable"] == (
        "WebGL unavailable — the 2D box projection below stands in."
    )
    assert en_viewer["webglFallbackNote"] == (
        "The numeric grid-box lane remains the scientific authority;"
        " this fallback draws the real box geometry rather than a"
        " blank canvas."
    )
    assert en_viewer["sceneFailed"] == "The grid-box scene failed to construct."
    assert en_viewer["sceneErrorFallback"] == (
        "the grid-box scene could not be constructed"
    )
    assert en_viewer["centerTemplate"] == "center ({0}, {1}, {2}) Å"
    assert en_viewer["sizeTemplate"] == "size {0} × {1} × {2} Å"
    assert en_viewer["volumeTemplate"] == "volume {0} Å³"
    assert en_viewer["receptorCensusTemplate"] == (
        "receptor atoms in box: {0} / {1}"
    )
    assert en_viewer["ligandCensusTemplate"] == (
        "ligand atoms in box: {0} / {1}"
    )
    assert en_viewer["noReceptorNote"] == (
        "No receptor atoms arrived yet — the box still renders from"
        " the numeric configuration; protein and ligand draw only when"
        " their atoms actually arrive, never an imagined structure."
    )
    assert en_viewer["receptorParseTemplate"] == "receptor parse: {0}"
    assert en_viewer["ligandParseTemplate"] == "ligand parse: {0}"
    assert en_viewer["malformedNote"] == (
        "The box dimensions are malformed — nothing can be projected."
        " The validation chips below state exactly why."
    )
    assert en_viewer["projectionAriaTemplate"] == (
        "Grid box projection — center ({0}, {1}, {2}) Å,"
        " size {3} × {4} × {5} Å"
    )

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    assert "§15.4" in fa_quality["description"]
    assert "SMILES" in fa_quality["smilesLabel"]
    assert "SMILES" in fa_quality["description"]
    assert "WebGL" in fa_viewer["webglUnavailable"]
    assert "Å" in fa_viewer["centerTemplate"]
    assert "Å³" in fa_viewer["volumeTemplate"]
    assert "Phase 9" in fa_viewer["description"]

    # every viewer/quality template keeps its positional slots in both
    for key in (
        "rowsColumnsTemplate",
        "executedChecksTemplate",
        "centerTemplate",
        "sizeTemplate",
        "volumeTemplate",
        "receptorCensusTemplate",
        "ligandCensusTemplate",
        "receptorParseTemplate",
        "ligandParseTemplate",
    ):
        assert "{0}" in en_quality.get(key, en_viewer.get(key, "")), key
        assert "{0}" in fa_quality.get(key, fa_viewer.get(key, "")), key
    for key in ("centerTemplate", "sizeTemplate", "projectionAriaTemplate"):
        for branch in (en_viewer, fa_viewer):
            assert "{2}" in branch[key], key
    assert "{5}" in en_viewer["projectionAriaTemplate"]
    assert "{5}" in fa_viewer["projectionAriaTemplate"]

    # the audit-trail key-append: the nested sub-branch carries the two
    # new placeholder keys with the machine VALUE tokens Latin inside
    # the Persian prose (the capabilityCensus detailPlaceholder form)
    for path in (I18N / "en.ts", I18N / "fa.ts"):
        at = _audit_sub_branch(path)
        assert len(at) == 24, (path.name, sorted(at))
    assert _audit_sub_branch(I18N / "en.ts")["subjectIdPlaceholder"] == (
        "e.g. ds-abc123"
    )
    assert _audit_sub_branch(I18N / "en.ts")["eventTypePlaceholder"] == (
        "e.g. artifact.download"
    )
    fa_at = _audit_sub_branch(I18N / "fa.ts")
    assert fa_at["subjectIdPlaceholder"] == "مثلاً ds-abc123"
    assert fa_at["eventTypePlaceholder"] == "مثلاً artifact.download"
    assert "ds-abc123" in fa_at["subjectIdPlaceholder"]
    assert "artifact.download" in fa_at["eventTypePlaceholder"]

    # the Persian branches are real Persian (every value carries
    # Arabic-script characters — except the machine-token-only
    # ``smilesLabel``, which stays Latin by the mixed-script rule)
    for key, value in fa_quality.items():
        if key == "smilesLabel":
            continue
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key
    for key, value in fa_viewer.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key
    for key in ("subjectIdPlaceholder", "eventTypePlaceholder"):
        assert any("\u0600" <= ch <= "\u06FF" for ch in fa_at[key]), key


def test_the_quality_gridbox_audit_ride_is_pinned() -> None:
    """The r582 vitest twins carry the frozen-anchor, scan-drive,
    failure-banner, machine-values, runtime-switch, Persian drives, and
    data-guard assertions for all three shared cards so the rides
    cannot silently regress to component-local literals."""
    quality_twin = _read(DATA_QUALITY_TWIN)
    for pin in (
        "en.dataQualityCard.title",
        "en.dataQualityCard.description",
        "en.dataQualityCard.scanAria",
        "en.dataQualityCard.scanButton",
        "en.dataQualityCard.scanning",
        "en.dataQualityCard.selectDatasetFirst",
        "en.dataQualityCard.scanFailedPrefix",
        "en.dataQualityCard.rowsColumnsTemplate",
        "en.dataQualityCard.executedChecksTemplate",
        "en.dataQualityCard.notScannedYet",
        "en.dataQualityCard.columnsLabel",
        "fa.dataQualityCard.title",
        "fa.dataQualityCard.scanButton",
        "fa.dataQualityCard.cleanState",
        "Object.keys(fa.dataQualityCard)",
        "countedNoun",
        "invalid_smiles",
        "network unreachable",
        "getSettingsStore().update({ language: \"fa\" })",
    ):
        assert pin in quality_twin, f"the DataQuality twin lost the pin: {pin}"

    viewer_twin = _read(GRID_BOX_TWIN)
    for pin in (
        "en.gridBoxViewer.title",
        "en.gridBoxViewer.description",
        "en.gridBoxViewer.toggleProtein",
        "en.gridBoxViewer.noneArrivedSuffix",
        "en.gridBoxViewer.toggleGridBox",
        "en.gridBoxViewer.toggleLigand",
        "en.gridBoxViewer.toggleBindingSite",
        "en.gridBoxViewer.webglUnavailable",
        "en.gridBoxViewer.webglFallbackNote",
        "en.gridBoxViewer.centerTemplate",
        "en.gridBoxViewer.sizeTemplate",
        "en.gridBoxViewer.volumeTemplate",
        "en.gridBoxViewer.receptorCensusTemplate",
        "en.gridBoxViewer.ligandCensusTemplate",
        "en.gridBoxViewer.noReceptorNote",
        "en.gridBoxViewer.receptorParseTemplate",
        "en.gridBoxViewer.projectionAriaTemplate",
        "fa.gridBoxViewer.title",
        "fa.gridBoxViewer.toggleGridBox",
        "fa.gridBoxViewer.centerTemplate",
        "Object.keys(fa.gridBoxViewer)",
        "REFERENCE_FRAME_NOTE",
        "UNIT_NOTE",
        "getSettingsStore().update({ language: \"fa\" })",
    ):
        assert pin in viewer_twin, f"the GridBox twin lost the pin: {pin}"

    audit_twin = _read(AUDIT_TRAIL_TWIN)
    for pin in (
        "en.systemLedger.auditTrail.subjectIdPlaceholder",
        "en.systemLedger.auditTrail.eventTypePlaceholder",
        "fa.systemLedger.auditTrail.subjectIdPlaceholder",
        "fa.systemLedger.auditTrail.eventTypePlaceholder",
        "ds-abc123",
        "artifact.download",
        "Object.keys(fa.systemLedger.auditTrail)",
        "getSettingsStore().update({ language: \"fa\" })",
    ):
        assert pin in audit_twin, f"the AuditTrail twin lost the pin: {pin}"
