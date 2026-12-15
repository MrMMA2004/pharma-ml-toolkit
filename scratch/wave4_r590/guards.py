# part27 Phase 6 (r590 — the thirty-rounds firing continuing) — the
# staged guards for the AMR page-body's second-half stage-table lane
# (the ``amrEpidemiology`` branch): the antibiogram rows, the workspace
# audit board, the breakpoint provider tables, the surveillance-import
# records, and the taxonomy import history. PURE appendable form — the
# functions use the main file's existing helpers and constants only.


def test_the_amr_epidemiology_lane_consumes_the_dictionary() -> None:
    """The Bacteriology page renders its second-half stage tables — the
    antibiogram rows (the caption, the Organism/Agent/n tested/S (n)/
    S %/Wilson 95% CI headers, the empty state), the workspace audit
    board (the loading label, the caption, the Item/Verdict/Finding
    headers, the empty state), the breakpoint provider tables (the
    caption, the Provider/Version/Rows (demo)/Effective window/
    License headers, the empty state), the surveillance-import records
    (the sr-only aggregate-CSV label, the caption, the Source/Region/
    Period/Organism/Agent/n tested/n NS/Aggregation headers, the empty
    state), and the taxonomy import history (the caption, the #/Source/
    Rows/Rejected/Conflicts/License headers, the empty state) —
    through the ``amrEpidemiology`` branch while every machine VALUE
    (the source/region/period/organism/agent data cells, the provider
    names/versions/licenses, the audit items/verdicts/findings, all
    backend payloads) stays machine — a re-frozen English literal in
    the region is a red test."""
    src = _read(SRC / "features" / "bacteriology" / "BacteriologyPage.tsx")
    assert "useTranslation" in src, "the page left the binding"
    assert "t.amrEpidemiology" in src, "the lane branch lookup left the page"
    assert "epidemiologyStrings" in src, "the lane var left the region top"

    epidemiology_start = src.find("function EpidemiologyStage(")
    assert epidemiology_start != -1, "the epidemiology stage gate left the page"
    epidemiology = src[epidemiology_start:src.find("function MlStage(", epidemiology_start)]
    audit_start = src.find("function WorkspaceAuditStage(")
    assert audit_start != -1, "the audit stage gate left the page"
    audit = src[audit_start:src.find("function TaxonomyImportCard(", audit_start)]
    providers_start = src.find("function BreakpointProvidersCard(")
    assert providers_start != -1, "the providers card gate left the page"
    providers = src[providers_start:src.find("const SURVEILLANCE_SAMPLE", providers_start)]
    surveillance_start = src.find("function SurveillanceImportCard(")
    assert surveillance_start != -1, "the surveillance card gate left the page"
    surveillance = src[
        surveillance_start:src.find("function TaxonomyImportsHistoryCard(", surveillance_start)
    ]
    history_start = src.find("function TaxonomyImportsHistoryCard(")
    assert history_start != -1, "the import-history card gate left the page"
    history = src[history_start:]

    # the lookup render sites — one pin per key of the branch (40)
    for pin in (
        "epidemiologyStrings.antibiogramCaption",
        "epidemiologyStrings.antibiogramOrganismHeader",
        "epidemiologyStrings.antibiogramAgentHeader",
        "epidemiologyStrings.antibiogramTestedHeader",
        "epidemiologyStrings.antibiogramSusceptibleCountHeader",
        "epidemiologyStrings.antibiogramSusceptiblePercentHeader",
        "epidemiologyStrings.antibiogramCiHeader",
        "epidemiologyStrings.antibiogramEmpty",
        "epidemiologyStrings.auditLoadingLabel",
        "epidemiologyStrings.auditBoardCaption",
        "epidemiologyStrings.auditItemHeader",
        "epidemiologyStrings.auditVerdictHeader",
        "epidemiologyStrings.auditFindingHeader",
        "epidemiologyStrings.auditBoardEmpty",
        "epidemiologyStrings.providerTablesCaption",
        "epidemiologyStrings.providerHeader",
        "epidemiologyStrings.providerVersionHeader",
        "epidemiologyStrings.providerRowsHeader",
        "epidemiologyStrings.providerWindowHeader",
        "epidemiologyStrings.providerLicenseHeader",
        "epidemiologyStrings.providerTablesEmpty",
        "epidemiologyStrings.surveillanceCsvLabel",
        "epidemiologyStrings.surveillanceRecordsCaption",
        "epidemiologyStrings.surveillanceSourceHeader",
        "epidemiologyStrings.surveillanceRegionHeader",
        "epidemiologyStrings.surveillancePeriodHeader",
        "epidemiologyStrings.surveillanceOrganismHeader",
        "epidemiologyStrings.surveillanceAgentHeader",
        "epidemiologyStrings.surveillanceTestedHeader",
        "epidemiologyStrings.surveillanceNsHeader",
        "epidemiologyStrings.surveillanceAggregationHeader",
        "epidemiologyStrings.surveillanceRecordsEmpty",
        "epidemiologyStrings.importHistoryCaption",
        "epidemiologyStrings.importIndexHeader",
        "epidemiologyStrings.importSourceHeader",
        "epidemiologyStrings.importRowsHeader",
        "epidemiologyStrings.importRejectedHeader",
        "epidemiologyStrings.importConflictsHeader",
        "epidemiologyStrings.importLicenseHeader",
        "epidemiologyStrings.importHistoryEmpty",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"

    # the machine VALUE stays machine — the antibiogram lane's own
    # rows: the organism/agent pair, the counts, the percents, the
    # suppressed wording
    for machine_pin in (
        "r.organism",
        "r.antimicrobial",
        "String(r.n_tested)",
        "String(r.n_susceptible)",
        "r.suppressed ?",
        "(r.proportion_susceptible * 100).toFixed(1)",
        "r.ci_low * 100).toFixed(1)",
        "n &lt; min denominator",
    ):
        assert machine_pin in epidemiology, f"the machine pin left: {machine_pin}"
    # the audit lane's own findings: the item numbers, the verdicts,
    # the titles with their evidence
    for machine_pin in (
        "f.item",
        "f.verdict",
        "f.title",
        "f.evidence[0]",
    ):
        assert machine_pin in audit, f"the machine pin left: {machine_pin}"
    # the providers registry's own tables: the provider, the version,
    # the demo row counts, the effective window, the provenance blocks
    for machine_pin in (
        "t.provider",
        "t.version",
        "${t.rows} (${t.synthetic_demo_rows} demo)",
        "${t.effective_from} → ${t.effective_to",
        "t.provenance.license",
        "t.provenance.attribution",
    ):
        assert machine_pin in providers, f"the machine pin left: {machine_pin}"
    # the surveillance import's own records: the data cells, the
    # counts with their honest dash, the aggregation levels
    for machine_pin in (
        "r.source",
        "r.region",
        "r.period",
        "r.organism",
        "r.antimicrobial",
        "String(r.n_isolates_tested)",
        "r.n_nonsusceptible === null",
        "r.aggregation_level",
    ):
        assert machine_pin in surveillance, f"the machine pin left: {machine_pin}"
    # the import history's own imports: the index, the source, the
    # row counts with the catalog size, the rejected/conflict counts,
    # the licenses
    for machine_pin in (
        "String(imp.import_index)",
        "imp.source",
        "${imp.rows_imported} (catalog ${imp.merged_catalog_size})",
        "String(imp.rows_rejected)",
        "String(imp.conflicts.length)",
        'imp.license ? imp.license.license : "—"',
    ):
        assert machine_pin in history, f"the machine pin left: {machine_pin}"

    # the re-frozen-literal refusals — the pre-flight literals that
    # moved into the dictionary (page-wide for the distinctive
    # phrases, region-scoped where a neighboring stage could
    # legitimately carry the same phrase)
    for refusal in (
        '"Antibiogram rows"',
        '"No tested organism × agent cells in the current session."',
        '"Running the workspace audit…"',
        '"The items 93–102 audit board"',
        '"No findings — the audit lane returned nothing."',
        '"Provider tables"',
        '"No provider tables loaded."',
        '"The aggregate surveillance CSV"',
        '"Imported surveillance records"',
        '"No rows parsed."',
        '"Import history"',
        '"No imports yet."',
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"
    # the region-scoped refusals — the small header phrases a
    # neighboring stage could legitimately carry
    for refusal in (
        '"Organism"',
        '"Agent"',
        '"n tested"',
        '"S (n)"',
        '"S %"',
        '"Wilson 95% CI"',
    ):
        assert refusal not in epidemiology, f"the literal re-froze in the region: {refusal}"
    for refusal in (
        '"Item"',
        '"Verdict"',
        '"Finding"',
    ):
        assert refusal not in audit, f"the literal re-froze in the region: {refusal}"
    for refusal in (
        '"Provider"',
        '"Version"',
        '"Rows (demo)"',
        '"Effective window"',
        '"License"',
    ):
        assert refusal not in providers, f"the literal re-froze in the region: {refusal}"
    for refusal in (
        '"Source"',
        '"Region"',
        '"Period"',
        '"n NS"',
        '"Aggregation"',
    ):
        assert refusal not in surveillance, f"the literal re-froze in the region: {refusal}"
    for refusal in (
        '"#"',
        '"Source"',
        '"Rows"',
        '"Rejected"',
        '"Conflicts"',
        '"License"',
    ):
        assert refusal not in history, f"the literal re-froze in the region: {refusal}"


def test_the_amr_epidemiology_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``amrEpidemiology`` branch with the
    identical flat key inventory (40 letter-keyed entries); the
    English values are the pre-flight literals verbatim (the frozen
    anchors); the Persian is a real translation with the machine
    tokens (Wilson, CSV, 93–102) kept Latin inside the Persian prose —
    except the six stat-column tokens (n tested, S (n), S %, n NS,
    #), kept verbatim Latin in BOTH locales (honest exemptions — they
    are the GLASS-shaped column vocabulary itself); every OTHER value
    carries Arabic-script characters."""
    en_branch = _ts_branch(I18N / "en.ts", "amrEpidemiology")
    fa_branch = _ts_branch(I18N / "fa.ts", "amrEpidemiology")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 40

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["antibiogramCaption"] == "Antibiogram rows"
    assert en_branch["antibiogramCiHeader"] == "Wilson 95% CI"
    assert en_branch["antibiogramEmpty"] == (
        "No tested organism × agent cells in the current session."
    )
    assert en_branch["auditLoadingLabel"] == "Running the workspace audit…"
    assert en_branch["auditBoardCaption"] == "The items 93–102 audit board"
    assert en_branch["auditBoardEmpty"] == "No findings — the audit lane returned nothing."
    assert en_branch["providerTablesCaption"] == "Provider tables"
    assert en_branch["providerTablesEmpty"] == "No provider tables loaded."
    assert en_branch["surveillanceCsvLabel"] == "The aggregate surveillance CSV"
    assert en_branch["surveillanceRecordsCaption"] == "Imported surveillance records"
    assert en_branch["surveillanceRecordsEmpty"] == "No rows parsed."
    assert en_branch["importHistoryCaption"] == "Import history"
    assert en_branch["importHistoryEmpty"] == "No imports yet."

    # the stat-column tokens stay verbatim Latin in BOTH locales
    # (the honest exemptions — the GLASS-shaped column vocabulary)
    for key in (
        "antibiogramTestedHeader",
        "antibiogramSusceptibleCountHeader",
        "antibiogramSusceptiblePercentHeader",
        "surveillanceTestedHeader",
        "surveillanceNsHeader",
        "importIndexHeader",
    ):
        assert en_branch[key] == fa_branch[key], key
    assert en_branch["antibiogramTestedHeader"] == "n tested"
    assert en_branch["antibiogramSusceptibleCountHeader"] == "S (n)"
    assert en_branch["antibiogramSusceptiblePercentHeader"] == "S %"
    assert en_branch["surveillanceNsHeader"] == "n NS"
    assert en_branch["importIndexHeader"] == "#"

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    assert "Wilson" in fa_branch["antibiogramCiHeader"]
    assert "95%" in fa_branch["antibiogramCiHeader"]
    assert "CSV" in fa_branch["surveillanceCsvLabel"]
    assert "93–102" in fa_branch["auditBoardCaption"]

    # the Persian branch is real Persian (every OTHER value carries
    # Arabic-script characters — the six stat-token exemptions above
    # are the honest Latin verbatim ones)
    for key, value in fa_branch.items():
        if key in (
            "antibiogramTestedHeader",
            "antibiogramSusceptibleCountHeader",
            "antibiogramSusceptiblePercentHeader",
            "surveillanceTestedHeader",
            "surveillanceNsHeader",
            "importIndexHeader",
        ):
            continue
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key

    # one Persian anchor pinned literally (the busy label)
    assert '    auditLoadingLabel: "در حالِ اجرایِ ممیزیِ فضایِ کار…",' in _read(
        I18N / "fa.ts"
    )


def test_the_amr_epidemiology_ride_is_pinned() -> None:
    """The second-half stage-table lane's vitest twin carries the
    frozen-anchor, antibiogram-drive, audit-board, provider-read,
    surveillance-import, import-history-read, request-payload,
    Persian-switch, Persian-from-start, and data-guard assertions so
    the ride cannot silently regress to page-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "bacteriology"
        / "__tests__"
        / "AmrEpidemiologyLane.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # machine request payloads, the machine registry rows, the runtime
    # switch, the Persian drive, the data guards)
    for pin in (
        "en.amrEpidemiology.antibiogramCaption",
        "en.amrEpidemiology.antibiogramCiHeader",
        "en.amrEpidemiology.antibiogramEmpty",
        "en.amrEpidemiology.auditLoadingLabel",
        "en.amrEpidemiology.auditBoardCaption",
        "en.amrEpidemiology.auditBoardEmpty",
        "en.amrEpidemiology.providerTablesCaption",
        "en.amrEpidemiology.providerTablesEmpty",
        "en.amrEpidemiology.surveillanceCsvLabel",
        "en.amrEpidemiology.surveillanceRecordsCaption",
        "en.amrEpidemiology.surveillanceRecordsEmpty",
        "en.amrEpidemiology.importHistoryCaption",
        "en.amrEpidemiology.importHistoryEmpty",
        "fa.amrEpidemiology.antibiogramCaption",
        "fa.amrEpidemiology.antibiogramCiHeader",
        "fa.amrEpidemiology.antibiogramTestedHeader",
        "fa.amrEpidemiology.surveillanceCsvLabel",
        "fa.amrEpidemiology.auditBoardCaption",
        "fa.amrEpidemiology.auditItemHeader",
        "fa.amrEpidemiology.auditLoadingLabel",
        "Object.keys(fa.amrEpidemiology)",
        "toHaveLength(40)",
        "stageVocabulary",
        'getSettingsStore().update({ language: "fa" })',
        "Escherichia coli",
        "ciprofloxacin",
        "Klebsiella pneumoniae",
        "meropenem",
        "GLASS-demo",
        "EMR-North",
        "EMR-South",
        "country-year",
        "EUCAST",
        "42 (42 demo)",
        "2026-01-01 → open",
        "CC BY 4.0",
        "bacdive_json",
        "2 (catalog 10)",
        "25.0%",
        "9.0–53.0%",
        "The organisms catalog lane",
        "min_denominator: 1",
    ):
        assert pin in twin, f"the twin pin left: {pin}"
