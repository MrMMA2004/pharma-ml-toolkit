# part27 Phase 6 (r589 — the thirty-rounds firing continuing) — the
# staged guards for the AMR page-body's first-half stage-table lane
# (the ``amrIsolates`` branch): the module status board, the isolate
# registry, the antibiotic catalog, the AST interpretation table, and
# the resistance phenotype calls. PURE appendable form — the functions
# use the main file's existing helpers and constants only.


def test_the_amr_isolates_lane_consumes_the_dictionary() -> None:
    """The Bacteriology page renders its first-half stage tables — the
    module status board (the loading label, the caption, the Module/
    State/Scope headers, the empty state), the isolate registry (the
    loading label, the count-carrying caption template, the Isolate
    ID/TaxID/Specimen/Subject/Collected headers, the empty state), the
    antibiotic catalog (the loading label, the count-carrying caption
    template, the Agent/Class/Mechanism/AWaRe/Rule-categories headers,
    the empty state), the AST interpretation table (the Interpreting…/
    Run-the-demo-panel button pair, the caption, the Isolate/Agent/
    Reported/Category/Standard/Row/Explanation headers, and the two
    empty states), and the resistance phenotype calls (the caption,
    the Phenotype/Status/Coverage/Evidence headers, the empty state) —
    through the ``amrIsolates`` branch while every machine VALUE (the
    module ids/states/scopes, the isolate ids/TaxID tokens/specimen
    kind + site compositions/subject labels/collection dates, the
    agent names with their aliases/classes/mechanisms/AWaRe groups/
    rule categories, the observation rows' own data, the phenotype
    statuses/coverage/evidence) stays machine — a re-frozen English
    literal in the region is a red test."""
    src = _read(SRC / "features" / "bacteriology" / "BacteriologyPage.tsx")
    assert "useTranslation" in src, "the page left the binding"
    assert "t.amrIsolates" in src, "the lane branch lookup left the page"
    assert "isolatesStrings" in src, "the lane var left the region top"

    overview_start = src.find("function OverviewStage(")
    assert overview_start != -1, "the overview stage gate left the page"
    overview = src[overview_start:src.find("function OrganismsStage(", overview_start)]
    isolates_start = src.find("function IsolatesStage(")
    assert isolates_start != -1, "the isolates stage gate left the page"
    isolates = src[isolates_start:src.find("function AntibioticsStage(", isolates_start)]
    antibiotics_start = src.find("function AntibioticsStage(")
    assert antibiotics_start != -1, "the antibiotics stage gate left the page"
    antibiotics = src[antibiotics_start:src.find("function AstStage(", antibiotics_start)]
    ast_start = src.find("function AstStage(")
    assert ast_start != -1, "the ast stage gate left the page"
    ast = src[ast_start:src.find("function ResistanceStage(", ast_start)]
    resistance_start = src.find("function ResistanceStage(")
    assert resistance_start != -1, "the resistance stage gate left the page"
    resistance = src[resistance_start:src.find("function GenomicsStage(", resistance_start)]

    # the lookup render sites — one pin per key of the branch (40)
    for pin in (
        "isolatesStrings.moduleBoardLoadingLabel",
        "isolatesStrings.moduleBoardCaption",
        "isolatesStrings.moduleHeader",
        "isolatesStrings.stateHeader",
        "isolatesStrings.scopeHeader",
        "isolatesStrings.moduleBoardEmpty",
        "isolatesStrings.isolatesLoadingLabel",
        "isolatesStrings.isolatesCaptionTemplate",
        "isolatesStrings.isolateIdHeader",
        "isolatesStrings.taxIdHeader",
        "isolatesStrings.specimenHeader",
        "isolatesStrings.subjectHeader",
        "isolatesStrings.collectedHeader",
        "isolatesStrings.isolatesEmpty",
        "isolatesStrings.antibioticsLoadingLabel",
        "isolatesStrings.antibioticsCaptionTemplate",
        "isolatesStrings.agentHeader",
        "isolatesStrings.classHeader",
        "isolatesStrings.mechanismHeader",
        "isolatesStrings.awareHeader",
        "isolatesStrings.ruleCategoriesHeader",
        "isolatesStrings.antibioticsEmpty",
        "isolatesStrings.interpretingLabel",
        "isolatesStrings.runDemoPanelButton",
        "isolatesStrings.interpretedCaption",
        "isolatesStrings.astIsolateHeader",
        "isolatesStrings.astAgentHeader",
        "isolatesStrings.reportedHeader",
        "isolatesStrings.categoryHeader",
        "isolatesStrings.standardHeader",
        "isolatesStrings.rowHeader",
        "isolatesStrings.explanationHeader",
        "isolatesStrings.interpretedEmptyNoIsolates",
        "isolatesStrings.interpretedEmpty",
        "isolatesStrings.phenotypeCallsCaption",
        "isolatesStrings.phenotypeHeader",
        "isolatesStrings.statusHeader",
        "isolatesStrings.coverageHeader",
        "isolatesStrings.evidenceHeader",
        "isolatesStrings.phenotypeCallsEmpty",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"

    # the machine VALUE stays machine — the module board's own rows
    for machine_pin in (
        'name.replace(/_/g, " ")',
        "m.state",
        "m.scope",
    ):
        assert machine_pin in overview, f"the machine pin left: {machine_pin}"
    # the registry's own rows: the ids, the TaxID stringification, the
    # specimen kind + site composition, the honest dashes
    for machine_pin in (
        "i.isolate_id",
        "String(i.tax_id)",
        "i.specimen.kind",
        'i.subject_label || "—"',
        'i.specimen.collected_at ?? "—"',
    ):
        assert machine_pin in isolates, f"the machine pin left: {machine_pin}"
    # the catalog's own rows: the agent names, the classes, the
    # mechanisms, the AWaRe groups, the rule categories
    for machine_pin in (
        "a.generic_name",
        "a.drug_class",
        "a.mechanism",
        'a.aware_group === "NotClassified" ? "—" : a.aware_group',
        'a.rule_categories.join(", ") || "—"',
    ):
        assert machine_pin in antibiotics, f"the machine pin left: {machine_pin}"
    # the interpretation lane's request vocabulary + the observation
    # rows' own data compositions
    for machine_pin in (
        '"ciprofloxacin"',
        '"ceftriaxone"',
        '"broth_microdilution"',
        "mg/L",
        "provider: \"EUCAST\"",
        "it.observation.isolate_id",
        "it.observation.antimicrobial",
        "${it.observation.operator}${it.observation.value} ${it.observation.unit}",
        "${it.category_system} ${it.table_version}",
        'it.breakpoint_row_id || "—"',
        "it.explanation",
        "it.category_label",
    ):
        assert machine_pin in ast, f"the machine pin left: {machine_pin}"
    # the classifier's own calls: the phenotypes, the statuses, the
    # coverage fractions with their categories wording, the evidence
    for machine_pin in (
        "c.phenotype",
        "c.status",
        "${c.categories_tested}/${c.categories_total} categories",
        "e.statement",
        "c.explanation",
    ):
        assert machine_pin in resistance, f"the machine pin left: {machine_pin}"

    # the re-frozen-literal refusals — the pre-flight literals that
    # moved into the dictionary (page-wide for the distinctive
    # phrases, region-scoped where a neighboring stage could
    # legitimately carry the same phrase)
    for refusal in (
        '"Loading the module status board…"',
        '"The AMR module status board"',
        '"No modules reported."',
        '"Loading the isolate registry…"',
        '"No isolates registered yet — load the demo cohort or register isolates through the API."',
        '"Loading the antibiotic catalog…"',
        '"The catalog is empty."',
        '"Interpreting…"',
        '"Run the demo panel (EUCAST 16.1)"',
        '"Interpreted observations"',
        '"No isolates yet — load the demo cohort first (Isolates stage)."',
        '"Run the demo panel to interpret a batch of raw observations."',
        '"Resistance phenotype calls"',
        '"Run the classifier to see the honest calls with their evidence."',
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"
    # the region-scoped refusals — the small header phrases a
    # neighboring stage could legitimately carry
    for refusal in (
        '"Module"',
        '"State"',
        '"Scope"',
    ):
        assert refusal not in overview, f"the literal re-froze in the region: {refusal}"
    for refusal in (
        '"Isolate ID"',
        '"TaxID"',
        '"Specimen"',
        '"Subject"',
        '"Collected"',
    ):
        assert refusal not in isolates, f"the literal re-froze in the region: {refusal}"
    for refusal in (
        '"Agent"',
        '"Class"',
        '"Mechanism"',
        '"AWaRe"',
        '"Rule categories"',
    ):
        assert refusal not in antibiotics, f"the literal re-froze in the region: {refusal}"
    for refusal in (
        '"Isolate"',
        '"Reported"',
        '"Category"',
        '"Standard"',
        '"Row"',
        '"Explanation"',
    ):
        assert refusal not in ast, f"the literal re-froze in the region: {refusal}"
    for refusal in (
        '"Phenotype"',
        '"Status"',
        '"Coverage"',
        '"Evidence"',
    ):
        assert refusal not in resistance, f"the literal re-froze in the region: {refusal}"


def test_the_amr_isolates_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``amrIsolates`` branch with the
    identical flat key inventory (40 letter-keyed entries); the
    English values are the pre-flight literals verbatim (the frozen
    anchors); the Persian is a real translation with the machine
    tokens (AMR, TaxID, AWaRe, EUCAST 16.1, API) kept Latin inside the
    Persian prose — every value carries Arabic-script characters (no
    exemptions in this branch)."""
    en_branch = _ts_branch(I18N / "en.ts", "amrIsolates")
    fa_branch = _ts_branch(I18N / "fa.ts", "amrIsolates")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 40

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["moduleBoardLoadingLabel"] == "Loading the module status board…"
    assert en_branch["moduleBoardCaption"] == "The AMR module status board"
    assert en_branch["isolatesCaptionTemplate"] == "Isolate registry — {0} isolate(s)"
    assert en_branch["isolatesEmpty"] == (
        "No isolates registered yet — load the demo cohort or register "
        "isolates through the API."
    )
    assert en_branch["antibioticsCaptionTemplate"] == "Antibiotic catalog — {0} agent(s)"
    assert en_branch["taxIdHeader"] == "TaxID"
    assert en_branch["awareHeader"] == "AWaRe"
    assert en_branch["runDemoPanelButton"] == "Run the demo panel (EUCAST 16.1)"
    assert en_branch["interpretedEmptyNoIsolates"] == (
        "No isolates yet — load the demo cohort first (Isolates stage)."
    )
    assert en_branch["phenotypeCallsEmpty"] == (
        "Run the classifier to see the honest calls with their evidence."
    )

    # the template slots survive the translation (both locales carry
    # the positional {0}; the Persian noun stays singular after the
    # machine numeral per the house rule)
    assert "{0}" in en_branch["isolatesCaptionTemplate"]
    assert "{0}" in fa_branch["isolatesCaptionTemplate"]
    assert "{0}" in en_branch["antibioticsCaptionTemplate"]
    assert "{0}" in fa_branch["antibioticsCaptionTemplate"]

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    assert "AMR" in fa_branch["moduleBoardCaption"]
    assert "TaxID" in fa_branch["taxIdHeader"]
    assert "AWaRe" in fa_branch["awareHeader"]
    assert "EUCAST 16.1" in fa_branch["runDemoPanelButton"]
    assert "API" in fa_branch["isolatesEmpty"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters — the Latin tokens ride inside)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key

    # one Persian anchor pinned literally (the busy label)
    assert '    interpretingLabel: "در حالِ تفسیر…",' in _read(I18N / "fa.ts")


def test_the_amr_isolates_ride_is_pinned() -> None:
    """The first-half stage-table lane's vitest twin carries the
    frozen-anchor, idle-state, loading-label, demo-panel-drive,
    classify-drive, request-payload, Persian-switch,
    Persian-from-start, and data-guard assertions so the ride cannot
    silently regress to page-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "bacteriology"
        / "__tests__"
        / "AmrIsolatesLane.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # machine request payloads, the machine report rows, the runtime
    # switch, the Persian drive, the data guards)
    for pin in (
        "en.amrIsolates.moduleBoardLoadingLabel",
        "en.amrIsolates.moduleBoardCaption",
        "en.amrIsolates.isolatesCaptionTemplate",
        "en.amrIsolates.isolatesEmpty",
        "en.amrIsolates.antibioticsCaptionTemplate",
        "en.amrIsolates.awareHeader",
        "en.amrIsolates.runDemoPanelButton",
        "en.amrIsolates.interpretedCaption",
        "en.amrIsolates.interpretedEmpty",
        "en.amrIsolates.interpretedEmptyNoIsolates",
        "en.amrIsolates.phenotypeCallsCaption",
        "en.amrIsolates.phenotypeCallsEmpty",
        "fa.amrIsolates.moduleBoardCaption",
        "fa.amrIsolates.isolatesCaptionTemplate",
        "fa.amrIsolates.taxIdHeader",
        "fa.amrIsolates.awareHeader",
        "fa.amrIsolates.runDemoPanelButton",
        "fa.amrIsolates.interpretedCaption",
        "fa.amrIsolates.phenotypeCallsEmpty",
        "Object.keys(fa.amrIsolates)",
        "toHaveLength(40)",
        "stageVocabulary",
        'getSettingsStore().update({ language: "fa" })',
        "ISO-000001",
        "ISO-000002",
        "ISO-000003",
        "broth_microdilution",
        "provider: \"EUCAST\"",
        "0.06 mg/L",
        ">64 mg/L",
        "ECO-CIP-01",
        "ECO-CRO-02",
        "SUBJ-01",
        "blood culture (arm)",
        "3/3 categories",
        "2/5 categories",
        "Watch",
        "seed catalog",
    ):
        assert pin in twin, f"the twin pin left: {pin}"
