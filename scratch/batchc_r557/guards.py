"""r557 — the Bacteriology & AMR ML stage lane guards (the ``amrMl``
branch, the twin, and the ride). Staged by the batch-C wave-2 authoring
agent for the main session to land; expects the main file's existing
``_read`` / ``_ts_branch`` / ``SRC`` / ``I18N`` / ``FRONTEND`` helpers
to be in scope — reused, never redefined — and reuses the ``AMR_PAGE``
constant the r556 guards already defined (never redefined here)."""


def _amr_ml_stage_region(src: str) -> str:
    """The ML stage's own slice of the Bacteriology page — from the
    stage function's gate to the Reports stage's gate (the region
    carries the amr-ml-roc figure card's call site at its tail)."""
    start = src.find("function MlStage()")
    assert start != -1, "the ML stage gate left the page"
    end = src.find("function ReportsStage()", start)
    assert end != -1, "the reports stage gate left the page"
    return src[start:end]


def test_the_amr_ml_lane_consumes_the_dictionary() -> None:
    """The Bacteriology page renders its ML stage — the leakage-
    controlled training card (the title, the description, the task
    label, the features lead with its machine gene list, the
    generate/train button pairs with their busy labels, the loaded-
    cohort headline with its five subject-count labels, the per-split
    metrics table's caption, seven headers and empty state, the seven-
    slot leakage-report template with its six verdict wordings, and the
    amr-ml-roc figure card's call-site title, description and seed
    label) — through the ``amrMl`` branch while every machine VALUE
    (the task registry's organism + antimicrobial names and feature
    gene symbols, the split names, the measured metrics, the subject
    counts and train-calibrated threshold, the backend's own note and
    caveat strings, the ml/cohort/train request payloads, and the POST
    /api/v1/amr/figures/{family} family token) stays machine — a
    re-frozen English literal in the region is a red test."""
    src = _read(AMR_PAGE)
    assert "useTranslation" in src, "the page left the binding"
    assert "t.amrMl" in src
    assert "mlStrings" in src, "the lane var left the region top"
    region = _amr_ml_stage_region(src)

    # the lookup render sites — one pin per key of the branch (33)
    for pin in (
        "mlStrings.title",
        "mlStrings.description",
        "mlStrings.taskLabel",
        "mlStrings.featuresTemplate",
        "mlStrings.generatingLabel",
        "mlStrings.generateCohortButton",
        "mlStrings.trainingLabel",
        "mlStrings.trainButton",
        "mlStrings.cohortLoadedTemplate",
        "mlStrings.isolatesLabel",
        "mlStrings.subjectsLabel",
        "mlStrings.internalLabel",
        "mlStrings.externalLabel",
        "mlStrings.discordantLabel",
        "mlStrings.metricsCaption",
        "mlStrings.splitHeader",
        "mlStrings.isolatesHeader",
        "mlStrings.accuracyHeader",
        "mlStrings.balancedAccHeader",
        "mlStrings.sensHeader",
        "mlStrings.specHeader",
        "mlStrings.aurocHeader",
        "mlStrings.metricsEmpty",
        "mlStrings.leakageReportTemplate",
        "mlStrings.overlapNone",
        "mlStrings.overlapLeaked",
        "mlStrings.externalYesLeak",
        "mlStrings.externalNoHeldOut",
        "mlStrings.repeatYesVerified",
        "mlStrings.repeatNo",
        "mlStrings.rocTitle",
        "mlStrings.rocDescription",
        "mlStrings.rocSeedLabel",
    ):
        assert pin in src, f"the lane lookup left the page: {pin}"

    # the machine VALUE stays machine — the task pair, the registry
    # request, and the seed's own request payload ride the backend's
    # shapes verbatim
    for request_pin in (
        ".mlTasks()",
        "generateMlCohort({",
        "tax_id: task.tax_id",
        "antimicrobial: task.antimicrobial",
        "trainMl({ organism: task.organism, antimicrobial: task.antimicrobial })",
        'families={["amr-ml-roc"]}',
        "tax_id: 562,",
        'antimicrobial: "ceftriaxone",',
        "n_subjects: 40,",
        'organism: "Escherichia coli",',
    ):
        assert request_pin in region, f"the request pin left: {request_pin}"

    # the report echoes and the measured machine values stay machine
    # (composed at render time from the payloads, never frozen)
    for machine_pin in (
        "{t.organism} + {t.antimicrobial}",
        'task.feature_genes.join(", ")',
        "m.split",
        "m.accuracy.toFixed(3)",
        'm.auroc === null ? "\u2014" : m.auroc.toFixed(3)',
        "cohort.note",
        "run.caveat",
        "run.decision_threshold.toFixed(3)",
        "String(run.leakage_report.n_train_subjects)",
        "String(run.leakage_report.n_holdout_subjects)",
        "String(run.leakage_report.n_external_subjects)",
        "subject_overlap_empty",
        "external_in_train",
        "repeat_isolates_grouped",
        'setBusy("cohort")',
        'setBusy("train")',
    ):
        assert machine_pin in region, f"the machine pin left: {machine_pin}"

    # the re-frozen-literal refusals — the pre-flight literals that
    # moved into the dictionary (page-wide for the distinctive
    # phrases; the shared figure card's own chrome is the r556 lane's
    # and never re-froze here)
    for refusal in (
        "AMR machine learning \u2014 leakage-controlled training",
        "The organism-gated genotype",
        "repeat isolates never span sides",
        "Generate the synthetic cohort",
        "Train the model</Button>",
        "SYNTHETIC cohort loaded",
        "Per-split model metrics (train / holdout / external site-B)",
        "Leakage report \u2014 train/holdout subject overlap",
        "decision threshold (train-calibrated)",
        "AMR ML ROC / PR figure",
        "The amr-ml-roc family over this session's latest training run",
        "No trained run yet answers with the honest 422",
        "Train the demo model (Escherichia coli + ceftriaxone, synthetic)",
        "features: {task.feature_genes.join(",
    ):
        assert refusal not in src, f"the literal re-froze: {refusal}"
    # the region-scoped refusals — phrases a neighboring stage could
    # legitimately carry (the busy labels, the small header/row labels,
    # the verdict wordings)
    for refusal in (
        '"Generating\u2026"',
        '"Training\u2026"',
        "            Task\n",
        '"Isolates"',
        '"Subjects"',
        '"Internal"',
        '"External"',
        '"Discordant"',
        '"Split"',
        '"Accuracy"',
        '"Balanced acc."',
        '"Sens."',
        '"Spec."',
        '"AUROC"',
        'empty="no metrics"',
        '"none (verified)"',
        '"LEAKED"',
        '"yes (LEAK)"',
        '"no (held out)"',
        '"yes (verified)"',
        '"no"',
    ):
        assert refusal not in region, f"the literal re-froze in the region: {refusal}"


def test_the_amr_ml_branch_is_bilingual() -> None:
    """Both dictionaries carry the ``amrMl`` branch with the identical
    flat key inventory (33 letter-keyed entries — no digit-keyed
    drops); the English values are the pre-flight literals verbatim
    (the frozen anchors); the Persian is a real translation with the
    machine tokens (SYNTHETIC, site-B, train, holdout, external site-B,
    external, AUROC, ROC/PR, amr-ml-roc, 422, Escherichia coli,
    ceftriaxone) kept Latin inside the Persian prose — every Persian
    value carries Arabic-script characters (no exemptions: the verdict
    wordings and the subject-count labels are this page's own chrome,
    and the lone metric token rides Latin inside its Persian header,
    the ``amrGenomics`` N50 pattern)."""
    en_branch = _ts_branch(I18N / "en.ts", "amrMl")
    fa_branch = _ts_branch(I18N / "fa.ts", "amrMl")

    assert sorted(en_branch) == sorted(fa_branch) and len(en_branch) == 33

    # the English frozen anchors (the LIVE en values, exact string
    # equality — the pre-flight literals verbatim)
    assert en_branch["title"] == "AMR machine learning \u2014 leakage-controlled training"
    assert en_branch["description"] == (
        "The organism-gated genotype\u2192phenotype prediction lane: the "
        "split is grouped by subject (repeat isolates never span sides), "
        "the external site-B cohort is held out of training, and the "
        "decision threshold is calibrated on the training split only. "
        "Cohorts are clearly-labelled SYNTHETIC demo data \u2014 no "
        "clinical claim."
    )
    assert en_branch["featuresTemplate"] == "features: {0}"
    assert en_branch["generatingLabel"] == "Generating\u2026"
    assert en_branch["generateCohortButton"] == "Generate the synthetic cohort"
    assert en_branch["trainingLabel"] == "Training\u2026"
    assert en_branch["trainButton"] == "Train the model"
    assert en_branch["cohortLoadedTemplate"] == "{0} \u2014 SYNTHETIC cohort loaded"
    assert en_branch["metricsCaption"] == (
        "Per-split model metrics (train / holdout / external site-B)"
    )
    assert en_branch["metricsEmpty"] == "no metrics"
    assert en_branch["leakageReportTemplate"] == (
        "Leakage report \u2014 train/holdout subject overlap: {0}; "
        "external site in training: {1}; repeat isolates grouped: {2}; "
        "subjects train/holdout/external: {3}/{4}/{5}; decision "
        "threshold (train-calibrated): {6}."
    )
    assert en_branch["overlapNone"] == "none (verified)"
    assert en_branch["overlapLeaked"] == "LEAKED"
    assert en_branch["externalYesLeak"] == "yes (LEAK)"
    assert en_branch["externalNoHeldOut"] == "no (held out)"
    assert en_branch["repeatYesVerified"] == "yes (verified)"
    assert en_branch["repeatNo"] == "no"
    assert en_branch["rocTitle"] == "AMR ML ROC / PR figure"
    assert en_branch["rocSeedLabel"] == (
        "Train the demo model (Escherichia coli + ceftriaxone, synthetic)"
    )
    assert en_branch["rocDescription"] == (
        "The amr-ml-roc family over this session's latest training run: "
        "the ROC and precision-recall curves plus the calibration "
        "context, drawn from the run's REAL per-row evaluation scores "
        "(holdout + external site-B \u2014 train rows are deliberately "
        "not an evaluation surface). No trained run yet answers with "
        "the honest 422; the demo seed below generates the synthetic "
        "cohort and trains the model."
    )

    # the Latin machine tokens stay Latin inside the LIVE Persian prose
    for token in ("site-B", "SYNTHETIC"):
        assert token in fa_branch["description"], (
            f"the {token} token left the Persian description"
        )
    assert "SYNTHETIC" in fa_branch["cohortLoadedTemplate"]
    assert "train / holdout / external site-B" in fa_branch["metricsCaption"]
    assert "train/holdout" in fa_branch["leakageReportTemplate"]
    assert "train/holdout/external" in fa_branch["leakageReportTemplate"]
    assert "AUROC" in fa_branch["aurocHeader"]
    for token in ("amr-ml-roc", "422", "holdout", "external site-B", "train"):
        assert token in fa_branch["rocDescription"], (
            f"the {token} token left the Persian ROC description"
        )
    for token in ("Escherichia coli", "ceftriaxone"):
        assert token in fa_branch["rocSeedLabel"], (
            f"the {token} token left the Persian seed label"
        )

    # the Persian branch is real Persian (every value carries
    # Arabic-script characters — no exemptions in this branch)
    for key, value in fa_branch.items():
        assert any("\u0600" <= ch <= "\u06FF" for ch in value), key


def test_the_amr_ml_ride_is_pinned() -> None:
    """The ML stage lane's vitest twin carries the frozen-anchor,
    idle-state, cohort-drive, training-drive, empty-state, busy-label,
    error-path-with-retry, figure round-trip, seed-drive, runtime-
    switch, Persian-from-start, and data-guard assertions so the ride
    cannot silently regress to page-local literals."""
    twin = _read(
        FRONTEND
        / "src"
        / "features"
        / "bacteriology"
        / "__tests__"
        / "AmrMl.i18n.test.tsx"
    )
    # (the twin read above IS the existence proof — _read raises on
    # a missing file)

    # the twin pins the lane both ways (the frozen anchors, the
    # machine task registry, the machine request payloads, the machine
    # reports, the runtime switch, the Persian drive, the data guards)
    for pin in (
        "en.amrMl.title",
        "en.amrMl.description",
        "en.amrMl.taskLabel",
        "en.amrMl.featuresTemplate",
        "en.amrMl.generatingLabel",
        "en.amrMl.generateCohortButton",
        "en.amrMl.trainingLabel",
        "en.amrMl.trainButton",
        "en.amrMl.cohortLoadedTemplate",
        "en.amrMl.metricsEmpty",
        "en.amrMl.leakageReportTemplate",
        "en.amrMl.rocTitle",
        "en.amrMl.rocDescription",
        "en.amrMl.rocSeedLabel",
        "fa.amrMl.title",
        "fa.amrMl.generateCohortButton",
        "fa.amrMl.cohortLoadedTemplate",
        "fa.amrMl.featuresTemplate",
        "fa.amrMl.leakageReportTemplate",
        "Object.keys(fa.amrMl)",
        "stageVocabulary",
        "mlTasks",
        "Escherichia coli + ceftriaxone",
        "Enterococcus faecalis + vancomycin",
        "blaCTX-M, blaSHV, blaTEM",
        "vanA, vanB",
        "external-site-B",
        "0.900",
        "0.500",
        "amr-ml-roc",
        "tax_id: 562",
        "n_subjects: 40",
        "SYNTHETIC ML cohort \u2014 deterministic",
        "no supported ML task",
        "holdout: n=14, AUROC=0.929",
        "\u062f\u0631 \u062d\u0627\u0644\u0650 \u0622\u0645\u0648\u0632\u0634\u2026",
        'getSettingsStore().update({ language: "fa" })',
        "renderAtStage",
        "gotoStage",
        "digest verified: ab12cd34ef56ab12\u2026",
    ):
        assert pin in twin, f"the twin lost the lane pin: {pin}"
