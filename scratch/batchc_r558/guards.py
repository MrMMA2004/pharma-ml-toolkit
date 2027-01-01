"""r558 — the Bacteriology & AMR Organisms stage lane guards (the
``amrOrganisms`` branch, the twin, and the ride). Staged by the batch-C
wave-3 authoring agent for the main session to land; expects the main
file's existing ``_read`` / ``_ts_branch`` / ``SRC`` / ``I18N`` /
``FRONTEND`` helpers to be in scope — reused, never redefined — and
reuses the ``AMR_PAGE`` constant the r556 guards already defined
(never redefined here)."""


def _amr_organisms_stage_region(src: str) -> str:
    """The Organisms stage's own slice of the Bacteriology page — from
    the stage function's gate to the Isolates stage's gate (the slice
    the region-scoped re-frozen-literal refusals police; the taxonomy
    import/history cards the stage renders are defined outside it — a
    neighboring lane, not this one's to ride)."""
    start = src.find("function OrganismsStage()")
    assert start != -1, "the organisms stage gate left the page"
    end = src.find("function IsolatesStage()", start)
    assert end != -1, "the isolates stage gate left the page"
    return src[start:end]


def test_the_amr_organisms_lane_consumes_the_dictionary() -> None:
    """The Bacteriology page renders its Organisms stage — the catalog
    card (the title, the description), the search lane (the sr-only
    search label, the placeholder with its Latin species examples, the
    search button, the busy loading label, the result-count caption
    template, the six column headers, and the empty state), the
    seed-catalog note, and the r426 detail drill-down (the title, the
    GET /api/v1/amr/organisms/{tax_id} route note, the TaxID label and
    placeholder, the read pair with its busy label, the numeric-TaxID
    guard wording, the detail record's eight field labels, and the two
    provenance tails) — through the ``amrOrganisms`` branch while every
    machine VALUE (the organism/species vocabulary — the scientific
    names, the synonyms, the lineage and morphology metadata, the
    gram/oxygen/group values, the WHO BPPL tier with its context — the
    tax_id tokens, the provenance block values, the honest dashes, and
    the backend's own route paths) stays machine — a re-frozen English
    literal in the region is a red test."""
    src = _read(AMR_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.amrOrganisms" in src
    assert "organismsStrings" in src, "the lane var left the region top"
    region = _amr_organisms_stage_region(src)

    # the lookup render sites — one pin per key of the branch (32)
    for pin in (
        "organismsStrings.title",
        "organismsStrings.description",
        "organismsStrings.searchLabel",
        "organismsStrings.searchPlaceholder",
        "organismsStrings.searchButton",
        "organismsStrings.loadingLabel",
        "organismsStrings.catalogCaptionTemplate",
        "organismsStrings.scientificNameHeader",
        "organismsStrings.taxIdHeader",
        "organismsStrings.gramHeader",
        "organismsStrings.oxygenHeader",
        "organismsStrings.groupHeader",
        "organismsStrings.bpplHeader",
        "organismsStrings.catalogEmpty",
        "organismsStrings.seedNote",
        "organismsStrings.detailTitle",
        "organismsStrings.detailRouteNote",
        "organismsStrings.detailTaxIdLabel",
        "organismsStrings.detailTaxIdPlaceholder",
        "organismsStrings.detailButton",
        "organismsStrings.detailBusyLabel",
        "organismsStrings.numericTaxIdFirst",
        "organismsStrings.detailScientificNameLabel",
        "organismsStrings.detailTaxIdField",
        "organismsStrings.detailLineageLabel",
        "organismsStrings.detailMorphologyLabel",
        "organismsStrings.detailBpplLabel",
        "organismsStrings.detailSynonymsLabel",
        "organismsStrings.detailSourceLabel",
        "organismsStrings.detailProvenanceLabel",
        "organismsStrings.detailDemoTail",
        "organismsStrings.detailLicensedTail",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"

    # the request vocabulary rides the backend's own shapes — the
    # catalog search (the typed query string), the detail lane (the
    # numeric TaxID coerced from the trimmed input)
    for request_pin in (
        ".organisms(q)",
        ".organismDetail(taxId)",
        "Number(detailTaxId.trim())",
    ):
        assert request_pin in region, f"the request pin left: {request_pin}"

    # the machine VALUE stays machine — the catalog cells, the honest
    # dashes, the detail record's compositions (never frozen)
    for machine_pin in (
        "String(o.tax_id)",
        'o.organism_group || "\u2014"',
        'o.bppl_tier === "not_listed"',
        'o.synonyms.join(", ")',
        "{detail.family} / {detail.genus} / {detail.species}",
        "{detail.gram_stain} \u00b7 {detail.oxygen_requirement}",
        "{detail.morphology}",
        'detail.synonyms.join(", ")',
        "detail.taxonomy_source",
        "detail.provenance.provider",
        "detail.provenance.synthetic_demo",
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"

    # the re-frozen-literal refusals — the pre-flight literals that
    # moved into the dictionary (page-wide for the distinctive
    # phrases, region-scoped where a neighboring stage could
    # legitimately carry the same phrase — the taxonomy import/history
    # cards below the stage's body still carry their own part25
    # chrome, a neighboring lane's to ride, never re-frozen here)
    for refusal in (
        "Organism &amp; taxonomy catalog",
        "Searchable seed catalog (part24",
        "never an isolate susceptibility result",
        "e.g. aureus, Enterobacterales, gonorrhoeae",
        "Loading the organism catalog\u2026",
        "Organism catalog \u2014 ${rows.length} result(s)",
        "No organisms matched",
        "Seed summary catalog",
        "re-verifies against NCBI",
        "Not an exhaustive taxonomy",
        "Read one organism&rsquo;s record",
        "GET /api/v1/amr/organisms/&#123;tax_id&#125;",
        "the authoritative single-organism read",
        "name a numeric NCBI TaxID first",
        "e.g. 1280 (Staphylococcus aureus)",
        '"Read the detail lane"',
        "\u00b7 synthetic demo row",
        "\u00b7 licensed import",
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"
    # the region-scoped refusals — phrases a neighboring stage could
    # legitimately carry (the small header/row labels, the busy label
    # the sibling cards share, the machine-field label)
    for refusal in (
        '"Search"',
        '"Search organisms"',
        '"Scientific name"',
        '"TaxID"',
        '"Gram"',
        '"Oxygen"',
        '"Group"',
        '"BPPL tier"',
        '"Reading\u2026"',
        '"scientific name"',
        '"tax_id"',
        '"family / genus / species"',
        '"gram \u00b7 oxygen \u00b7 morphology"',
        '"WHO BPPL tier"',
        '"synonyms"',
        '"taxonomy source"',
        '"provenance"',
        '"The NCBI TaxID to read"',
    ):
        assert refusal not in region, f"the literal re-froze in the region: {refusal}"


def test_the_amr_organisms_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``amrOrganisms`` branch with the
    identical flat key inventory (32 letter-keyed entries — no
    digit-keyed drops); the English values are the pre-flight
    literals verbatim (the frozen anchors); the Persian is a real
    translation with the machine tokens (NCBI, TaxID, WHO BPPL,
    part24 §2.2, NCBI Taxonomy, BacDive, aureus, Enterobacterales,
    gonorrhoeae, 1280, Staphylococcus aureus, tax_id, and the GET
    /api/v1/amr/organisms/{tax_id} route) kept Latin inside the
    Persian prose — every Persian value carries Arabic-script
    characters (no exemptions in this branch)."""
    en_branch = _ts_branch(I18N / "en.ts", "amrOrganisms")
    fa_branch = _ts_branch(I18N / "fa.ts", "amrOrganisms")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 32

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["title"] == "Organism & taxonomy catalog"
    assert en_branch["description"] == (
        "Searchable seed catalog (part24 \u00a72.2 families) \u2014 every row "
        "carries NCBI TaxID, lineage, gram/morphology metadata and "
        "provenance. The WHO BPPL tier is a public-health priority "
        "label, never an isolate susceptibility result."
    )
    assert en_branch["searchPlaceholder"] == (
        "e.g. aureus, Enterobacterales, gonorrhoeae"
    )
    assert en_branch["catalogCaptionTemplate"] == (
        "Organism catalog \u2014 {0} result(s)"
    )
    assert en_branch["catalogEmpty"] == (
        "No organisms matched \u2014 try a shorter query."
    )
    assert en_branch["seedNote"] == (
        "Seed summary catalog \u2014 every row is provenance-tagged; the "
        "data-driven import lane below re-verifies against NCBI "
        "Taxonomy / BacDive extracts. Not an exhaustive taxonomy."
    )
    assert en_branch["detailTitle"] == (
        "Read one organism\u2019s record (the detail lane)"
    )
    assert en_branch["detailRouteNote"] == (
        "GET /api/v1/amr/organisms/{tax_id} \u2014 the authoritative "
        "single-organism read: the full lineage (family / genus / "
        "species), the morphology and oxygen metadata, the synonyms, "
        "the WHO BPPL tier with its context, and the provenance block "
        "(provider, license, attribution, checksum)."
    )
    assert en_branch["detailTaxIdPlaceholder"] == (
        "e.g. 1280 (Staphylococcus aureus)"
    )
    assert en_branch["numericTaxIdFirst"] == (
        "name a numeric NCBI TaxID first (the rows above carry them)"
    )
    assert en_branch["detailDemoTail"] == "\u00b7 synthetic demo row"
    assert en_branch["detailLicensedTail"] == "\u00b7 licensed import"

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    for token in ("NCBI", "TaxID", "WHO BPPL", "part24 \u00a72.2"):
        assert token in fa_branch["description"], (
            f"the {token} token left the Persian description"
        )
    for token in ("NCBI Taxonomy", "BacDive"):
        assert token in fa_branch["seedNote"], (
            f"the {token} token left the Persian seed note"
        )
    for token in ("aureus", "Enterobacterales", "gonorrhoeae"):
        assert token in fa_branch["searchPlaceholder"], (
            f"the {token} token left the Persian search placeholder"
        )
    assert "GET /api/v1/amr/organisms/{tax_id}" in fa_branch["detailRouteNote"]
    for token in ("1280", "Staphylococcus aureus"):
        assert token in fa_branch["detailTaxIdPlaceholder"], (
            f"the {token} token left the Persian TaxID placeholder"
        )
    assert "tax_id" in fa_branch["detailTaxIdField"]
    assert "NCBI TaxID" in fa_branch["numericTaxIdFirst"]

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters — no exemptions in this branch)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_amr_organisms_ride_is_pinned() -> None:
    """The Organisms stage lane's vitest twin carries the
    frozen-anchor, idle-state, loading-label, search-drive,
    empty-state, detail round-trip, busy-label, numeric-guard,
    error-path, runtime-switch, Persian-from-start, and data-guard
    assertions so the ride cannot silently regress to page-local
    literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "bacteriology"
        / "__tests__"
        / "AmrOrganisms.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # machine request payloads, the machine catalog rows and detail
    # records, the runtime switch, the Persian drive, the data guards)
    for pin in (
        "en.amrOrganisms.title",
        "en.amrOrganisms.description",
        "en.amrOrganisms.searchLabel",
        "en.amrOrganisms.searchPlaceholder",
        "en.amrOrganisms.searchButton",
        "en.amrOrganisms.loadingLabel",
        "en.amrOrganisms.catalogCaptionTemplate",
        "en.amrOrganisms.catalogEmpty",
        "en.amrOrganisms.seedNote",
        "en.amrOrganisms.detailTitle",
        "en.amrOrganisms.detailRouteNote",
        "en.amrOrganisms.detailTaxIdLabel",
        "en.amrOrganisms.detailTaxIdPlaceholder",
        "en.amrOrganisms.detailButton",
        "en.amrOrganisms.detailBusyLabel",
        "en.amrOrganisms.numericTaxIdFirst",
        "en.amrOrganisms.detailDemoTail",
        "en.amrOrganisms.detailLicensedTail",
        "fa.amrOrganisms.title",
        "fa.amrOrganisms.searchButton",
        "fa.amrOrganisms.catalogCaptionTemplate",
        "fa.amrOrganisms.catalogEmpty",
        "fa.amrOrganisms.detailRouteNote",
        "fa.amrOrganisms.detailTaxIdField",
        "Object.keys(fa.amrOrganisms)",
        "stageVocabulary",
        "aureus",
        "Enterobacterales",
        "gonorrhoeae",
        "Escherichia coli",
        "Staphylococcus aureus",
        "Neisseria gonorrhoeae",
        "Staphylococcaceae / Staphylococcus / aureus",
        "Neisseriaceae / Neisseria / gonorrhoeae",
        "1280",
        "562",
        "485",
        "facultative_anaerobe",
        "obligate_aerobe",
        "pharmaml-seed 1 (internal seed)",
        "ncbi-taxonomy 2 (public domain)",
        "tax_id 9999 is not in the catalog",
        "organismsMock",
        "detailMock",
        "در حالِ خواندن…",
        'getSettingsStore().update({ language: "fa" })',
        "renderAtStage",
        "gotoStage",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
