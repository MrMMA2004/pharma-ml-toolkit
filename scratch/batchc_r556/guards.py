"""r556 — the Bacteriology & AMR Genomics stage lane guards (the
``amrGenomics`` branch, the twin, and the ride). Staged by the
batch-C wave-1 authoring agent for the main session to land; expects
the main file's existing ``_read`` / ``_ts_branch`` / ``SRC`` /
``I18N`` / ``FRONTEND`` helpers to be in scope — reused, never
redefined."""

AMR_PAGE = SRC / "features" / "bacteriology" / "BacteriologyPage.tsx"


def _amr_genomics_stage_region(src: str) -> str:
    """The Genomics stage's own slice of the Bacteriology page — from
    the stage function's gate to the Epidemiology stage's gate (the
    region carries the genome upload lane and the shared figure-lane
    machinery inside it)."""
    start = src.find("function GenomicsStage()")
    assert start != -1, "the genomics stage gate left the page"
    end = src.find("function EpidemiologyStage()", start)
    assert end != -1, "the epidemiology stage gate left the page"
    return src[start:end]


def test_the_amr_genomics_lane_consumes_the_dictionary() -> None:
    """The Bacteriology page renders its Genomics stage — the AMR
    genomics import card (the title, the description, the format
    label with the two tool option labels, the tool-output label,
    the import pair with its busy label and isolate-carrying
    template, the not-assessed lead, the gene-calls/discordance
    tables), the genome assembly upload lane (the title/description,
    the no-isolates note, the demo loader pair, the isolate/file
    labels with the select's empty option, the upload pair, the
    duplicate banner, the three provenance/summary/records tables),
    and the two figure cards the stage carries (their call-site
    titles/descriptions/seed labels plus the shared figure card's
    family/format/title labels, render/seed/download pairs, seeded
    note, artifact line, route note, and per-family display labels +
    honesty captions) — through the ``amrGenomics`` branch while
    every machine VALUE (the AMRFinderPlus/ResFinder format tokens,
    the demo isolate id, the gene symbols and resistance classes, the
    tool version, the not-assessed reason, the discordance rows, the
    isolate ids + tax ids, the sha256/parser/uploaded-at values, the
    counts and record details, the stats headline, the digest
    statuses, and the POST /api/v1/amr/figures/{family} route
    tokens) stays machine — a re-frozen English literal in the region
    is a red test."""
    src = _read(AMR_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.amrGenomics" in src
    assert "genomicsStrings" in src, "the lane var left the region top"
    region = _amr_genomics_stage_region(src)

    # the lookup render sites — one pin per key of the branch (89)
    for pin in (
        "genomicsStrings.importTitle",
        "genomicsStrings.importDescription",
        "genomicsStrings.formatLabel",
        "genomicsStrings.formatAmrfinderOption",
        "genomicsStrings.formatResfinderOption",
        "genomicsStrings.toolOutputLabel",
        "genomicsStrings.importButtonTemplate",
        "genomicsStrings.importingLabel",
        "genomicsStrings.notAssessedTemplate",
        "genomicsStrings.geneCallsCaption",
        "genomicsStrings.geneHeader",
        "genomicsStrings.classHeader",
        "genomicsStrings.geneCallsEmpty",
        "genomicsStrings.discordanceCaption",
        "genomicsStrings.antimicrobialHeader",
        "genomicsStrings.phenotypeHeader",
        "genomicsStrings.genotypeHeader",
        "genomicsStrings.discordanceHeader",
        "genomicsStrings.discordanceEmpty",
        "genomicsStrings.uploadTitle",
        "genomicsStrings.uploadDescription",
        "genomicsStrings.noIsolatesNote",
        "genomicsStrings.loadingLabel",
        "genomicsStrings.loadDemoButton",
        "genomicsStrings.isolateLabel",
        "genomicsStrings.selectIsolateOption",
        "genomicsStrings.assemblyFileLabel",
        "genomicsStrings.uploadingLabel",
        "genomicsStrings.uploadButton",
        "genomicsStrings.duplicateFlaggedTemplate",
        "genomicsStrings.provenanceCaption",
        "genomicsStrings.fieldHeader",
        "genomicsStrings.valueHeader",
        "genomicsStrings.uploadIdLabel",
        "genomicsStrings.fileRowLabel",
        "genomicsStrings.sizeRowLabel",
        "genomicsStrings.shaRowLabel",
        "genomicsStrings.parserRowLabel",
        "genomicsStrings.uploadedAtLabel",
        "genomicsStrings.originalRetainedLabel",
        "genomicsStrings.retainedYes",
        "genomicsStrings.retainedNo",
        "genomicsStrings.bytesTemplate",
        "genomicsStrings.summaryCaption",
        "genomicsStrings.metricHeader",
        "genomicsStrings.recordsLabel",
        "genomicsStrings.totalLengthLabel",
        "genomicsStrings.bpTemplate",
        "genomicsStrings.n50Label",
        "genomicsStrings.gcLabel",
        "genomicsStrings.ambiguousFractionLabel",
        "genomicsStrings.recordsTruncatedCaption",
        "genomicsStrings.recordHeader",
        "genomicsStrings.lengthBpHeader",
        "genomicsStrings.gcPercentHeader",
        "genomicsStrings.ambiguousHeader",
        "genomicsStrings.accessionHeader",
        "genomicsStrings.qcTitle",
        "genomicsStrings.qcDescription",
        "genomicsStrings.qcSeedLabel",
        "genomicsStrings.concordanceTitle",
        "genomicsStrings.concordanceDescription",
        "genomicsStrings.concordanceSeedLabel",
        "genomicsStrings.figureFamilyLabel",
        "genomicsStrings.titleLabel",
        "genomicsStrings.titlePlaceholder",
        "genomicsStrings.renderButton",
        "genomicsStrings.renderingLabel",
        "genomicsStrings.seedingLabel",
        "genomicsStrings.seededNote",
        "genomicsStrings.downloadButton",
        "genomicsStrings.artifactLineTemplate",
        "genomicsStrings.routeNoteTemplate",
        "genomicsStrings.familyLabelAstHeatmap",
        "genomicsStrings.familyLabelMicDistribution",
        "genomicsStrings.familyLabelAntibiogramStacked",
        "genomicsStrings.familyLabelResistancePrevalence",
        "genomicsStrings.familyLabelSurveillanceTrend",
        "genomicsStrings.familyLabelGenomeQc",
        "genomicsStrings.familyLabelAmrMlRoc",
        "genomicsStrings.familyLabelGenePhenotypeConcordance",
        "genomicsStrings.familyCaptionAstHeatmap",
        "genomicsStrings.familyCaptionMicDistribution",
        "genomicsStrings.familyCaptionAntibiogramStacked",
        "genomicsStrings.familyCaptionResistancePrevalence",
        "genomicsStrings.familyCaptionSurveillanceTrend",
        "genomicsStrings.familyCaptionGenomeQc",
        "genomicsStrings.familyCaptionAmrMlRoc",
        "genomicsStrings.familyCaptionGenePhenotypeConcordance",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"

    # the machine VALUE stays machine — the format tokens ride the
    # backend's own genomics-import vocabulary verbatim
    for token in (
        'value="amrfinder_tsv"',
        'value="resfinder_json"',
    ):
        assert token in region, f"the format token left: {token}"
    # the genome-upload accept list + the figure formats ride the
    # backend's own file vocabulary verbatim
    assert 'const GENOME_UPLOAD_ACCEPT = ".fasta,.fa,.fna,.gbk,.gb,.gbff";' in region
    assert 'const AMR_FIGURE_FORMATS = ["PNG", "SVG", "TIFF", "JPEG"] as const;' in region

    # the request vocabulary rides the backend's own shapes — the
    # import lane (the machine isolate id), the upload lane, the
    # figure route (the family token + format + surveillance rows)
    for request_pin in (
        'isolate_id: "ISO-000002"',
        "uploadGenome(isolateId, file)",
        "uploadGenome(first.isolate_id, file)",
        ".amrFigure(family, {",
        "surveillanceRows: rows ?? undefined",
    ):
        assert request_pin in region, f"the request pin left: {request_pin}"

    # the report echoes, the option compositions, the provenance and
    # summary machine values stay machine (composed at render time
    # from the payloads, never frozen)
    for machine_pin in (
        "{iso.isolate_id} (tax {iso.tax_id})",
        "result.sha256.slice(0, 16) + \"…\"",
        "result.uploaded_at",
        "result.parser_version",
        "result.summary.records.toLocaleString()",
        "result.summary.total_bp.toLocaleString()",
        "result.summary.n50_bp.toLocaleString()",
        "result.summary.gc_percent.toFixed(2)",
        "result.summary.ambiguous_fraction * 100",
        "r.length_bp.toLocaleString()",
        "r.accession || \"—\"",
        "amrFigureHeadline(family, figure.meta)",
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"

    # the stats-companion headline composer stays a machine
    # page-local literal (the MEASURED report rule) and the
    # handler-composed digest statuses stay machine
    for chart_pin in (
        "function amrFigureHeadline(",
        "NO_BREAKPOINT",
        "digest verified: ",
        "DIGEST MISMATCH \u2014 the downloaded bytes differ from the route's promise",
        "the route's X-Artifact-SHA256 was received",
        "the demo cohort registered no isolates",
        "the surveillance-trend family needs the imported surveillance records",
    ):
        assert chart_pin in region, f"the chart/composer pin left: {chart_pin}"

    # the re-frozen-literal refusals — the pre-flight literals that
    # moved into the dictionary (page-wide for the distinctive
    # phrases, region-scoped where a neighboring stage could
    # legitimately carry the same phrase)
    for refusal in (
        '"AMR genomics import"',
        "Paste an AMRFinderPlus result table",
        "Genotype calls are separate evidence",
        "stays OPEN for expert review",
        '"Tool output"',
        "Import against ISO-000002",
        '"Imported gene calls"',
        '"No gene calls parsed."',
        "Genotype\u2013phenotype discordance (open, never auto-resolved)",
        '"No discordance in the current evidence set."',
        '"Genome assembly upload (FASTA / GenBank)"',
        "Upload a real genome-assembly file for a selected isolate",
        "FASTQ is honestly refused",
        "No isolates registered in this session yet",
        '"Load the demo cohort (synthetic)"',
        '"Upload genome assembly"',
        "Duplicate flagged \u2014 identical to upload",
        "Both records are retained, nothing",
        '"Upload provenance"',
        '"Parsed assembly summary (normalized representation)"',
        '"Genome assembly QC figure"',
        "No uploads yet answers with the honest 422",
        '"Upload the demo synthetic assembly (first demo isolate)"',
        '"Gene\u2013phenotype concordance figure"',
        "the session concordance with its Wilson 95% CI",
        "the honest 422 \u2014 no fabricated panel",
        '"Import the demo AMRFinder panel (first demo isolate)"',
        '"Figure family"',
        '"Title (optional)"',
        "the engine's default title",
        '"Render figure"',
        "Seeded into this session",
        "appends its records again",
        "sha256 {figure.sha256.slice(0, 16)}",
        '"AST S/I/R heatmap"',
        '"MIC distribution"',
        '"Antibiogram (stacked)"',
        '"Resistance prevalence"',
        '"Surveillance trend"',
        '"Genome QC"',
        '"AMR ML ROC / PR"',
        '"Gene\u2013phenotype concordance"',
        "NO_BREAKPOINT drawn, never imputed",
        "exact and censored reports kept apart",
        "the stacked susceptible / increased-exposure / resistant antibiogram",
        "proportions among tested cells only",
        "no incidence derived",
        "never a fabricated curve from the aggregate AUROC",
        "expert-review candidates, never auto-resolved",
        "single-sided isolates stated, never dropped",
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"
    # the region-scoped refusals — phrases a neighboring stage could
    # legitimately carry (the busy labels, the small header/row labels),
    # plus the two code-shaped refusals the part26 R20/R22 comments
    # dodge legitimately (the bare route path and the bare caption
    # phrase live in those comments — the moved literals carry their
    # code shapes: the em-dash suffix and the parentheses)
    for refusal in (
        '"Importing\u2026"',
        '"Loading\u2026"',
        '"Uploading\u2026"',
        '"Rendering\u2026"',
        '"Seeding\u2026"',
        '"Format"',
        '"Isolate"',
        '"Select an isolate\u2026"',
        '"Gene"',
        '"Class"',
        '"Antimicrobial"',
        '"Phenotype"',
        '"Genotype"',
        '"Discordance"',
        '"Field"',
        '"Value"',
        '"Metric"',
        '"Records"',
        '"First 50 records"',
        '"N50"',
        '"Total length"',
        '"GC (unambiguous bases)"',
        '"Ambiguous fraction"',
        '"Record"',
        '"Length (bp)"',
        '"GC %"',
        '"Ambiguous"',
        '"Accession"',
        '"Upload id"',
        '"File"',
        '"Size"',
        '"sha256"',
        '"Parser"',
        '"Uploaded at"',
        '"Original retained"',
        "yes (immutable)",
        "NOT ASSESSED \u2014",
        "                Download\n",
        "POST /api/v1/amr/figures/{family} \u2014",
        "(every retained record drawn)",
    ):
        assert refusal not in region, f"the literal re-froze in the region: {refusal}"


def test_the_amr_genomics_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``amrGenomics`` branch with the
    identical flat key inventory; the English values are the
    pre-flight literals verbatim (the frozen anchors); the Persian is
    a real translation with the machine tokens (AMRFinderPlus,
    ResFinder, AST, OPEN, FASTA/FA/FNA, GenBank/GBK/GBFF, FASTQ,
    sha256, N50, GC, bp, 422, Wilson 95% CI, genome-qc,
    gene-phenotype-concordance, POST /api/v1/amr/figures/,
    viz/amr_plots.py) kept Latin inside the Persian prose — except
    the ``notAssessedTemplate`` machine status lead, kept verbatim
    Latin in BOTH locales (an honest exemption, not a translation
    miss)."""
    en_branch = _ts_branch(I18N / "en.ts", "amrGenomics")
    fa_branch = _ts_branch(I18N / "fa.ts", "amrGenomics")

    # the flat parser's letter-only key pattern drops the one
    # digit-keyed value (n50Label) — 88 letter-keyed entries stand,
    # identical in both locales
    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 88

    # the digit-keyed value the flat parser drops: the EN raw line
    # pinned verbatim; the FA key present with the Latin N50 token
    # inside the Persian prose
    assert '    n50Label: "N50",' in _read(I18N / "en.ts")
    assert '    n50Label: "شاخصِ N50",' in _read(I18N / "fa.ts")

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["importTitle"] == "AMR genomics import"
    assert en_branch["importButtonTemplate"] == "Import against {0} (demo cohort)"
    assert en_branch["importingLabel"] == "Importing…"
    assert en_branch["uploadTitle"] == "Genome assembly upload (FASTA / GenBank)"
    assert en_branch["noIsolatesNote"] == (
        "No isolates registered in this session yet — the upload lane "
        "links every file to a selected isolate."
    )
    assert en_branch["duplicateFlaggedTemplate"] == (
        "Duplicate flagged — identical to upload {0} for the same "
        "isolate. Both records are retained, nothing was merged."
    )
    assert en_branch["bpTemplate"] == "{0} bp"
    assert en_branch["bytesTemplate"] == "{0} bytes"
    assert en_branch["artifactLineTemplate"] == (
        "{0} · {1} B · sha256 {2}… · artifact {3}"
    )
    assert en_branch["routeNoteTemplate"] == (
        "POST /api/v1/amr/figures/{0} — the REAL viz/amr_plots.py "
        "engine, the shared four-format export stack; the artifact "
        "download is digest-verified. {1}."
    )
    assert en_branch["concordanceDescription"] == (
        "The gene-phenotype-concordance family joins this session's "
        "imported gene-call sets (their resistance classes) to the "
        "called AST interpretations through the import lane's coarse "
        "class matching — concordant and discordant pairs per "
        "isolate, the session concordance with its Wilson 95% CI, "
        "and every single-sided isolate stated, never dropped. "
        "Available only when at least one isolate carries BOTH an "
        "imported gene-call set and a called interpretation; "
        "anything else answers with the honest 422 — no fabricated "
        "panel."
    )

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    for token in ("AMRFinderPlus", "ResFinder", "AST", "OPEN"):
        assert token in fa_branch["importDescription"], (
            f"the {token} token left the Persian import description"
        )
    for token in ("FASTA/FA/FNA", "GenBank/GBK/GBFF", "sha256", "FASTQ"):
        assert token in fa_branch["uploadDescription"], (
            f"the {token} token left the Persian upload description"
        )
    for token in ("genome-qc", "N50", "GC", "422"):
        assert token in fa_branch["qcDescription"], (
            f"the {token} token left the Persian QC description"
        )
    assert "gene-phenotype-concordance" in fa_branch["concordanceDescription"]
    assert "Wilson 95% CI" in fa_branch["concordanceDescription"]
    assert "POST /api/v1/amr/figures/" in fa_branch["routeNoteTemplate"]
    assert "viz/amr_plots.py" in fa_branch["routeNoteTemplate"]

    # the Persian branch is real Persian (every OTHER value carries
    # Arabic-script characters; the notAssessedTemplate machine lead
    # is exempt — it is the status token itself, identical in both
    # locales)
    for key, value in fa_branch.items():
        if key == "notAssessedTemplate":
            continue
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key
    assert en_branch["notAssessedTemplate"] == fa_branch["notAssessedTemplate"]
    assert fa_branch["notAssessedTemplate"] == "NOT ASSESSED — {0}"


def test_the_amr_genomics_ride_is_pinned() -> None:
    """The Genomics stage lane's vitest twin carries the
    frozen-anchor, idle-state, import-drive, busy-label,
    upload-round-trip, duplicate-banner, error-path, figure
    round-trip, seed-drive, runtime-switch, Persian-from-start, and
    data-guard assertions so the ride cannot silently regress to
    page-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "bacteriology"
        / "__tests__"
        / "AmrGenomics.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # machine request payloads, the machine reports, the route note,
    # the runtime switch, the Persian drive, the data guards)
    for pin in (
        "en.amrGenomics.importTitle",
        "en.amrGenomics.importButtonTemplate",
        "en.amrGenomics.importingLabel",
        "en.amrGenomics.notAssessedTemplate",
        "en.amrGenomics.noIsolatesNote",
        "en.amrGenomics.duplicateFlaggedTemplate",
        "en.amrGenomics.bpTemplate",
        "en.amrGenomics.bytesTemplate",
        "en.amrGenomics.artifactLineTemplate",
        "en.amrGenomics.routeNoteTemplate",
        "en.amrGenomics.concordanceDescription",
        "fa.amrGenomics.importTitle",
        "fa.amrGenomics.importButtonTemplate",
        "fa.amrGenomics.uploadButton",
        "fa.amrGenomics.bpTemplate",
        "fa.amrGenomics.noIsolatesNote",
        "Object.keys(fa.amrGenomics)",
        "stageVocabulary",
        "amrfinder_tsv",
        "resfinder_json",
        "ISO-000002",
        "ISO-000001",
        "blaTEM-1",
        "BETA-LACTAM",
        "GU-000001",
        "Escherichia coli (tax 562)",
        "amr-genome-qc.png",
        "genome-qc",
        "2 uploads",
        "digest verified: ab12cd34ef56ab12…",
        "FASTQ is NOT accepted",
        "در حالِ درون‌ریزی…",
        'getSettingsStore().update({ language: "fa" })',
        "renderAtStage",
        "gotoStage",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
